/**
 * A player that finishes the first act from a new game. It uses nothing but what a player has — orders
 * through `sim.issue`, and the verbs of the quest line (smelt, store, wake the core, talk, light the
 * well) — and never writes to the state of the battle, so a run of it is a run of the game.
 *
 * The base is run by the ordinary opponent mind (sim/ai.ts) on the player's side; what this adds is the
 * hero's own business and where the army is sent. Alone (`solo`), the same mind builds and researches
 * but fields nobody, and the hero is left to do the act with its own two hands.
 */
import { OBJ_NEST } from '../../src/sim/act';
import { Ai } from '../../src/sim/ai';
import {
  BUILDING_AA,
  BUILDING_BARRACKS,
  BUILDING_DEFS,
  BUILDING_DEPOT,
  BUILDING_HABITAT,
  BUILDING_ID_BASE,
  BUILDING_LAB,
  BUILDING_NEST,
  BUILDING_RADAR,
  BUILDING_REFINERY,
  BUILDING_TURRET,
  CHARGE_WIDTH,
  GRID,
  LAYER_GROUND,
  ORDER_IDLE,
  SKILL_BURROW,
  SKILL_CHARGE,
  SKILL_DRAIN,
  TEAM_BEAST,
  TECH_AA,
  TECH_HEAVY,
  TECH_MARKSMAN,
  UNIT_ARTILLERY,
  UNIT_DEFS,
  UNIT_FROSTSPINE,
  UNIT_SOLDIER,
  WELL_X,
  WELL_Z,
} from '../../src/sim/defs';
import {
  GUIDE_BLOCKADE,
  GUIDE_BOSS,
  GUIDE_CORE,
  GUIDE_CREW,
  GUIDE_FAR_NEST,
  GUIDE_HUNT,
  GUIDE_NEST,
  GUIDE_RADAR,
  GUIDE_SMELT,
  GUIDE_WAKE,
  GUIDE_WELL,
} from '../../src/sim/guide';
import { cellOf } from '../../src/sim/grid';
import { BREAK_COUNT, BREAK_TIER, canBreak, smeltRadius } from '../../src/sim/hero';
import type { Sim } from '../../src/sim/sim';

/** Steps between two decisions. */
const THINK = 20;
/** The game layer lights the well only from this close (game/battle.ts). */
const LIGHT_RANGE = 90;
/** How close to a core the hero parks itself. */
const BESIDE = 26;
/** How close a beast going for the hero has to be before the hero turns on it. */
const BITE = 30;
/** How many troops have to be at the boss before the hero goes in, and how many steps it waits for them at most. */
const BOSS_ESCORT = 5;
const BOSS_PATIENCE = 60 * 60;
/** How many troops it brings to the well before it lights it, and how many steps it waits for them at most. */
const WELL_ARMY = 20;
/** The most troops that march on the master once the tide is running: what is over that stays with the base. */
const MARCH_CAP = 30;
const WELL_PATIENCE = 8 * 60 * 60;
/** How many towers it stands round the well to hold it against the tide, how many anti-air arrays for the discs, and what it keeps in hand for the base. */
const WELL_TURRETS = 4;
const WELL_AA = 3;
const TOWER_RESERVE = 150;
/** How far it grows the base before the tide: room for the army, and the income that fills it. */
const HABITATS = 3;
const REFINERIES = 3;
/** How far past the edge of a frost burst the hero steps to be clear of it. */
const CLEAR = 14;
/** How far past the edge of a frost burst the army is kept while it is gathering. */
const STAND_OFF = 8;
/** How far past the edge of a frost burst the army steps: only as far as it can walk in the warning. */
const NOVA_STEP = 5;
/** Below this share of its life the hero falls back out of the fight to heal, and goes in again above the second. */
const LOW = 0.3;
const HEALED = 0.9;
/** How many troops the army waits for before it marches on a nest, by the tier of the nest. */
const NEED = [0, 5, 7, 9, 11, 14];
export class ActPlayer {
  private readonly ai: Ai;
  private next = 0;
  private destX = NaN;
  private destZ = NaN;
  private target = -1;
  private nest = -1;
  private bossSince = -1;
  private wellSince = -1;
  private resting = false;

