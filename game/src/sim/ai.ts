import {
  BUILDING_AA,
  BUILDING_AIRFIELD,
  BUILDING_BARRACKS,
  BUILDING_BATTERY,
  BUILDING_COMPUTE,
  BUILDING_DEPOT,
  BUILDING_FACTORY,
  BUILDING_HABITAT,
  BUILDING_LAB,
  BUILDING_MINE,
  BUILDING_MISSILE,
  BUILDING_ORBITAL,
  BUILDING_POWER,
  BUILDING_RADAR,
  BUILDING_RARE,
  BUILDING_REFINERY,
  BUILDING_SHIPYARD,
  BUILDING_STORAGE,
  BUILDING_TURRET,
  ARMOR_HEAVY,
  ARMOR_LIGHT,
  CELL,
  GRID,
  MAP_SIZE,
  LAYER_AIR,
  LAYER_ORBIT,
  ORDER_ATTACK_MOVE,
  ORDER_IDLE,
  TEAM_HUMAN,
  UNIT_AATRACK,
  UNIT_ARTILLERY,
  UNIT_CRUISER,
  UNIT_DESTROYER,
  UNIT_DRONE,
  UNIT_FIGHTER,
  UNIT_ENGINEER,
  UNIT_FRIGATE,
  UNIT_HEAVY,
  UNIT_HOVER,
  UNIT_LANDER,
  UNIT_LAUNCHER,
  UNIT_LIGHTMECH,
  UNIT_MECH,
  UNIT_SCOUT,
  UNIT_SNIPER,
  UNIT_SOLDIER,
  UNIT_TANK,
  TECH_AA,
  TECH_ALLOY,
  UNIT_BEAST_FIRST,
  TECH_ARTILLERY,
  TECH_FUSION,
  TECH_GEOLOGY,
  TECH_GRID,
  TECH_HEAVY,
  TECH_LIGHTMECH,
  TECH_LOGISTICS,
  TECH_MARKSMAN,
  TECH_RAILGUN,
  TECH_SOLAR,
} from './defs';
import { UNIT_DEFS } from './defs';
import { BEAST_ROOT } from './beasts';
import { FOG_CELL, FOG_N } from './fog';
import type { Sim } from './sim';

const UNIT_LAYER = UNIT_DEFS.map((d) => d.layer);

/** The order the opponent takes its technologies in: survival first, then the tools of war. */
const RESEARCH_ORDER = [
  TECH_GRID,
  TECH_SOLAR,
  TECH_HEAVY,
  TECH_MARKSMAN,
  TECH_LOGISTICS,
  TECH_GEOLOGY,
  TECH_FUSION,
  TECH_AA,
  TECH_RAILGUN,
  TECH_ARTILLERY,
  TECH_LIGHTMECH,
  TECH_ALLOY,
];

/**
 * A greybox opponent: it builds in a fixed order, trains what it can afford, defends its base and sends
 * the army at the other side once it is big enough. It only issues commands, exactly as a player would.
 * A garrison is the same mind with its hands tied: it keeps the wild off its own ground and never
 * builds, trains or marches. A mind that fields nobody builds and researches all the same and trains
 * nothing: it is what the first act looks like to a player who brings only the hero.
 */
export class Ai {
  private nextThink = 0;
  private wave = 0;
  private readonly ground: number[] = [];
  private readonly air: number[] = [];
  private readonly orbit: number[] = [];
  /** Spots the army has been sent to and could not see from where it stood: not worth a second trip. */
  private readonly givenUp: number[] = [];
  private lastSpot = -1;
  private stuck = 0;
  /**
   * What the side it is at war with fights in: the shares of its strength in light and heavy armour and
   * in the air, looked at every think. Training and building lean against it.
   */
  private readonly mix = { light: 0, heavy: 0, air: 0 };

  constructor(
    readonly team: number,
    private readonly garrison = false,
    private readonly fieldsNobody = false,
  ) {}

  /** Everything it remembers between thinks, as a flat list of numbers for a save. */
  pack(): number[] {
    return [this.nextThink, this.wave, this.lastSpot, this.stuck, this.givenUp.length, ...this.givenUp];
  }

