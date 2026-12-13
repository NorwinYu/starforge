// Repository checks: asset provenance, dependency licences, and an optional term scan.
// The term list is not part of this repository — lists like it are kept by the studio, not published —
// so the scan runs only when SF_TERMS points at a local copy of it.
// Exit code 1 on any finding.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const SELF = 'tools/check/repo.mjs';
const TERMS = process.env.SF_TERMS ?? '';
const termsPath = TERMS ? resolve(root, TERMS) : '';
const hasTerms = TERMS !== '' && existsSync(termsPath);

if (TERMS && !hasTerms) console.log('SF_TERMS 指向的文件不存在：' + TERMS);

/** Bullet items of a "### <heading>" section, split on the Chinese enumeration comma. */
function sectionWords(headingStart) {
  const lines = readFileSync(termsPath, 'utf8').split('\n');
  const start = lines.findIndex((l) => l.startsWith('### ' + headingStart));
  if (start < 0) throw new Error('section ' + headingStart + ' not found in ' + TERMS);
  const words = [];
  for (let i = start + 1; i < lines.length && !lines[i].startsWith('#'); i++) {
    const l = lines[i].trim();
    if (!l.startsWith('- ')) continue;
    for (const w of l.slice(2).split('、')) if (w.trim()) words.push(w.trim());
  }
  return words;
}

const GROUPS = hasTerms
  ? [
      { heading: '3.1', label: '参考作品的专有名词', words: sectionWords('3.1') },
      { heading: '3.2', label: '参考工程的专有名词', words: sectionWords('3.2') },
      { heading: '3.3', label: '其他作品的专有术语', words: sectionWords('3.3') },
    ]
  : [];
if (hasTerms && GROUPS.some((g) => g.words.length < 8)) throw new Error('term list looks incomplete; check the parser against ' + TERMS);

const SKIP_DIRS = new Set(['node_modules', '.git', 'build', 'dist', 'test-results', 'playwright-report']);
const BINARY = /\.(png|jpe?g|gif|webp|glb|gltf|bin|wasm|ico|blend|blend1|zip|gz|mp3|ogg|wav|ktx2|mp4|webm|mov)$/i;

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name) || name === '.DS_Store') continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) yield* walk(p);
    else if (!BINARY.test(name)) yield p;
  }
}

const findings = [];
for (const file of walk(root)) {
  const rel = relative(root, file).split(sep).join('/');
  if (rel === SELF || rel === TERMS) continue;
  const text = readFileSync(file, 'utf8');
  const lines = text.split('\n');
  for (const g of GROUPS) {
    for (const w of g.words) {
      if (!text.includes(w)) continue;
      const line = lines.findIndex((l) => l.includes(w)) + 1;
      findings.push(rel + ':' + line + '  ' + TERMS + ' §' + g.heading + ' ' + g.label + '  「' + w + '」');
    }
  }
}

// Asset provenance: every file under game/public/assets is in the manifest with a matching hash.
const assetsDir = join(root, 'game/public/assets');
if (existsSync(assetsDir)) {
  const manifestPath = join(assetsDir, 'manifest.json');
  if (!existsSync(manifestPath)) findings.push('game/public/assets  资产来源  缺少 manifest.json');
  else {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    const listed = new Map(manifest.assets.map((a) => [a.file, a]));
    const walkAll = function* (dir) {
      for (const name of readdirSync(dir)) {
        if (name === '.DS_Store') continue;
        const p = join(dir, name);
        if (statSync(p).isDirectory()) yield* walkAll(p);
        else yield p;
      }
    };
    for (const p of walkAll(assetsDir)) {
      const rel = relative(assetsDir, p).split(sep).join('/');
      if (rel === 'manifest.json') continue;
      const entry = listed.get(rel);
      if (!entry) {
        findings.push('game/public/assets/' + rel + '  资产来源  不在清单里');
        continue;
      }
      const hash = 'sha256:' + createHash('sha256').update(readFileSync(p)).digest('hex');
      if (entry.hash !== hash) findings.push('game/public/assets/' + rel + '  资产来源  哈希与清单不符');
      if (!entry.generator || !existsSync(join(root, entry.generator))) findings.push('game/public/assets/' + rel + '  资产来源  生成脚本不存在');
    }
    for (const a of manifest.assets) if (!existsSync(join(assetsDir, a.file))) findings.push('manifest.json  资产来源  ' + a.file + ' 不存在');
  }
}

// Dependency licences: every dependency maps to a library that ships with a known licence, and — when a
// term list is supplied — that library is also registered in its licence table.
const LIB_OF = {
  three: 'Three.js',
  '@types/three': 'Three.js',
  '@dimforge/rapier3d-compat': 'Rapier',
  vite: 'Vite',
  typescript: 'TypeScript',
  vitest: 'Vitest',
  '@playwright/test': 'Playwright',
  '@gltf-transform/core': 'glTF Transform',
  '@gltf-transform/functions': 'glTF Transform',
};
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const deps = [...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.devDependencies ?? {})];
for (const d of deps) if (!LIB_OF[d]) findings.push('package.json  依赖许可  ' + d + ' 没有登记许可');
if (hasTerms) {
  const registered = new Set(
    readFileSync(termsPath, 'utf8')
      .split('\n')
      .filter((l) => /^\| [^|]+ \| [^|]+ \| (MIT|Apache-2\.0|BSD|ISC|Zlib|MPL-2\.0|GPL-3\.0) \|$/.test(l))
      .map((l) => l.split('|')[1].trim()),
  );
  for (const d of deps) {
    const lib = LIB_OF[d];
    if (lib && !registered.has(lib)) findings.push('package.json  依赖许可  ' + d + '（' + lib + '）未在 ' + TERMS + ' 的许可表里登记');
  }
}

if (findings.length) {
  console.log('仓库检查失败，' + findings.length + ' 处：');
  for (const f of findings) console.log('  ' + f);
  process.exit(1);
}
const total = GROUPS.reduce((n, g) => n + g.words.length, 0);
console.log(
  hasTerms
    ? '仓库检查通过：' + total + ' 个术语、资产清单与 ' + deps.length + ' 个依赖均已登记。'
    : '仓库检查通过：资产清单与 ' + deps.length + ' 个依赖均已登记（未提供术语清单，跳过术语扫描）。'
);
