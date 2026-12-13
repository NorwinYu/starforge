// Builds every asset from its Blender script, writes the manifest, and checks it (CONTRIBUTING.md;
// success standard S8: every asset file traces to a generator, and one command rebuilds them all).
//
//   node tools/assets/build.mjs                      build into game/public/assets (cached) and write the manifest
//   node tools/assets/build.mjs --out <dir>          build into another directory (a rebuild for comparison)
//   node tools/assets/build.mjs --only frame.chigui  build one asset
//   node tools/assets/build.mjs --force              rebuild even when the cache says the output is current
//   node tools/assets/build.mjs --manifest           do not run Blender: hash what is on disk and write the manifest
//   node tools/assets/build.mjs --check              verify the files on disk against the manifest
//   node tools/assets/build.mjs --compare <dir>      compare a rebuild with the manifest (glb exactly, textures within a tolerance)
//
// Geometry is compared by hash: the generators are deterministic. Baked textures are not bit-reproducible
// (Cycles on the GPU), so they are compared by mean absolute difference, and the number is printed.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SHIPPED = join(ROOT, 'game/public/assets');
const BLENDER = process.env.SF_BLENDER ?? '/Applications/Blender.app/Contents/MacOS/Blender';
const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : def;
};
const flag = (name) => args.includes(name);