  /**
   * @param solo the hero alone: the base builds and researches but fields nobody and there is no army to
   *   send, so the act has to be done with the hero's own two hands.
   */
  constructor(
    private readonly sim: Sim,
    private readonly solo = false,
  ) {
    this.ai = new Ai(0, false, solo);
  }

  /** Decide again when it is time to. */
  update(): void {
    const sim = this.sim;
    if (sim.step < this.next) return;
    this.next = sim.step + THINK;
    /* The player's own orders come first: what the line asks for is paid for before the base spends on anything else. */
    this.line();
    this.ai.update(sim);
    if (sim.winner >= 0) return;
    this.hero();
    if (!this.solo) this.army();
  }

  /** How many buildings of a kind the player's side has, built or going up. */
  private count(kind: number): number {
    let n = 0;
    for (let k = 0; k < this.sim.bHigh; k++) if (this.sim.bAlive[k] === 1 && this.sim.bTeam[k] === 0 && this.sim.bKind[k] === kind) n++;
    return n;
  }

  /** How many buildings of a kind the player's side has within a radius of a point, built or going up. */
  private countNear(kind: number, x: number, z: number, radius: number): number {
    const sim = this.sim;
    let n = 0;
    for (let k = 0; k < sim.bHigh; k++) {
      if (sim.bAlive[k] !== 1 || sim.bTeam[k] !== 0 || sim.bKind[k] !== kind) continue;
      if (Math.hypot(sim.buildingX(k) - x, sim.buildingZ(k) - z) < radius) n++;
    }
    return n;
  }

  /** Order a building of a kind near a cell, when the side may build it and can pay for it. */
  private build(kind: number, near: number, minRing: number, maxRing: number): void {
    const sim = this.sim;
    const st = sim.teams[0];
    if (!sim.buildingUnlocked(0, kind) || st.minerals < BUILDING_DEFS[kind].cost + TOWER_RESERVE) return;
    /* A tower that is built while the side is short of power shoots nothing. */
    if (BUILDING_DEFS[kind].dmg > 0 && st.power < 0) return;
    const cell = sim.findSpot(kind, near, minRing, maxRing);
    if (cell >= 0) sim.issue({ t: 'build', team: 0, kind, cx: cell % GRID, cz: (cell / GRID) | 0 });
  }

  /** Whether the well is held as the line asks: towers standing round it against the tide, and anti-air for the discs. */
  private wellHeld(): boolean {
    return this.countNear(BUILDING_TURRET, WELL_X, WELL_Z, 260) >= WELL_TURRETS && this.countNear(BUILDING_AA, WELL_X, WELL_Z, 260) >= WELL_AA;
  }

  /** What the line asks of the base that the ordinary base manager does not do by itself. */
  private line(): void {
    const sim = this.sim;
    const st = sim.teams[0];
    const hq = sim.teams[0].hq;
    const home = cellOf(sim.buildingX(hq), sim.buildingZ(hq));
    const step = sim.guideStep;
    /* The line asks for a radar, whoever is playing: it is the one building the hero alone still raises. */
    if (step === GUIDE_RADAR && this.count(BUILDING_RADAR) === 0) this.build(BUILDING_RADAR, home, 5, 18);
    if (this.solo) {
      /* With nobody to field, the one soldier the line asks for is the player's own order, and nothing else is built. */
      if (step === GUIDE_CREW && sim.trained === 0) {
        const barracks = sim.hasBuilding(0, BUILDING_BARRACKS);
        if (barracks >= 0) sim.issue({ t: 'train', team: 0, building: barracks, kind: UNIT_SOLDIER });
      }
      return;
    }
    /* The tide asks for an army: the base is grown first, in room for it, in the income that fills it and in the tools it fights with. */
    if (step >= GUIDE_NEST) {
      if (this.count(BUILDING_LAB) === 0) this.build(BUILDING_LAB, home, 5, 18);
      else if (this.count(BUILDING_REFINERY) < REFINERIES) this.build(BUILDING_REFINERY, home, 5, 18);
      else if (this.count(BUILDING_DEPOT) === 0) this.build(BUILDING_DEPOT, home, 5, 18);
      else if (st.units >= st.popCap - 2 && this.count(BUILDING_HABITAT) < HABITATS) this.build(BUILDING_HABITAT, home, 5, 18);
    }
    /* Nothing that walks can shoot a disc down and the hero cannot either: the answer is anti-air, and it is learned before the well is lit. */
    if (step >= GUIDE_RADAR) {
      if (sim.canResearch(0, TECH_AA)) sim.research(0, TECH_AA);
      else if (sim.canResearch(0, TECH_MARKSMAN)) sim.research(0, TECH_MARKSMAN);
      /* The master's guard is armour: the base learns to field heavies, which stand in it longer. */
      else if (sim.canResearch(0, TECH_HEAVY)) sim.research(0, TECH_HEAVY);
    }
    /* The light calls the tide and wakes the master: the well is held with towers, as the line says. */
    if (step >= GUIDE_WELL && this.count(BUILDING_REFINERY) >= REFINERIES) {
      /* The towers round the well are paid for out of the income the base has grown, not out of its seed corn. */
      const well = cellOf(WELL_X, WELL_Z);
      if (this.countNear(BUILDING_TURRET, WELL_X, WELL_Z, 260) < WELL_TURRETS) this.build(BUILDING_TURRET, well, 5, 14);
      else if (this.countNear(BUILDING_AA, WELL_X, WELL_Z, 260) < WELL_AA) this.build(BUILDING_AA, well, 5, 14);
    }
  }