  /** Take a saved memory back; an empty list makes a mind that has just been made. */
  unpack(a: readonly number[]): void {
    this.nextThink = a.length >= 1 ? a[0] : 0;
    this.wave = a.length >= 2 ? a[1] : 0;
    this.lastSpot = a.length >= 3 ? a[2] : -1;
    this.stuck = a.length >= 4 ? a[3] : 0;
    this.givenUp.length = 0;
    for (let i = 5; i < a.length; i++) this.givenUp.push(a[i]);
    this.ground.length = 0;
    this.air.length = 0;
    this.orbit.length = 0;
  }

  update(sim: Sim): void {
    if (sim.step < this.nextThink) return;
    this.nextThink = sim.step + 40;
    /*
     * Its turns are counted off the clock rather than remembered, and so is what it decides by: a mind
     * that is given back its memory after a load (pack, unpack) decides the same as the one that was saved.
     */
    const beat = (sim.step / 40) | 0;
    const team = this.team;
    const st = sim.teams[team];
    const hq = st.hq;
    if (hq < 0 || !sim.bAlive[hq]) return;
    const hqCell = sim.bCz[hq] * GRID + sim.bCx[hq];
    const hqX = (sim.bCx[hq] + 2) * CELL;
    const hqZ = (sim.bCz[hq] + 2) * CELL;
    if (this.garrison) {
      this.defend(sim, hqX, hqZ);
      return;
    }

    let power = 0;
    let refinery = 0;
    let turrets = 0;
    let mines = 0;
    let missileTurrets = 0;
    let radars = 0;
    let habitats = 0;
    let barracks = -1;
    let factory = -1;
    let depot = -1;
    let shipyard = -1;
    let orbital = -1;
    let lab = -1;
    let airfield = -1;
    let compute = 0;
    let batteries = 0;
    let storages = 0;
    let rareExtractors = 0;
    let aa = 0;
    for (let k = 0; k < sim.bHigh; k++) {
      if (!sim.bAlive[k] || sim.bTeam[k] !== team || sim.bProgress[k] < 1) continue;
      switch (sim.bKind[k]) {
        case BUILDING_POWER: power++; break;
        case BUILDING_REFINERY: refinery++; break;
        case BUILDING_TURRET: turrets++; break;
        case BUILDING_MINE: mines++; break;
        case BUILDING_MISSILE: missileTurrets++; break;
        case BUILDING_RADAR: radars++; break;
        case BUILDING_HABITAT: habitats++; break;
        case BUILDING_BARRACKS: barracks = k; break;
        case BUILDING_FACTORY: factory = k; break;
        case BUILDING_DEPOT: depot = k; break;
        case BUILDING_SHIPYARD: shipyard = k; break;
        case BUILDING_ORBITAL: orbital = k; break;
        case BUILDING_LAB: lab = k; break;
        case BUILDING_AIRFIELD: airfield = k; break;
        case BUILDING_COMPUTE: compute++; break;
        case BUILDING_BATTERY: batteries++; break;
        case BUILDING_STORAGE: storages++; break;
        case BUILDING_RARE: rareExtractors++; break;
        case BUILDING_AA: aa++; break;
      }
    }

    if (st.power < 0 && power < 6) this.build(sim, BUILDING_POWER, hqCell);
    else if (barracks < 0) this.build(sim, BUILDING_BARRACKS, hqCell);
    else if (refinery < 1) this.build(sim, BUILDING_REFINERY, hqCell);
    else if (lab < 0 && st.minerals > 350) this.build(sim, BUILDING_LAB, hqCell);
    else if (st.power < 40 && power < 5) this.build(sim, BUILDING_POWER, hqCell);
    else if (factory < 0) this.build(sim, BUILDING_FACTORY, hqCell);
    else if (st.units >= st.popCap - 2 && habitats < 5) this.build(sim, BUILDING_HABITAT, hqCell);
    else if (depot < 0) this.build(sim, BUILDING_DEPOT, hqCell);
    else if (habitats < 1) this.build(sim, BUILDING_HABITAT, hqCell);
    else if (mines < 1 && st.minerals > 300) this.build(sim, BUILDING_MINE, hqCell);
    else if (shipyard < 0 && st.minerals > 700) this.build(sim, BUILDING_SHIPYARD, hqCell);
    else if (radars < 1 && st.minerals > 350) this.build(sim, BUILDING_RADAR, hqCell);
    else if (refinery < 2 && st.minerals > 500) this.build(sim, BUILDING_REFINERY, hqCell);
    else if (turrets < 3 && st.minerals > 600) this.build(sim, BUILDING_TURRET, hqCell);
    else if (missileTurrets < 2 && st.minerals > 700) this.build(sim, BUILDING_MISSILE, hqCell);
    else if (orbital < 0 && st.minerals > 1500 && st.power >= 0) this.build(sim, BUILDING_ORBITAL, hqCell);
    else if (mines < 2 && st.minerals > 800) this.build(sim, BUILDING_MINE, hqCell);
    else if (habitats < 3 && st.minerals > 600) this.build(sim, BUILDING_HABITAT, hqCell);
    else if (batteries < 1 && st.power < 0) this.build(sim, BUILDING_BATTERY, hqCell);
    else if (storages < 1 && st.minerals > st.mineralCap - 500) this.build(sim, BUILDING_STORAGE, hqCell);
    else if (rareExtractors < 1 && st.minerals > 500) this.build(sim, BUILDING_RARE, hqCell);
    else if (aa < 2 && st.minerals > 500) this.build(sim, BUILDING_AA, hqCell);
    else if (compute < 1 && st.minerals > 900 && sim.knowsTech(team, TECH_ALLOY)) this.build(sim, BUILDING_COMPUTE, hqCell);
    else if (airfield < 0 && st.minerals > 900) this.build(sim, BUILDING_AIRFIELD, hqCell);
    /* Against a side with much in the air, more anti-air than the plan above would put up. */
    if (this.mix.air > 0.2 && aa < 4 && st.minerals > 400 && ((sim.step / 40) | 0) % 4 === 0) this.build(sim, BUILDING_AA, hqCell);

    /* One technology at a time, in a fixed order, as soon as the laboratory is up. */
    const foeNow = this.foe(sim);
    this.readFoe(sim, foeNow);
    const mix = this.mix;
    const even = beat % 2 === 0;
    if (lab >= 0 && st.researching < 0) {
      /* Anti-air comes first against a side that flies. */
      if (mix.air > 0.2 && sim.canResearch(team, TECH_AA)) sim.research(team, TECH_AA);
      for (const id of RESEARCH_ORDER) {
        if (st.researching >= 0) break;
        if (!sim.canResearch(team, id)) continue;
        sim.research(team, id);
        break;
      }
    }

    /* What it trains widens as it learns: the new kinds take a turn every few thinks. */
    /*
     * Against an army mostly in heavy armour: rifles and tank guns, which go through it; against one
     * mostly in light armour: missiles and the heavy machine's shells, which tear it up.
     */
    if (!this.fieldsNobody && barracks >= 0 && sim.bQueue[barracks] < 2) {
      const kind = mix.heavy > 0.5 && sim.unitUnlocked(team, UNIT_SNIPER) && even
        ? UNIT_SNIPER
        : sim.unitUnlocked(team, UNIT_HEAVY) && beat % 3 === 0
        ? UNIT_HEAVY
        : sim.unitUnlocked(team, UNIT_SNIPER) && beat % 5 === 0
          ? UNIT_SNIPER
          : st.minerals > 300 ? UNIT_SCOUT : UNIT_SOLDIER;
      sim.issue({ t: 'train', team, building: barracks, kind });
    }
    if (!this.fieldsNobody && factory >= 0 && sim.bQueue[factory] < 2) {
      const kind = mix.light > 0.5
        ? UNIT_MECH
        : mix.heavy > 0.5
          ? sim.unitUnlocked(team, UNIT_LIGHTMECH) && even ? UNIT_LIGHTMECH : UNIT_TANK
          : sim.unitUnlocked(team, UNIT_LIGHTMECH) && beat % 3 === 0 ? UNIT_LIGHTMECH : st.minerals > 700 ? UNIT_MECH : UNIT_TANK;
      sim.issue({ t: 'train', team, building: factory, kind });
    }
    if (!this.fieldsNobody && depot >= 0 && sim.bQueue[depot] < 2) {
      const kind = mix.air > 0.2 && sim.unitUnlocked(team, UNIT_AATRACK) && even
        ? UNIT_AATRACK
        : mix.light > 0.5 && even
          ? UNIT_LAUNCHER
          : sim.unitUnlocked(team, UNIT_ARTILLERY) && beat % 4 === 0
        ? UNIT_ARTILLERY
        : sim.unitUnlocked(team, UNIT_AATRACK) && beat % 5 === 0
          ? UNIT_AATRACK
          : st.minerals > 600 ? UNIT_LAUNCHER : UNIT_ENGINEER;
      sim.issue({ t: 'train', team, building: depot, kind });
    }
    if (!this.fieldsNobody && airfield >= 0 && sim.bQueue[airfield] < 2 && st.minerals > 400) {
      sim.issue({ t: 'train', team, building: airfield, kind: st.minerals > 900 && st.rare >= UNIT_DEFS[UNIT_FIGHTER].rare ? UNIT_FIGHTER : UNIT_DRONE });
    }
    if (!this.fieldsNobody && shipyard >= 0 && sim.bQueue[shipyard] < 1 && st.minerals > 800) {
      const landers = this.count(sim, UNIT_LANDER);
      sim.issue({ t: 'train', team, building: shipyard, kind: landers * 2 < this.count(sim, UNIT_HOVER) ? UNIT_LANDER : UNIT_HOVER });
    }
    if (!this.fieldsNobody && orbital >= 0 && sim.bQueue[orbital] < 1 && st.minerals > 1200) {
      const kind = st.minerals > 2800 ? UNIT_CRUISER : st.minerals > 1700 ? UNIT_DESTROYER : UNIT_FRIGATE;
      sim.issue({ t: 'train', team, building: orbital, kind });
    }

    this.ground.length = 0;
    this.air.length = 0;
    this.orbit.length = 0;
    for (let i = 0; i < sim.uHigh; i++) {
      if (!sim.uAlive[i] || sim.uTeam[i] !== team || i === sim.heroId) continue;
      const layer = UNIT_LAYER[sim.uKind[i]];
      if (layer === LAYER_ORBIT) this.orbit.push(i);
      else if (layer === LAYER_AIR) this.air.push(i);
      else this.ground.push(i);
    }
    const army = this.ground.length + this.air.length + this.orbit.length;
    if (army === 0) return;

    const surface = [...this.ground, ...this.air];
    const idle = surface.filter((i) => sim.uOrder[i] === ORDER_IDLE);

    /* Something is at the gates: what is on the ground and in the air goes for it. */
    const threat = this.nearestEnemy(sim, hqX, hqZ, 420, false);
    if (threat >= 0) {
      const ids = [...this.ground, ...this.air];
      const tx = sim.uX[threat];
      const tz = sim.uZ[threat];
      /*
       * A fresh order costs a search of the whole map, so it is given only when the quarry has moved
       * on or somebody has nothing to do: a beast that keeps walking does not pull the army about.
       */
      let sent = false;
      for (const i of ids) {
        if (sim.uOrder[i] === ORDER_ATTACK_MOVE && Math.hypot(sim.uDestX[i] - tx, sim.uDestZ[i] - tz) <= 40) {
          sent = true;
          break;
        }
      }
      if (ids.length > 0 && (!sent || idle.length > 0)) sim.issue({ t: 'move', team, ids, x: tx, z: tz, attack: true });
    }

    const foe = foeNow;
    if (foe < 0) {
      /*
       * At peace the stronghold keeps the wild off its own ground and leaves the other strongholds alone:
       * whatever is hostile and in sight near home is hunted, and nothing else is.
       */
      const prey = threat < 0 ? this.nearestEnemy(sim, hqX, hqZ, 900, false) : -1;
      if (prey >= 0 && idle.length > 0) sim.issue({ t: 'move', team, ids: idle, x: sim.uX[prey], z: sim.uZ[prey], attack: true });
      return;
    }
    const enemyHq = sim.teams[foe].hq;
    if (enemyHq < 0 || !sim.bAlive[enemyHq]) return;
    /*
     * The fog binds the opponent as it binds the player: it knows where the enemy base is only once
     * something of its own has seen it. Until then the army goes looking, out toward the dark.
     */
    let ex = 0;
    let ez = 0;
    if (sim.isSeenBy(team, sim.buildingX(enemyHq), sim.buildingZ(enemyHq))) {
      ex = sim.buildingX(enemyHq);
      ez = sim.buildingZ(enemyHq);
      this.lastSpot = -1;
    } else {
      const spot = this.frontier(sim, hqX, hqZ);
      if (spot < 0) return;
      ex = ((spot % FOG_N) + 0.5) * FOG_CELL;
      ez = (((spot / FOG_N) | 0) + 0.5) * FOG_CELL;
      /* Sent to the same spot three times with the whole army standing idle, and still dark: give it up. */
      this.stuck = spot === this.lastSpot && idle.length === surface.length ? this.stuck + 1 : 0;
      this.lastSpot = spot;
      if (this.stuck >= 3) {
        this.givenUp.push(spot);
        if (this.givenUp.length > 24) this.givenUp.shift();
        this.stuck = 0;
        this.lastSpot = -1;
      }
    }

    /* Warships in orbit fight each other first, and bombard the enemy base when the sky is clear. */
    if (this.orbit.length > 0) {
      const rival = this.nearestEnemy(sim, hqX, hqZ, 1e9, true);
      const tx = rival >= 0 ? sim.uX[rival] : ex;
      const tz = rival >= 0 ? sim.uZ[rival] : ez;
      const idle = this.orbit.filter((i) => sim.uOrder[i] === ORDER_IDLE);
      if (idle.length > 0) sim.issue({ t: 'move', team, ids: idle, x: tx, z: tz, attack: true });
    }

    const need = 5 + this.wave * 2;
    /* While something is at the gates the army stays on it; marching orders wait. */
    if (threat < 0 && surface.length >= need) {
      /* Keep the pressure on: units that went idle (their target died) are sent again. */
      if (this.wave === 0 || beat % 8 === 0) {
        const send = this.wave === 0 ? surface : idle;
        if (send.length > 0) this.march(sim, send, ex, ez);
        if (this.wave === 0) {
          this.wave = 1;
          this.nextThink = sim.step + 300;
        }
      }
    }
  }

