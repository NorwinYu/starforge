import { CanvasTexture, InstancedBufferAttribute, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace, Sprite, type Color } from 'three';
import { PointsNodeMaterial } from 'three/webgpu';
import { abs, float, instancedBufferAttribute, length, max, min, mix, select, smoothstep, texture, uv, vec2, vec3 } from 'three/tsl';
import { BUILDING_DEFS, CELL, MAP_SIZE, MAX_BUILDINGS, TEAM_BEAST } from '../sim/defs';
import type { Sim } from '../sim/sim';
import type { Terrain } from '../sim/terrain';
import { FAMILIES, familyOf } from '../data/buildings';
import { buildingIcon, drawIcon } from '../ui/icons';

/*
 * A badge over every building that can be seen (docs/04 §12): a dark plate with the drawing of the
 * building's kind in the colour of its family, ringed in the colour of the side it belongs to. It is
 * a fixed number of pixels wherever the building stands, so a base reads from high up as well as close.
 */

const COLS = 8;
const ROWS = 4;
const CELL_PX = 64;
/** Pixels across, and across for the building under the pointer or selected. */
const SIZE = 28;
const SIZE_FOCUS = 38;
/** How far above the top of the building the middle of the badge hangs, in pixels. */
const LIFT_PX = 22;
/** How much of the plate the drawing takes up, out of the 64 pixels of its cell. */
const ART_PX = 52;
/** Badges fade out between these camera distances; from orbit a base is one dot. */
const FADE_FROM = 2600;
const HIDE_FROM = 3400;
/** Closer than this the camera is among the buildings, and a badge would only be in the way. */
const NEAR = 18;