  // ------------------------------------------------------------------ the hero

  private hero(): void {
    const sim = this.sim;
    const i = sim.heroId;
    if (i < 0 || sim.uAlive[i] !== 1) {
      /* Whatever it was told before it fell, the body that gets up has heard none of it. */
      this.target = -1;
      this.destX = NaN;
      this.destZ = NaN;
      return;
    }
    const step = sim.guideStep;
    if (step === GUIDE_WAKE) {
      this.walk(i, sim.uX[i] + 20, sim.uZ[i], false);
      return;
    }
    /* A frost burst gathering under the hero: step out of the ring first, as a player who sees it would. */
    const b = sim.beasts;
    if (b.novaWarn > 0) {
      const dx = sim.uX[i] - b.novaX;
      const dz = sim.uZ[i] - b.novaZ;
      const d = Math.hypot(dx, dz);
      if (d < b.novaR + 6) {
        const boss = this.boss();
        /* Marked right under it: away from the master. */
        let ux = d > 1 ? dx / d : boss >= 0 ? sim.uX[i] - sim.uX[boss] : 1;
        let uz = d > 1 ? dz / d : boss >= 0 ? sim.uZ[i] - sim.uZ[boss] : 0;
        const n = Math.hypot(ux, uz) || 1;
        ux /= n;
        uz /= n;
        this.walk(i, b.novaX + ux * (b.novaR + CLEAR), b.novaZ + uz * (b.novaR + CLEAR), false);
        return;
      }
    }
    /* A beast has marked the ground under the hero: step out of it, as a player who reads the omen would. */
    const out = this.marked(i, CLEAR);
    if (out !== null) {
      this.walk(i, out.x, out.z, false);
      return;
    }
    /* Whatever the line asks for, a beast that is biting the hero is dealt with first, as a player would. */
    const biter = this.biting(i);
    if (biter >= 0) {
      this.attack(i, biter);
      return;
    }
    if (step === GUIDE_SMELT) {
      this.gather(i, true);
      return;
    }
    if (step === GUIDE_HUNT) {
      const prey = this.nearestBeast(sim.uX[i], sim.uZ[i], 900);
      if (prey >= 0) this.attack(i, prey);
      return;
    }
    if (step === GUIDE_CORE) {
      this.wake(i);
      return;
    }
    /* Growing: pay for the breakthrough as soon as it can, and gather what it still needs. */
    if (sim.hero.realm < 2) {
      if (canBreak(sim.hero)) {
        sim.breakthrough();
        return;
      }
      this.gather(i, false);
      return;
    }
    if (step === GUIDE_BLOCKADE) {
      this.persuade(i);
      return;
    }
    if (step === GUIDE_WELL) {
      /* The well calls the tide and wakes its master: the army and the towers are brought up first, as the line says. */
      if (this.wellSince < 0) this.wellSince = sim.step;
      const ready = this.solo || (this.troopsNear(WELL_X, WELL_Z, 220) >= WELL_ARMY && this.wellHeld());
      if (!ready && sim.step - this.wellSince < WELL_PATIENCE) {
        this.follow(i);
        return;
      }
      this.light(i);
      return;
    }
    if (step === GUIDE_BOSS) {
      const boss = this.boss();
      if (boss < 0) return;
      /* Badly hurt: back off toward the base until the body has healed, as a player who wants to live would. */
      const life = sim.uHp[i] / sim.heroMaxHp(i);
      if (life < LOW) this.resting = true;
      if (life > HEALED) this.resting = false;
      if (this.resting) {
        const hq = sim.teams[0].hq;
        this.walk(i, sim.buildingX(hq) + BESIDE, sim.buildingZ(hq), false);
        return;
      }
      /* The hero goes in with the army, not ahead of it; if the army does not come, it goes in alone. */
      if (this.bossSince < 0) this.bossSince = sim.step;
      if (this.troopsNear(sim.uX[boss], sim.uZ[boss], 120) < BOSS_ESCORT && sim.step - this.bossSince < BOSS_PATIENCE) {
        this.follow(i);
        return;
      }
      /* Out of sight it cannot be named as a target: walk on it, fighting what is in the way. */
      if (Math.hypot(sim.uX[boss] - sim.uX[i], sim.uZ[boss] - sim.uZ[i]) > 150) {
        this.walk(i, sim.uX[boss], sim.uZ[boss], true);
        return;
      }
      this.attack(i, boss);
      return;
    }
    /* Nothing left for the hero but to stand with the army. */
    this.follow(i);
  }