/** Every asset: one generator, one or more output files (see CONTRIBUTING.md). The seed is read from the generator. */
const ASSETS = [
  { id: 'mech.hero', generator: 'tools/blender/mech/hero.py', outputs: ['mech/hero.glb', 'mech/hero_mask.webp', 'mech/hero_normal.webp'] },
  { id: 'mech.exo', generator: 'tools/blender/mech/exo.py', outputs: ['mech/exo.glb'] },
  { id: 'building.hq', generator: 'tools/blender/buildings/hq.py', outputs: ['buildings/hq.glb'] },
  { id: 'building.power', generator: 'tools/blender/buildings/power.py', outputs: ['buildings/power.glb'] },
  { id: 'building.barracks', generator: 'tools/blender/buildings/barracks.py', outputs: ['buildings/barracks.glb'] },
  { id: 'building.refinery', generator: 'tools/blender/buildings/refinery.py', outputs: ['buildings/refinery.glb'] },
  { id: 'building.factory', generator: 'tools/blender/buildings/factory.py', outputs: ['buildings/factory.glb'] },
  { id: 'building.turret', generator: 'tools/blender/buildings/turret.py', outputs: ['buildings/turret.glb'] },
  { id: 'building.depot', generator: 'tools/blender/buildings/depot.py', outputs: ['buildings/depot.glb'] },
  { id: 'building.radar', generator: 'tools/blender/buildings/radar.py', outputs: ['buildings/radar.glb'] },
  { id: 'building.missile', generator: 'tools/blender/buildings/missile.py', outputs: ['buildings/missile.glb'] },
  { id: 'building.mine', generator: 'tools/blender/buildings/mine.py', outputs: ['buildings/mine.glb'] },
  { id: 'building.habitat', generator: 'tools/blender/buildings/habitat.py', outputs: ['buildings/habitat.glb'] },
  { id: 'building.shipyard', generator: 'tools/blender/buildings/shipyard.py', outputs: ['buildings/shipyard.glb'] },
  { id: 'building.orbital', generator: 'tools/blender/buildings/orbital.py', outputs: ['buildings/orbital.glb'] },
  { id: 'building.fusion', generator: 'tools/blender/buildings/fusion.py', outputs: ['buildings/fusion.glb'] },
  { id: 'building.solar', generator: 'tools/blender/buildings/solar.py', outputs: ['buildings/solar.glb'] },
  { id: 'building.battery', generator: 'tools/blender/buildings/battery.py', outputs: ['buildings/battery.glb'] },
  { id: 'building.storage', generator: 'tools/blender/buildings/storage.py', outputs: ['buildings/storage.glb'] },
  { id: 'building.rare', generator: 'tools/blender/buildings/rare.py', outputs: ['buildings/rare.glb'] },
  { id: 'building.lab', generator: 'tools/blender/buildings/lab.py', outputs: ['buildings/lab.glb'] },
  { id: 'building.compute', generator: 'tools/blender/buildings/compute.py', outputs: ['buildings/compute.glb'] },
  { id: 'building.airfield', generator: 'tools/blender/buildings/airfield.py', outputs: ['buildings/airfield.glb'] },
  { id: 'building.comms', generator: 'tools/blender/buildings/comms.py', outputs: ['buildings/comms.glb'] },
  { id: 'building.command', generator: 'tools/blender/buildings/command.py', outputs: ['buildings/command.glb'] },
  { id: 'building.railgun', generator: 'tools/blender/buildings/railgun.py', outputs: ['buildings/railgun.glb'] },
  { id: 'building.shield', generator: 'tools/blender/buildings/shield.py', outputs: ['buildings/shield.glb'] },
  { id: 'building.aa', generator: 'tools/blender/buildings/aa.py', outputs: ['buildings/aa.glb'] },
  { id: 'building.silo', generator: 'tools/blender/buildings/silo.py', outputs: ['buildings/silo.glb'] },
  { id: 'building.nest', generator: 'tools/blender/buildings/nest.py', outputs: ['buildings/nest.glb'] },
  /* The command machine is the assembly in mech/hero.glb; every other unit is a static model. */
  { id: 'unit.tank', generator: 'tools/blender/units/tank.py', outputs: ['units/tank.glb'] },
  { id: 'unit.soldier', generator: 'tools/blender/units/soldier.py', outputs: ['units/soldier.glb'] },
  { id: 'unit.scout', generator: 'tools/blender/units/scout.py', outputs: ['units/scout.glb'] },
  { id: 'unit.mech', generator: 'tools/blender/units/mech.py', outputs: ['units/mech.glb'] },
  { id: 'unit.pilot', generator: 'tools/blender/units/pilot.py', outputs: ['units/pilot.glb'] },
  { id: 'unit.engineer', generator: 'tools/blender/units/engineer.py', outputs: ['units/engineer.glb'] },
  { id: 'unit.launcher', generator: 'tools/blender/units/launcher.py', outputs: ['units/launcher.glb'] },
  { id: 'unit.hover', generator: 'tools/blender/units/hover.py', outputs: ['units/hover.glb'] },
  { id: 'unit.lander', generator: 'tools/blender/units/lander.py', outputs: ['units/lander.glb'] },
  { id: 'unit.frigate', generator: 'tools/blender/units/frigate.py', outputs: ['units/frigate.glb'] },
  { id: 'unit.destroyer', generator: 'tools/blender/units/destroyer.py', outputs: ['units/destroyer.glb'] },
  { id: 'unit.cruiser', generator: 'tools/blender/units/cruiser.py', outputs: ['units/cruiser.glb'] },
  { id: 'unit.heavy', generator: 'tools/blender/units/heavy.py', outputs: ['units/heavy.glb'] },
  { id: 'unit.sniper', generator: 'tools/blender/units/sniper.py', outputs: ['units/sniper.glb'] },
  { id: 'unit.artillery', generator: 'tools/blender/units/artillery.py', outputs: ['units/artillery.glb'] },
  { id: 'unit.aatrack', generator: 'tools/blender/units/aatrack.py', outputs: ['units/aatrack.glb'] },
  { id: 'unit.lightmech', generator: 'tools/blender/units/lightmech.py', outputs: ['units/lightmech.glb'] },
  { id: 'unit.dropmech', generator: 'tools/blender/units/dropmech.py', outputs: ['units/dropmech.glb'] },
  { id: 'unit.drone', generator: 'tools/blender/units/drone.py', outputs: ['units/drone.glb'] },
  { id: 'unit.fighter', generator: 'tools/blender/units/fighter.py', outputs: ['units/fighter.glb'] },
  /* The beasts: crystal life, one model per tier, plus what they leave behind. */
  { id: 'unit.shardling', generator: 'tools/blender/units/shardling.py', outputs: ['units/shardling.glb'] },
  { id: 'unit.prismhorn', generator: 'tools/blender/units/prismhorn.py', outputs: ['units/prismhorn.glb'] },
  { id: 'unit.spinecaster', generator: 'tools/blender/units/spinecaster.py', outputs: ['units/spinecaster.glb'] },
  { id: 'unit.skydisc', generator: 'tools/blender/units/skydisc.py', outputs: ['units/skydisc.glb'] },
  { id: 'unit.clustertitan', generator: 'tools/blender/units/clustertitan.py', outputs: ['units/clustertitan.glb'] },
  { id: 'unit.stareater', generator: 'tools/blender/units/stareater.py', outputs: ['units/stareater.glb'] },
  { id: 'unit.frostspine', generator: 'tools/blender/units/frostspine.py', outputs: ['units/frostspine.glb'] },
  /* The three that are no tier at all: the burrower, the warden and the burster (docs/02 §7.5). */
  { id: 'unit.burrower', generator: 'tools/blender/units/burrower.py', outputs: ['units/burrower.glb'] },
  { id: 'unit.warden', generator: 'tools/blender/units/warden.py', outputs: ['units/warden.glb'] },
  { id: 'unit.burster', generator: 'tools/blender/units/burster.py', outputs: ['units/burster.glb'] },
  { id: 'unit.husk', generator: 'tools/blender/units/husk.py', outputs: ['units/husk.glb'] },
];
/** The id each output file is registered under in the manifest. */
const outputId = (assetId, file) => {
  const stem = file.replace(/\.[^.]+$/, '');
  const base = stem.split('/').pop();
  if (file.endsWith('_mask.webp')) return `${assetId}.mask`;
  if (file.endsWith('_normal.webp')) return `${assetId}.normal`;
  void base;
  return assetId;
};