  /**
   * Send a body of troops at a place. A big enough body is split: every third one swings out to one
   * side first, to a point well off the straight line, and comes in from there, so the attack lands from
   * two directions; once there it stands idle and is sent on with the rest.
   */
  private march(sim: Sim, ids: number[], x: number, z: number): void {
    const team = this.team;
    if (ids.length < 8) {
      sim.issue({ t: 'move', team, ids, x, z, attack: true });
      return;
    }
    let cx = 0;
    let cz = 0;
    for (const i of ids) {
      cx += sim.uX[i];
      cz += sim.uZ[i];
    }
    cx /= ids.length;
    cz /= ids.length;
    const dx = x - cx;
    const dz = z - cz;
    const d = Math.hypot(dx, dz);
    if (d < 600) {
      sim.issue({ t: 'move', team, ids, x, z, attack: true });
      return;
    }
    /* The side is read off the clock, not remembered, so a mind made afresh after a load decides the same. */
    const side = ((sim.step / 600) | 0) % 2 === 0 ? 1 : -1;
    const off = Math.min(450, d * 0.35) * side;
    const wx = Math.min(MAP_SIZE - 60, Math.max(60, cx + dx * 0.6 - (dz / d) * off));
    const wz = Math.min(MAP_SIZE - 60, Math.max(60, cz + dz * 0.6 + (dx / d) * off));
    const flank = ids.filter((_, n) => n % 3 === 2);
    const main = ids.filter((_, n) => n % 3 !== 2);
    sim.issue({ t: 'move', team, ids: main, x, z, attack: true });
    sim.issue({ t: 'move', team, ids: flank, x: wx, z: wz, attack: true });
  }