  /** Walk to a point, unless that is where it was already sent. */
  private walk(i: number, x: number, z: number, attack: boolean): void {
    const sim = this.sim;
    if (Math.hypot(x - this.destX, z - this.destZ) < 5 && sim.uOrder[i] !== ORDER_IDLE) return;
    if (Math.hypot(x - this.destX, z - this.destZ) < 5 && Math.hypot(sim.uX[i] - x, sim.uZ[i] - z) < 5) return;
    sim.issue({ t: 'move', team: 0, ids: [i], x, z, attack });
    this.destX = x;
    this.destZ = z;
    this.target = -1;
  }

  private attack(i: number, target: number): void {
    /* An order that ran out (the way was blocked, something else got in front) is given again. */
    if (this.target === target && this.sim.uOrder[i] !== ORDER_IDLE) return;
    this.sim.issue({ t: 'attack', team: 0, ids: [i], target });
    this.target = target;
    this.destX = NaN;
    this.destZ = NaN;
  }

  /** Stand beside the base core until it is awake. */
  private wake(i: number): void {
    const sim = this.sim;
    const hq = sim.teams[0].hq;
    const x = sim.buildingX(hq) + BESIDE;
    const z = sim.buildingZ(hq);
    if (Math.hypot(sim.uX[i] - x, sim.uZ[i] - z) > 8) {
      this.walk(i, x, z, false);
      return;
    }
    if (sim.repair <= 0) sim.startRepair();
  }

  /** Walk to the core of 静井 and talk its keepers round. */
  private persuade(i: number): void {
    const sim = this.sim;
    const hq = sim.teams[3].hq;
    if (hq < 0 || sim.bAlive[hq] !== 1) return;
    const x = sim.buildingX(hq) + BESIDE;
    const z = sim.buildingZ(hq);
    if (Math.hypot(sim.uX[i] - x, sim.uZ[i] - z) > 8) {
      this.walk(i, x, z, false);
      return;
    }
    sim.persuade();
  }

  /** Walk into the ring of the main well and light it. */
  private light(i: number): void {
    const sim = this.sim;
    if (Math.hypot(sim.uX[i] - WELL_X, sim.uZ[i] - WELL_Z) > LIGHT_RANGE - 10) {
      this.walk(i, WELL_X, WELL_Z, true);
      return;
    }
    sim.lightWell(WELL_X, WELL_Z);
  }