function atlas(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = COLS * CELL_PX;
  canvas.height = ROWS * CELL_PX;
  const g = canvas.getContext('2d')!;
  for (let kind = 0; kind < BUILDING_DEFS.length; kind++) {
    const x = (kind % COLS) * CELL_PX;
    const y = Math.floor(kind / COLS) * CELL_PX;
    const c = FAMILIES[familyOf(kind)].color;
    const r = (c >> 16) & 255;
    const gr = (c >> 8) & 255;
    const b = c & 255;
    const plate = g.createLinearGradient(0, y, 0, y + CELL_PX);
    plate.addColorStop(0, '#1d2631');
    plate.addColorStop(1, '#0a0e13');
    g.fillStyle = plate;
    g.fillRect(x, y, CELL_PX, CELL_PX);
    /* A hairline of the family's colour inside the ring, so the family reads from far off. */
    g.strokeStyle = `rgba(${r},${gr},${b},0.5)`;
    g.lineWidth = 3;
    g.strokeRect(x + 1.5, y + 1.5, CELL_PX - 3, CELL_PX - 3);
    drawIcon(g, buildingIcon(kind), x + (CELL_PX - ART_PX) / 2, y + (CELL_PX - ART_PX) / 2, ART_PX, `rgb(${r},${gr},${b})`, 2);
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.magFilter = LinearFilter;
  tex.generateMipmaps = true;
  return tex;
}

export class Badges {
  readonly sprite: Sprite;
  /** The building drawn larger: the one under the pointer, or the one selected; -1 for none. */
  focus = -1;
  private readonly a = new Float32Array(MAX_BUILDINGS * 4);
  private readonly b = new Float32Array(MAX_BUILDINGS * 4);
  private readonly aAttr: InstancedBufferAttribute;
  private readonly bAttr: InstancedBufferAttribute;

  constructor(
    private readonly terrain: Terrain,
    private readonly teamColors: readonly Color[],
  ) {
    this.aAttr = new InstancedBufferAttribute(this.a, 4);
    this.bAttr = new InstancedBufferAttribute(this.b, 4);
    const A = instancedBufferAttribute<'vec4'>(this.aAttr, 'vec4');
    const B = instancedBufferAttribute<'vec4'>(this.bAttr, 'vec4');
    /* A: where it hangs, how many pixels across. B: the cell of the atlas, the packed side colour, opacity, under construction. */
    const u = uv();
    const p = abs(u.sub(0.5)).mul(2);
    /* A rounded square: negative inside, in units of half the badge. */
    const corner = float(0.3);
    const q = max(p.sub(float(1).sub(corner)), vec2(0, 0));
    const sd = length(q).add(min(max(p.x, p.y).sub(float(1).sub(corner)), float(0))).sub(corner);
    const aa = float(2).div(A.w);
    const cover = float(1).sub(smoothstep(aa.negate(), float(0), sd));
    const ring = smoothstep(float(-0.2).sub(aa), float(-0.2), sd);
    const idx = B.x;
    const col = idx.mod(COLS);
    const row = idx.div(COLS).floor();
    const inner = u.sub(0.5).div(0.8).add(0.5);
    const at = vec2(col.add(inner.x).div(COLS), float(1).sub(row.add(1).div(ROWS)).add(inner.y.div(ROWS)));
    const art = texture(atlas(), at).rgb;
    const packed = B.y;
    const r = packed.div(65536).floor();
    const g = packed.sub(r.mul(65536)).div(256).floor();
    const bl = packed.sub(r.mul(65536)).sub(g.mul(256));
    const side = vec3(r, g, bl).div(255);
    /* A building still going up is drawn faded, its badge greyed. */
    const grey = vec3(art.x.add(art.y).add(art.z).div(3));
    const face = mix(art, grey.mul(0.8), B.w);
    const m = new PointsNodeMaterial();
    m.sizeAttenuation = false;
    m.positionNode = A.xyz;
    m.sizeNode = vec2(A.w, A.w);
    m.colorNode = select(ring.greaterThan(0.5), side, face.mul(0.92));
    m.opacityNode = cover.mul(B.z);
    m.transparent = true;
    m.depthTest = false;
    m.depthWrite = false;
    m.fog = false;
    this.sprite = new Sprite(m);
    this.sprite.count = 0;
    this.sprite.frustumCulled = false;
    this.sprite.renderOrder = 9;
  }

  /**
   * Once a frame. `camX/Y/Z` is where the camera is, in world coordinates, and `pxK` the world size of a
   * pixel one metre away; `dist` the camera's distance to its focus, and `hide` is true in the head.
   */
  update(sim: Sim, viewer: number, dist: number, camX: number, camY: number, camZ: number, pxK: number, hide: boolean): void {
    const show = !hide && dist > NEAR && dist < HIDE_FROM;
    if (!show) {
      this.sprite.count = 0;
      return;
    }
    const alpha = 1 - smooth(FADE_FROM, HIDE_FROM, dist);
    const half = MAP_SIZE / 2;
    const fog = sim.fog[viewer];
    let n = 0;
    for (let k = 0; k < sim.bHigh; k++) {
      if (!sim.bAlive[k]) continue;
      const kind = sim.bKind[k];
      const def = BUILDING_DEFS[kind];
      const x = (sim.bCx[k] + def.size / 2) * CELL;
      const z = (sim.bCz[k] + def.size / 2) * CELL;
      const team = sim.bTeam[k];
      if (team !== viewer && !fog.isSeen(x, z)) continue;
      const building = sim.bProgress[k] < 1;
      const top = this.terrain.heightAt(x, z) + def.height * (building ? 0.25 + 0.75 * sim.bProgress[k] : 1) + 3;
      const wx = x - half;
      const wz = z - half;
      const far = Math.hypot(wx - camX, top - camY, wz - camZ);
      const y = top + LIFT_PX * pxK * far;
      const o = n * 4;
      this.a[o] = wx; this.a[o + 1] = y; this.a[o + 2] = wz; this.a[o + 3] = k === this.focus ? SIZE_FOCUS : SIZE;
      const c = this.teamColors[team === TEAM_BEAST ? this.teamColors.length - 1 : team];
      this.b[o] = kind;
      this.b[o + 1] = Math.round(c.r * 255) * 65536 + Math.round(c.g * 255) * 256 + Math.round(c.b * 255);
      this.b[o + 2] = alpha * (building ? 0.7 : 1);
      this.b[o + 3] = building ? 1 : 0;
      n++;
    }
    this.sprite.count = n;
    if (n === 0) return;
    for (const attr of [this.aAttr, this.bAttr]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, n * 4);
      attr.needsUpdate = true;
    }
  }
}

function smooth(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