  /**
   * What it fights in, by hit points: shares in light armour, heavy armour and in the air. That is the
   * side it is at war with, and whatever of the wild it can see — the tide brings flying beasts, and a
   * base that cannot see them coming puts up no anti-air. All nought when there is nothing to read.
   */
  private readFoe(sim: Sim, foe: number): void {
    let all = 0;
    let light = 0;
    let heavy = 0;
    let air = 0;
    for (let i = 0; i < sim.uHigh; i++) {
      if (!sim.uAlive[i]) continue;
      if (sim.uTeam[i] !== foe) {
        /* The wild: only what is on its feet, in sight, and not one of the rooted ones that never comes. */
        if (sim.uKind[i] < UNIT_BEAST_FIRST || !sim.hostile(this.team, sim.uTeam[i])) continue;
        if (sim.hiddenFrom(i, this.team) || sim.beasts.role[i] === BEAST_ROOT) continue;
        if (!sim.isVisibleTo(this.team, sim.uX[i], sim.uZ[i])) continue;
      }
      const def = UNIT_DEFS[sim.uKind[i]];
      if (def.layer === LAYER_ORBIT) continue;
      const hp = sim.uHp[i];
      all += hp;
      if (def.armor === ARMOR_LIGHT) light += hp;
      else if (def.armor === ARMOR_HEAVY) heavy += hp;
      if (def.layer === LAYER_AIR) air += hp;
    }
    this.mix.light = all > 0 ? light / all : 0;
    this.mix.heavy = all > 0 ? heavy / all : 0;
    this.mix.air = all > 0 ? air / all : 0;
  }