const sha256 = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
const seedOf = (generator) => {
  const m = /^SEED\s*=\s*(\d+)/m.exec(readFileSync(join(ROOT, generator), 'utf8'));
  return m ? Number(m[1]) : 0;
};
const blenderVersion = () => {
  const r = spawnSync(BLENDER, ['--version'], { encoding: 'utf8' });
  const m = /Blender\s+([\d.]+)/.exec(r.stdout ?? '');
  return m ? m[1] : 'unknown';
};
/** What the output depends on: the generator, the shared library and the tool. */
const cacheKey = (asset, version) => {
  const h = createHash('sha256');
  h.update(version);
  h.update(readFileSync(join(ROOT, asset.generator)));
  const lib = join(ROOT, 'tools/blender/lib');
  for (const f of readdirSync(lib).sort()) if (f.endsWith('.py')) h.update(readFileSync(join(lib, f)));
  for (const o of asset.outputs) h.update(o);
  return h.digest('hex').slice(0, 16);
};

const readManifest = (dir) => {
  const p = join(dir, 'manifest.json');
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null;
};
/**
 * `key` says which sources a file was built from, so it only moves for the assets this run rebuilt
 * (`built`). Rewriting it for every file would make a stale output look up to date after a partial build.
 */
const writeManifest = (dir, version, built = new Set()) => {
  const oldByFile = new Map((readManifest(dir)?.assets ?? []).map((a) => [a.file, a]));
  const entries = [];
  for (const asset of ASSETS) {
    for (const file of asset.outputs) {
      const path = join(dir, file);
      if (!existsSync(path)) throw new Error(`missing output ${file} (${asset.id})`);
      const was = oldByFile.get(file);
      entries.push({
        id: outputId(asset.id, file),
        file,
        bytes: statSync(path).size,
        hash: `sha256:${sha256(path)}`,
        generator: asset.generator,
        seed: seedOf(asset.generator),
        key: !built.has(asset.id) && was ? was.key : cacheKey(asset, version),
        tools: { blender: version },
      });
    }
  }
  const manifest = {
    version: 1,
    note: 'Generated by tools/assets/build.mjs; the asset rules are in CONTRIBUTING.md. Geometry is reproducible bit for bit; baked textures are not (Cycles on the GPU) and are compared with a tolerance by --compare.',
    assets: entries,
  };
  writeFileSync(join(dir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
};

const walk = (dir, base = dir) => {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p, base));
    else out.push(relative(base, p));
  }
  return out;
};

// ---- build ------------------------------------------------------------------------------------

const build = (dir, version) => {
  const only = opt('--only', null);
  const force = flag('--force');
  const old = readManifest(dir);
  const oldByFile = new Map((old?.assets ?? []).map((a) => [a.file, a]));
  let built = 0;
  const builtIds = new Set();
  const t0 = Date.now();
  for (const asset of ASSETS) {
    if (only && asset.id !== only) continue;
    const key = cacheKey(asset, version);
    const current = asset.outputs.every((f) => {
      const p = join(dir, f);
      const was = oldByFile.get(f);
      return existsSync(p) && was?.key === key && was.hash === `sha256:${sha256(p)}`;
    });
    if (current && !force) {
      console.log(`skip   ${asset.id} (up to date)`);
      continue;
    }
    const t = Date.now();
    const r = spawnSync(BLENDER, ['-b', '--factory-startup', '-P', join(ROOT, asset.generator), '--', join(dir, asset.outputs[0])], { encoding: 'utf8', maxBuffer: 1 << 28 });
    const tail = (r.stdout ?? '').trim().split('\n').slice(-2).join(' | ');
    if (r.status !== 0) {
      console.error(`FAILED ${asset.id} (exit ${r.status})\n${r.stderr ?? ''}\n${tail}`);
      process.exit(1);
    }
    for (const f of asset.outputs) {
      if (!existsSync(join(dir, f))) {
        console.error(`FAILED ${asset.id}: ${f} was not written`);
        process.exit(1);
      }
    }
    built++;
    builtIds.add(asset.id);
    console.log(`build  ${asset.id} in ${((Date.now() - t) / 1000).toFixed(1)} s — ${tail}`);
  }
  const manifest = writeManifest(dir, version, builtIds);
  console.log(`${built} built, ${manifest.assets.length} files in the manifest, ${((Date.now() - t0) / 1000).toFixed(1)} s in all`);
};

// ---- check ------------------------------------------------------------------------------------

