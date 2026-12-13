import { LinearMipmapLinearFilter, NoColorSpace, TextureLoader } from 'three/webgpu';
import { BUILDING_DEFS, UNIT_DEFS } from '../sim/defs';
import { type BakedMaps, type PartRig, assemblyMaterials, crystalMaterials, surfaceMaterials, type SurfaceMaterials, withRig } from './materials';
import { type AssemblyModel, type ModelGeometry, loadAssembly, loadModel } from './models';

/**
 * Every model the battle scene can show, by kind. A kind whose file is missing or fails to load gets null
 * and is drawn as a greybox box, so the game still runs while the asset pipeline is incomplete.
 */
export interface ModelLibrary {
  units: (ModelGeometry | null)[];
  buildings: (ModelGeometry | null)[];
  hero: AssemblyModel | null;
  /** The pilot's exo-suit: the same kind of assembly, posed by the same gait when the hero is on foot. */
  exo: AssemblyModel | null;
  /** What a beast leaves behind on the ground. */
  husk: ModelGeometry | null;
  /** The shaders crystal life is drawn with; the machines use `materials`. */
  crystal: SurfaceMaterials;
  /** The same, taking the hue of the nest from the instance colour (docs/02 §7.5). */
  crystalTint: SurfaceMaterials;
  /** Shared by every instanced model. */
  materials: SurfaceMaterials;
  /** The same two sets for a model with moving parts, on the rig of the pool that draws it (models.ts ModelPool). */
  rigged: { crystal: (rig: PartRig) => SurfaceMaterials; crystalTint: (rig: PartRig) => SurfaceMaterials; materials: (rig: PartRig) => SurfaceMaterials };
  /** Whether the backend reads storage buffers in the vertex stage (WebGPU, not WebGL 2): how the pools keep their matrices. */
  storage: boolean;
}

/** The hero's paint: worn amber, the colour of the player's side. */
const HERO_PAINT = 0xd6a53a;
/** The pilot's own suit: the pale armour of the body that walks (render/world.ts PILOT_COLOR). */
const EXO_PAINT = 0xf2f4f7;
const BASE = import.meta.env.BASE_URL;

async function optional<T>(what: string, load: () => Promise<T>): Promise<T | null> {
  try {
    return await load();
  } catch (err) {
    console.warn(`model ${what} not loaded: ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
}

/** The files tools/assets/build.mjs wrote, or null when the list cannot be read (then every model is tried). */
async function loadManifest(): Promise<Set<string> | null> {
  try {
    const res = await fetch(`${BASE}assets/manifest.json`, { cache: 'no-cache' });
    if (!res.ok) return null;
    const data = (await res.json()) as { assets?: { file: string }[] };
    return new Set((data.assets ?? []).map((a) => a.file));
  } catch {
    return null;
  }
}

async function heroMaps(known: Set<string> | null): Promise<BakedMaps | undefined> {
  if (known && !(known.has('mech/hero_mask.webp') && known.has('mech/hero_normal.webp'))) return undefined;

  const loader = new TextureLoader();
  const load = async (kind: string) => {
    const t = await loader.loadAsync(`${BASE}assets/mech/hero_${kind}.webp`);
    t.flipY = false;
    t.colorSpace = NoColorSpace;
    t.minFilter = LinearMipmapLinearFilter;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  };
  try {
    const [mask, normal] = await Promise.all([load('mask'), load('normal')]);
    return { mask, normal };
  } catch {
    return undefined;
  }
}

const MACHINES = { wear: 0.85, frost: 0.4, snow: 0.75 };

export async function loadLibrary(storage: boolean): Promise<ModelLibrary> {
  const materials = surfaceMaterials(MACHINES);
  /* A kind the pipeline has not built yet is not requested at all: no 404, no warning, just a box. */
  const known = await loadManifest();
  const has = (file: string) => known === null || known.has(file);
  const units = await Promise.all(UNIT_DEFS.map((d) => (has(`units/${d.name}.glb`) ? optional(`units/${d.name}`, () => loadModel(`${BASE}assets/units/${d.name}.glb`)) : null)));
  const buildings = await Promise.all(BUILDING_DEFS.map((d) => (has(`buildings/${d.name}.glb`) ? optional(`buildings/${d.name}`, () => loadModel(`${BASE}assets/buildings/${d.name}.glb`, { banded: true })) : null)));
  const maps = await heroMaps(known);
  const hero = has('mech/hero.glb') ? await optional('mech/hero', () => loadAssembly(`${BASE}assets/mech/hero.glb`, assemblyMaterials(HERO_PAINT, { wear: 1.0, frost: 0.5, maps }))) : null;
  const exo = has('mech/exo.glb') ? await optional('mech/exo', () => loadAssembly(`${BASE}assets/mech/exo.glb`, assemblyMaterials(EXO_PAINT, { wear: 0.6, frost: 0.3, steady: true }))) : null;
  const husk = has('units/husk.glb') ? await optional('units/husk', () => loadModel(`${BASE}assets/units/husk.glb`)) : null;
  const rigged = {
    crystal: (rig: PartRig) => withRig(crystalMaterials(), rig),
    crystalTint: (rig: PartRig) => withRig(crystalMaterials(true), rig),
    materials: (rig: PartRig) => withRig(surfaceMaterials(MACHINES), rig),
  };
  return { units, buildings, hero, exo, husk, crystal: crystalMaterials(), crystalTint: crystalMaterials(true), materials, rigged, storage };
}