  /**
   * Collect what the breakthrough needs: first-tier husks kept whole as its material, everything else
   * smelted for points. With nothing lying about, stay with the army.
   */
  private gather(i: number, onlySmelt: boolean): void {
    const sim = this.sim;
    const tier = BREAK_TIER[sim.hero.realm + 1];
    const short = BREAK_COUNT[sim.hero.realm + 1] - sim.hero.husks[tier - 1];
    let best = -1;
    let bestD = Infinity;
    let materialInReach = false;
    for (let k = 0; k < sim.husks.high; k++) {
      if (sim.husks.alive[k] === 0) continue;
      const d = Math.hypot(sim.husks.x[k] - sim.uX[i], sim.husks.z[k] - sim.uZ[i]);
      if (d <= smeltRadius(sim.husks.tier[k]) && sim.husks.tier[k] === tier) materialInReach = true;
      if (d < bestD) {
        bestD = d;
        best = k;
      }
    }
    if (best < 0) {
      this.follow(i);
      return;
    }
    /* Whether anything is in reach is the simulation's own question: a husk may lie where the machine cannot stand. */
    if (sim.huskTierNear(i) === 0) {
      this.walk(i, sim.husks.x[best], sim.husks.z[best], true);
      return;
    }
    if (!onlySmelt && short > 0 && materialInReach) {
      sim.storeHusks();
      return;
    }
    if (sim.hero.smeltTier === 0) sim.startSmelt();
  }

  /**
   * Is this unit standing in anything a beast has marked on the ground (sim.beasts.omens), and can it
   * still get out before the mark lands? Then where to step to. A mark it cannot outrun is left alone:
   * running from it only loses the fight it is already in, as a player who reads the omen would judge.
   * A burrower's mound and a stareater's feeding are not stepped out of either: they land beside what
   * they hunt, or on the husk itself.
   */
  private marked(i: number, pad: number): { x: number; z: number } | null {
    const sim = this.sim;
    const x = sim.uX[i];
    const z = sim.uZ[i];
    const speed = UNIT_DEFS[sim.uKind[i]].speed;
    const omens = sim.beasts.omens;
    for (let n = 0; n < omens.length; n += 8) {
      const skill = omens[n];
      const ox = omens[n + 1];
      const oz = omens[n + 2];
      const radius = omens[n + 3];
      if (skill === SKILL_BURROW || skill === SKILL_DRAIN || radius <= 0) continue;
      const left = sim.beasts.skillWind[omens[n + 7]];
      let out: number;
      let ux: number;
      let uz: number;
      if (skill === SKILL_CHARGE) {
        /* A line along the ground: step out of it sideways, on the side it is already on. */
        const dx = omens[n + 4];
        const dz = omens[n + 5];
        const px = x - ox;
        const pz = z - oz;
        const along = Math.min(radius, Math.max(0, px * dx + pz * dz));
        const d = Math.hypot(x - (ox + dx * along), z - (oz + dz * along));
        out = CHARGE_WIDTH + pad;
        if (d > out) continue;
        const side = px * -dz + pz * dx >= 0 ? 1 : -1;
        ux = -dz * side;
        uz = dx * side;
        const step = out - d;
        if (left * speed < step) continue;
        return { x: x + ux * (step + 3), z: z + uz * (step + 3) };
      }
      const d = Math.hypot(x - ox, z - oz);
      out = radius + pad;
      if (d > out) continue;
      ux = d > 1 ? (x - ox) / d : 1;
      uz = d > 1 ? (z - oz) / d : 0;
      const step = out - d;
      if (left * speed < step) continue;
      return { x: x + ux * (step + 3), z: z + uz * (step + 3) };
    }
    return null;
  }

  /** Go where the army is going. */
  private follow(i: number): void {
    const at = this.armyGoal();
    if (at === null) return;
    this.walk(i, at.x, at.z, true);
  }

  // ------------------------------------------------------------------ the army