const check = (dir) => {
  const manifest = readManifest(dir);
  if (!manifest) {
    console.error(`no manifest in ${dir}`);
    process.exit(1);
  }
  const problems = [];
  const registered = new Set();
  const assetOf = new Map();
  for (const asset of ASSETS) for (const f of asset.outputs) assetOf.set(f, asset);
  for (const a of manifest.assets) {
    registered.add(a.file);
    const p = join(dir, a.file);
    if (!existsSync(p)) {
      problems.push(`missing file: ${a.file}`);
      continue;
    }
    const asset = assetOf.get(a.file);
    if (!asset) problems.push(`file not in the asset table: ${a.file}`);
    else if (a.key !== cacheKey(asset, version)) problems.push(`built from an older generator or library: ${a.file}`);
    if (statSync(p).size !== a.bytes) problems.push(`size differs: ${a.file} (${statSync(p).size} vs ${a.bytes})`);
    if (`sha256:${sha256(p)}` !== a.hash) problems.push(`hash differs: ${a.file}`);
    if (!existsSync(join(ROOT, a.generator))) problems.push(`generator not found: ${a.generator}`);
    const seed = seedOf(a.generator);
    if (seed !== a.seed) problems.push(`seed differs from the generator: ${a.file} (${a.seed} in the manifest, ${seed} in ${a.generator})`);
  }
  for (const f of walk(dir)) {
    if (f === 'manifest.json') continue;
    if (!registered.has(f)) problems.push(`file not in the manifest: ${f}`);
  }
  if (problems.length) {
    for (const p of problems) console.error(`  ${p}`);
    console.error(`${problems.length} problem(s) in ${dir}`);
    process.exit(1);
  }
  console.log(`${manifest.assets.length} files match the manifest, every one has a generator, nothing extra in ${dir}`);
};

// ---- compare ----------------------------------------------------------------------------------

const DIFF = [
  'import sys, json',
  'from PIL import Image, ImageChops, ImageStat',
  'a = Image.open(sys.argv[1]).convert("RGB")',
  'b = Image.open(sys.argv[2]).convert("RGB")',
  'if a.size != b.size:',
  '    print(json.dumps({"ok": False, "reason": "size", "a": a.size, "b": b.size}))',
  '    sys.exit(0)',
  'd = ImageChops.difference(a, b)',
  'mad = sum(ImageStat.Stat(d).mean) / 3',
  'print(json.dumps({"ok": True, "mad": mad, "max": max(e[1] for e in d.getextrema()), "size": a.size}))',
].join('\n');

/** How far apart two images are: mean absolute difference per channel, 0 to 255. */
const imageDiff = (a, b) => {
  const r = spawnSync('python3', ['-c', DIFF, a, b], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`image diff failed: ${r.stderr}`);
  return JSON.parse(r.stdout);
};

const compare = (dir) => {
  const manifest = readManifest(SHIPPED);
  if (!manifest) {
    console.error(`no manifest in ${SHIPPED}`);
    process.exit(1);
  }
  const tolerance = Number(opt('--tolerance', '2'));
  let bad = 0;
  for (const a of manifest.assets) {
    const p = join(dir, a.file);
    if (!existsSync(p)) {
      console.error(`  missing in the rebuild: ${a.file}`);
      bad++;
      continue;
    }
    if (!a.file.endsWith('.webp')) {
      const same = `sha256:${sha256(p)}` === a.hash;
      console.log(`  ${same ? 'same    ' : 'DIFFERS '} ${a.file}`);
      if (!same) bad++;
      continue;
    }
    const d = imageDiff(join(SHIPPED, a.file), p);
    if (!d.ok) {
      console.error(`  DIFFERS  ${a.file} (${d.reason}: ${d.a} vs ${d.b})`);
      bad++;
      continue;
    }
    const ok = d.mad <= tolerance;
    console.log(`  ${ok ? 'close   ' : 'DIFFERS '} ${a.file} — mean difference ${d.mad.toFixed(3)} of 255, largest ${d.max}, tolerance ${tolerance}`);
    if (!ok) bad++;
  }
  if (bad) {
    console.error(`${bad} file(s) differ from the manifest`);
    process.exit(1);
  }
  console.log(`the rebuild in ${dir} matches the manifest (${manifest.assets.length} files)`);
};

// ---- go ---------------------------------------------------------------------------------------

const version = blenderVersion();
const dir = resolve(opt('--out', SHIPPED));
if (flag('--check')) check(dir);
else if (opt('--compare', null) !== null) compare(resolve(opt('--compare')));
else if (flag('--manifest')) {
  const m = writeManifest(dir, version);
  console.log(`wrote the manifest for ${m.assets.length} files in ${dir}`);
} else {
  mkdirSync(dir, { recursive: true });
  build(dir, version);
}
