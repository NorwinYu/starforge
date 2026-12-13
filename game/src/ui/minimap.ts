import { BIOME_CRYSTAL, BIOME_LAKE, BIOME_RIFT, BIOME_RUINS, type Biomes } from '../sim/biome';
import { BUILDING_DEFS, BUILDING_NEST, CELL, LAYER_ORBIT, MAP_SIZE, STANCE_WAR, TEAM_BEAST, UNIT_DEFS, UNIT_FROSTSPINE, WELL_X, WELL_Z } from '../sim/defs';
import { FOG_CELL, FOG_N } from '../sim/fog';
import type { Sim } from '../sim/sim';
import type { Terrain } from '../sim/terrain';

/** The side of the map in CSS pixels. */
export const MINIMAP_SIZE = 208;

/** The ground, by kind (sim/biome.ts): frost, crystal, rift, ruins, lake. */
const GROUND: Array<[number, number, number]> = [
  [150, 168, 184],
  [150, 128, 182],
  [86, 74, 70],
  [126, 124, 120],
  [118, 170, 196],
];

const C_OWN = '#6ff2cc';
const C_OWN_BUILDING = '#38c79e';
const C_HERO = '#ffb000';
const C_WAR = '#ff5a48';
const C_PEACE = '#e3d19a';
const C_FRIEND = '#9fe0a8';
const C_BEAST = '#ff8a4a';
const C_NEST = '#d04d8e';

export interface MinimapMarks {
  /** Where the quest line points, or NaN. */
  goalX: number;
  goalZ: number;
  /** The encounter under way, or NaN; `encWarn` while it is about to happen. */
  encX: number;
  encZ: number;
  encWarn: boolean;
  /** The ground the camera sees, as up to four corners in simulation metres. */
  view: Float32Array;
  viewN: number;
  /** Where the player is being hit: x, z for each of `alertN` alerts. */
  alerts: Float32Array;
  alertN: number;
}

export interface MinimapHandlers {
  /** The player pressed or dragged the left button over a point of the map. */
  jump(x: number, z: number): void;
  /** The player pressed the right button over a point of the map. */
  order(x: number, z: number): void;
}

/**
 * The map of the whole battlefield in the corner (docs/04 §12). The ground is drawn once; the fog is
 * redrawn when the player's view of the field changes, and the rest a few times a second. The camera's
 * own forward at its starting heading is up, so the map reads the way the field first does.
 *
 * Simulation x runs right to left and z bottom to top on it: the camera looks along +z at a heading of
 * 0 and its right hand is −x (render/camera.ts).
 */
export class Minimap {
  readonly el: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly ground: HTMLCanvasElement;
  private readonly fog: HTMLCanvasElement;
  private readonly fogCtx: CanvasRenderingContext2D;
  private readonly fogImage: ImageData;
  private fogVersion = -1;
  private readonly dpr: number;
  private dragging = false;