  private count(sim: Sim, kind: number): number {
    let n = 0;
    for (let i = 0; i < sim.uHigh; i++) if (sim.uAlive[i] && sim.uTeam[i] === this.team && sim.uKind[i] === kind) n++;
    return n;
  }

  /**
   * A garrison keeps the wild off its own ground and goes no further: it builds nothing, trains nobody
   * and marches on nobody. Whatever it has standing idle goes for the nearest enemy it can see from home.
   */
  private defend(sim: Sim, hqX: number, hqZ: number): void {
    const ids: number[] = [];
    for (let i = 0; i < sim.uHigh; i++) {
      if (sim.uAlive[i] === 1 && sim.uTeam[i] === this.team && sim.uOrder[i] === ORDER_IDLE) ids.push(i);
    }
    if (ids.length === 0) return;
    const prey = this.nearestEnemy(sim, hqX, hqZ, 420, false);
    if (prey >= 0) sim.issue({ t: 'move', team: this.team, ids, x: sim.uX[prey], z: sim.uZ[prey], attack: true });
  }

  /** The stronghold this one is at war with, or -1 while it is at peace with all of them. */
  private foe(sim: Sim): number {
    for (let t = 0; t < TEAM_HUMAN; t++) {
      if (t === this.team || !sim.hostile(this.team, t)) continue;
      const hq = sim.teams[t].hq;
      if (hq >= 0 && sim.bAlive[hq]) return t;
    }
    return -1;
  }