  private army(): void {
    const sim = this.sim;
    const ids: number[] = [];
    for (let i = 0; i < sim.uHigh; i++) {
      if (sim.uAlive[i] === 1 && sim.uTeam[i] === 0 && i !== sim.heroId) ids.push(i);
    }
    if (ids.length === 0) return;
    /* Guns outrange the guard of the nest on the far shore: they are ordered onto the nest itself and stand off. */
    const nest = sim.guideStep === GUIDE_FAR_NEST ? sim.farNest() : -1;
    const shelling = nest >= 0 && sim.isSeenBy(0, sim.buildingX(nest), sim.buildingZ(nest));
    if (shelling) {
      const guns = ids.filter((i) => sim.uKind[i] === UNIT_ARTILLERY && sim.uTarget[i] !== BUILDING_ID_BASE + nest);
      if (guns.length > 0) sim.issue({ t: 'attack', team: 0, ids: guns, target: BUILDING_ID_BASE + nest });
    }
    /*
     * A frost burst gathers under the army and would take every soldier in its ring at once: what stands
     * in it walks out, and nothing is sent back into it until it has burst, as the hero does.
     */
    const b = sim.beasts;
    const warned = b.novaWarn > 0;
    const held = new Set<number>();
    if (warned) {
      for (const i of ids) {
        const dx = sim.uX[i] - b.novaX;
        const dz = sim.uZ[i] - b.novaZ;
        const d = Math.hypot(dx, dz);
        if (d >= b.novaR + NOVA_STEP + STAND_OFF) continue;
        held.add(i);
        if (d >= b.novaR + 2) continue;
        const ux = d > 1 ? dx / d : 1;
        const uz = d > 1 ? dz / d : 0;
        const tx = b.novaX + ux * (b.novaR + NOVA_STEP);
        const tz = b.novaZ + uz * (b.novaR + NOVA_STEP);
        /* Already on its way out: a second order would only cost another search of the map. */
        if (sim.uOrder[i] !== ORDER_IDLE && Math.hypot(sim.uDestX[i] - tx, sim.uDestZ[i] - tz) < 12) continue;
        sim.issue({ t: 'move', team: 0, ids: [i], x: tx, z: tz, attack: false });
      }
    }
    /* What a beast has marked on the ground is stepped out of as well, and nothing is sent back into it. */
    for (const i of ids) {
      if (held.has(i)) continue;
      const out = this.marked(i, STAND_OFF);
      if (out === null) continue;
      held.add(i);
      if (sim.uOrder[i] !== ORDER_IDLE && Math.hypot(sim.uDestX[i] - out.x, sim.uDestZ[i] - out.z) < 12) continue;
      sim.issue({ t: 'move', team: 0, ids: [i], x: out.x, z: out.z, attack: false });
    }
    const at = this.armyGoal();
    if (at === null) return;
    if (at.wait > ids.length) return;
    /*
     * Once the tide is running the base keeps a garrison: the wild that comes for the well comes for the
     * base as well, and nobody is left to hold it if the whole army walks off with the master.
     */
    const keep = sim.beasts.lit ? Math.max(0, ids.length - MARCH_CAP) : 0;
    const home = new Set<number>();
    if (keep > 0) {
      const hq = sim.teams[0].hq;
      const hx = sim.buildingX(hq);
      const hz = sim.buildingZ(hq) + 60;
      const stay = ids
        .slice()
        .sort((a, c) => Math.hypot(sim.uX[a] - hx, sim.uZ[a] - hz) - Math.hypot(sim.uX[c] - hx, sim.uZ[c] - hz))
        .slice(0, keep);
      const back = stay.filter((i) => !this.heading(i, hx, hz) && Math.hypot(sim.uX[i] - hx, sim.uZ[i] - hz) > 60);
      for (const i of stay) home.add(i);
      if (back.length > 0) sim.issue({ t: 'move', team: 0, ids: back, x: hx, z: hz, attack: true });
    }
    /*
     * Units that already have somewhere to go are left alone, and so are those standing on the spot:
     * a fresh order costs a search of the map.
     */
    const march = (shelling ? ids.filter((i) => sim.uKind[i] !== UNIT_ARTILLERY) : ids).filter((i) => !home.has(i));
    const send = march.filter((i) => !held.has(i) && !this.heading(i, at.x, at.z));
    if (send.length === 0) return;
    sim.issue({ t: 'move', team: 0, ids: send, x: at.x, z: at.z, attack: true });
  }

  /** True when the unit is already on its way to that place. */
  private heading(i: number, x: number, z: number): boolean {
    const sim = this.sim;
    if (sim.uOrder[i] === ORDER_IDLE) return false;
    return Math.hypot(sim.uDestX[i] - x, sim.uDestZ[i] - z) <= 60;
  }