  constructor(parent: HTMLElement, terrain: Terrain, biomes: Biomes, private readonly handlers: MinimapHandlers) {
    this.el = document.createElement('div');
    this.el.className = 'hud-map panel';
    parent.appendChild(this.el);
    this.canvas = document.createElement('canvas');
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(MINIMAP_SIZE * this.dpr);
    this.canvas.height = Math.round(MINIMAP_SIZE * this.dpr);
    this.el.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d')!;
    this.ground = this.paintGround(terrain, biomes);
    this.fog = document.createElement('canvas');
    this.fog.width = FOG_N;
    this.fog.height = FOG_N;
    this.fogCtx = this.fog.getContext('2d')!;
    this.fogImage = this.fogCtx.createImageData(FOG_N, FOG_N);

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const [x, z] = this.toField(e);
      if (e.button === 2) {
        this.handlers.order(x, z);
        return;
      }
      if (e.button !== 0) return;
      this.dragging = true;
      this.canvas.setPointerCapture(e.pointerId);
      this.handlers.jump(x, z);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const [x, z] = this.toField(e);
      this.handlers.jump(x, z);
    });
    const stop = (): void => {
      this.dragging = false;
    };
    this.canvas.addEventListener('pointerup', stop);
    this.canvas.addEventListener('pointercancel', stop);
  }

  /** The point of the field under a pointer event, in simulation metres. */
  private toField(e: PointerEvent): [number, number] {
    const r = this.canvas.getBoundingClientRect();
    const u = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const v = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    return [(1 - u) * MAP_SIZE, (1 - v) * MAP_SIZE];
  }

  /** The ground once, a pixel to a fog cell: the colour of its kind, lit from one side by its slope. */
  private paintGround(terrain: Terrain, biomes: Biomes): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = FOG_N;
    c.height = FOG_N;
    const g = c.getContext('2d')!;
    const img = g.createImageData(FOG_N, FOG_N);
    const d = img.data;
    for (let j = 0; j < FOG_N; j++) {
      for (let i = 0; i < FOG_N; i++) {
        const x = (i + 0.5) * FOG_CELL;
        const z = (j + 0.5) * FOG_CELL;
        const kind = biomes.kindAt(x, z, CELL);
        const base = GROUND[kind] ?? GROUND[0];
        const dx = terrain.heightAt(x + FOG_CELL, z) - terrain.heightAt(x - FOG_CELL, z);
        const dz = terrain.heightAt(x, z + FOG_CELL) - terrain.heightAt(x, z - FOG_CELL);
        const h = terrain.heightAt(x, z);
        const shade = Math.max(0.55, Math.min(1.3, 1 + (dx + dz) * 0.035 + h * 0.002));
        let r = base[0] * shade;
        let gg = base[1] * shade;
        let b = base[2] * shade;
        /* The rift glows in its cracks, and the crystal and the ruins speckle: a hint of what is there. */
        if (kind === BIOME_RIFT && ((i * 7 + j * 13) % 11 === 0)) {
          r = 210;
          gg = 110;
          b = 50;
        } else if ((kind === BIOME_CRYSTAL || kind === BIOME_RUINS) && ((i * 5 + j * 3) % 9 === 0)) {
          r *= 1.15;
          gg *= 1.15;
          b *= 1.2;
        } else if (kind === BIOME_LAKE) {
          r *= 0.92;
          gg *= 1.02;
          b *= 1.08;
        }
        const o = (j * FOG_N + i) * 4;
        d[o] = r;
        d[o + 1] = gg;
        d[o + 2] = b;
        d[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  /** The fog over the ground: dark where nothing was ever seen, though the lie of the land shows through; dimmed where it is not seen now. */
  private paintFog(sim: Sim): void {
    const fog = sim.fog[0];
    if (fog.version === this.fogVersion) return;
    this.fogVersion = fog.version;
    const d = this.fogImage.data;
    const vis = fog.visible;
    const seen = fog.seen;
    for (let k = 0; k < FOG_N * FOG_N; k++) {
      const o = k * 4;
      d[o] = 4;
      d[o + 1] = 7;
      d[o + 2] = 12;
      d[o + 3] = vis[k] === 1 ? 0 : seen[k] === 1 ? 110 : 190;
    }
    this.fogCtx.putImageData(this.fogImage, 0, 0);
  }

  /** Draw the map as it stands. `now` is in seconds, for what pulses. */
  draw(sim: Sim, marks: MinimapMarks, now: number): void {
    const g = this.ctx;
    const px = this.dpr * (MINIMAP_SIZE / MAP_SIZE);
    const W = this.canvas.width;
    /* Simulation metres straight in: x and z both run backwards across the canvas (see above). */
    g.setTransform(-px, 0, 0, -px, W, W);
    g.imageSmoothingEnabled = true;
    g.drawImage(this.ground, 0, 0, MAP_SIZE, MAP_SIZE);
    this.paintFog(sim);
    g.drawImage(this.fog, 0, 0, MAP_SIZE, MAP_SIZE);
    /* One pixel of the map, in metres. */
    const m = 1 / px;

    /* The main well, known from the start. */
    g.lineWidth = 1.5 * m;
    g.strokeStyle = sim.beasts.lit ? C_HERO : '#66e8ff';
    g.beginPath();
    g.arc(WELL_X, WELL_Z, 5 * m, 0, Math.PI * 2);
    g.stroke();

    /* Buildings, where the player has seen them; its own always. */
    for (let k = 0; k < sim.bHigh; k++) {
      if (sim.bAlive[k] !== 1) continue;
      const team = sim.bTeam[k];
      const size = BUILDING_DEFS[sim.bKind[k]].size * CELL;
      const x = sim.bCx[k] * CELL;
      const z = sim.bCz[k] * CELL;
      if (team !== 0 && !sim.isSeenBy(0, x + size / 2, z + size / 2)) {
        /* Not seen, but the hero's core senses it from the third realm on: a hollow mark. */
        if (!sim.coreSenses(x, z)) continue;
        g.strokeStyle = sim.bKind[k] === BUILDING_NEST ? C_NEST : this.stanceColour(sim, team);
        g.lineWidth = 1.5 * m;
        g.strokeRect(x + size / 2 - 3 * m, z + size / 2 - 3 * m, 6 * m, 6 * m);
        continue;
      }
      if (sim.bKind[k] === BUILDING_NEST) g.fillStyle = C_NEST;
      else if (team === 0) g.fillStyle = C_OWN_BUILDING;
      else g.fillStyle = this.stanceColour(sim, team);
      const s = Math.max(size, 3 * m);
      g.fillRect(x + size / 2 - s / 2, z + size / 2 - s / 2, s, s);
    }

    /* Units: the player's own everywhere, the others where the player sees them. */
    const dot = 2.2 * m;
    for (let i = 0; i < sim.uHigh; i++) {
      if (sim.uAlive[i] !== 1 || i === sim.heroId) continue;
      const team = sim.uTeam[i];
      const x = sim.uX[i];
      const z = sim.uZ[i];
      if (team !== 0) {
        if (!sim.isVisibleTo(0, x, z) || sim.hiddenFrom(i, 0)) continue;
        g.fillStyle = team === TEAM_BEAST ? C_BEAST : this.stanceColour(sim, team);
      } else {
        if (UNIT_DEFS[sim.uKind[i]].layer === LAYER_ORBIT) continue;
        g.fillStyle = C_OWN;
      }
      const s = sim.uKind[i] === UNIT_FROSTSPINE ? dot * 2.4 : dot;
      g.fillRect(x - s / 2, z - s / 2, s, s);
    }

    /* Where the player is being hit: a red ring that keeps opening out. */
    for (let a = 0; a < marks.alertN; a++) {
      const t = (now * 0.9 + a * 0.3) % 1;
      g.strokeStyle = `rgba(255, 80, 60, ${(1 - t).toFixed(3)})`;
      g.lineWidth = 2 * m;
      g.beginPath();
      g.arc(marks.alerts[a * 2], marks.alerts[a * 2 + 1], (4 + t * 14) * m, 0, Math.PI * 2);
      g.stroke();
    }

    /* The quest line's goal and the encounter: the diamonds of the markers on the screen. */
    if (!Number.isNaN(marks.goalX)) this.diamond(marks.goalX, marks.goalZ, 4.5 * m, '#66e8ff', m);
    if (!Number.isNaN(marks.encX) && (!marks.encWarn || now % 0.6 < 0.36)) this.diamond(marks.encX, marks.encZ, 4.5 * m, marks.encWarn ? '#ff5a3a' : '#ff9a4a', m);

    /* The hero: a larger amber mark with a dark rim. */
    const h = sim.heroId;
    if (h >= 0 && sim.uAlive[h] === 1) {
      g.fillStyle = '#0a0f14';
      g.beginPath();
      g.arc(sim.uX[h], sim.uZ[h], 4.2 * m, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = C_HERO;
      g.beginPath();
      g.arc(sim.uX[h], sim.uZ[h], 3 * m, 0, Math.PI * 2);
      g.fill();
    }

    /* What the camera sees. */
    if (marks.viewN >= 3) {
      g.strokeStyle = 'rgba(234, 243, 248, 0.85)';
      g.lineWidth = 1.2 * m;
      g.beginPath();
      g.moveTo(marks.view[0], marks.view[1]);
      for (let k = 1; k < marks.viewN; k++) g.lineTo(marks.view[k * 2], marks.view[k * 2 + 1]);
      g.closePath();
      g.stroke();
    }
  }

  private diamond(x: number, z: number, r: number, colour: string, m: number): void {
    const g = this.ctx;
    g.strokeStyle = colour;
    g.lineWidth = 1.8 * m;
    g.beginPath();
    g.moveTo(x + r, z);
    g.lineTo(x, z + r);
    g.lineTo(x - r, z);
    g.lineTo(x, z - r);
    g.closePath();
    g.stroke();
  }

  private stanceColour(sim: Sim, team: number): string {
    const st = sim.stanceAt(0, team);
    return st === STANCE_WAR ? C_WAR : st === 0 ? C_PEACE : C_FRIEND;
  }

  dispose(): void {
    this.el.remove();
  }
}