  private build(sim: Sim, kind: number, nearCell: number): void {
    if (!sim.buildingUnlocked(this.team, kind)) return;
    const cell = sim.findSpot(kind, nearCell, 5, 18);
    if (cell >= 0) sim.issue({ t: 'build', team: this.team, kind, cx: cell % GRID, cz: (cell / GRID) | 0 });
  }

  /**
   * Where the army goes looking: the unexplored spot farthest from its own base, sampled on a coarse
   * grid. Pushing out toward the dark finds whatever is out there quickly; creeping outward from the
   * base would take hours to reach the far side of the map. -1 when the whole map has been seen.
   */
  private frontier(sim: Sim, x: number, z: number): number {
    const seen = sim.fog[this.team].seen;
    let best = -1;
    let bestD = -1;
    for (let cz = 4; cz < FOG_N; cz += 8) {
      for (let cx = 4; cx < FOG_N; cx += 8) {
        const c = cz * FOG_N + cx;
        if (seen[c] === 1 || this.givenUp.includes(c)) continue;
        const dx = (cx + 0.5) * FOG_CELL - x;
        const dz = (cz + 0.5) * FOG_CELL - z;
        const d = dx * dx + dz * dz;
        if (d > bestD) {
          bestD = d;
          best = c;
        }
      }
    }
    return best;
  }

  /** The nearest enemy unit the team can see within a radius: on the surface, or in orbit when `inOrbit` is set. */
  private nearestEnemy(sim: Sim, x: number, z: number, radius: number, inOrbit: boolean): number {
    let best = -1;
    let bestD = radius * radius;
    for (let i = 0; i < sim.uHigh; i++) {
      if (!sim.uAlive[i] || !sim.hostile(this.team, sim.uTeam[i]) || sim.hiddenFrom(i, this.team)) continue;
      if ((UNIT_LAYER[sim.uKind[i]] === LAYER_ORBIT) !== inOrbit) continue;
      if (!sim.isVisibleTo(this.team, sim.uX[i], sim.uZ[i])) continue;
      const ex = sim.uX[i] - x;
      const ez = sim.uZ[i] - z;
      const d2 = ex * ex + ez * ez;
      if (d2 < bestD) {
        bestD = d2;
        best = i;
      }
    }
    return best;
  }
}