  /** Where the army should be standing now, and how many troops it waits for before it sets out. */
  private armyGoal(): { x: number; z: number; wait: number } | null {
    const sim = this.sim;
    if (sim.obj[OBJ_NEST] === 0) {
      const k = this.nestToTake();
      if (k < 0) return null;
      const tier = sim.beasts.nestTier[k] || 1;
      return { x: sim.buildingX(k), z: sim.buildingZ(k), wait: NEED[tier] ?? 12 };
    }
    if (sim.guideStep === GUIDE_BLOCKADE) {
      const hq = sim.teams[3].hq;
      if (hq < 0 || sim.bAlive[hq] !== 1) return null;
      return { x: sim.buildingX(hq) + BESIDE + 20, z: sim.buildingZ(hq), wait: 0 };
    }
    if (sim.guideStep === GUIDE_FAR_NEST) {
      const k = sim.farNest();
      if (k < 0) return null;
      return { x: sim.buildingX(k), z: sim.buildingZ(k), wait: 0 };
    }
    if (sim.guideStep === GUIDE_WELL) return { x: WELL_X, z: WELL_Z + 40, wait: 0 };
    const boss = this.boss();
    if (boss >= 0 && sim.beasts.lit) return { x: sim.uX[boss], z: sim.uZ[boss], wait: 0 };
    /* Nothing to take: stay with the base. */
    const hq = sim.teams[0].hq;
    return { x: sim.buildingX(hq), z: sim.buildingZ(hq) + 60, wait: 0 };
  }

  /** The nest nearest the base that is still standing. */
  private nestToTake(): number {
    const sim = this.sim;
    if (this.nest >= 0 && sim.bAlive[this.nest] === 1 && sim.bKind[this.nest] === BUILDING_NEST) return this.nest;
    const hq = sim.teams[0].hq;
    const hx = sim.buildingX(hq);
    const hz = sim.buildingZ(hq);
    let best = -1;
    let bestD = Infinity;
    for (let k = 0; k < sim.bHigh; k++) {
      if (sim.bAlive[k] !== 1 || sim.bKind[k] !== BUILDING_NEST) continue;
      const d = Math.hypot(sim.buildingX(k) - hx, sim.buildingZ(k) - hz);
      if (d < bestD) {
        bestD = d;
        best = k;
      }
    }
    this.nest = best;
    return best;
  }

  // ------------------------------------------------------------------ what is out there

  private boss(): number {
    const sim = this.sim;
    if (sim.beasts.boss >= 0 && sim.uAlive[sim.beasts.boss] === 1) return sim.beasts.boss;
    for (let i = 0; i < sim.uHigh; i++) if (sim.uAlive[i] === 1 && sim.uKind[i] === UNIT_FROSTSPINE) return i;
    return -1;
  }

  /** How many of the player's troops stand within a radius of a point. */
  private troopsNear(x: number, z: number, radius: number): number {
    const sim = this.sim;
    let n = 0;
    for (let j = 0; j < sim.uHigh; j++) {
      if (sim.uAlive[j] !== 1 || sim.uTeam[j] !== 0 || j === sim.heroId) continue;
      if (Math.hypot(sim.uX[j] - x, sim.uZ[j] - z) <= radius) n++;
    }
    return n;
  }

  /** The nearest beast close by that is going for the hero, or -1; the boss is the line's own business, and the sky is not the hero's. */
  private biting(i: number): number {
    const sim = this.sim;
    let best = -1;
    let bestD = BITE * BITE;
    for (let j = 0; j < sim.uHigh; j++) {
      if (sim.uAlive[j] !== 1 || sim.uTeam[j] !== TEAM_BEAST || sim.uTarget[j] !== i || sim.uKind[j] === UNIT_FROSTSPINE) continue;
      if (sim.beasts.under[j] === 1) continue;
      if (UNIT_DEFS[sim.uKind[j]].layer !== LAYER_GROUND) continue;
      const dx = sim.uX[j] - sim.uX[i];
      const dz = sim.uZ[j] - sim.uZ[i];
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD) {
        bestD = d2;
        best = j;
      }
    }
    return best;
  }

  /** The nearest beast this side can see within a radius, or -1. */
  private nearestBeast(x: number, z: number, radius: number): number {
    const sim = this.sim;
    let best = -1;
    let bestD = radius * radius;
    for (let i = 0; i < sim.uHigh; i++) {
      if (sim.uAlive[i] !== 1 || sim.uTeam[i] !== TEAM_BEAST || sim.uKind[i] === UNIT_FROSTSPINE) continue;
      if (sim.beasts.under[i] === 1) continue;
      if (UNIT_DEFS[sim.uKind[i]].layer !== LAYER_GROUND) continue;
      const dx = sim.uX[i] - x;
      const dz = sim.uZ[i] - z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD) {
        bestD = d2;
        best = i;
      }
    }
    return best;
  }
}
