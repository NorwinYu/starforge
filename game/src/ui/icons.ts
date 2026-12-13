import {
  BUILDING_AA,
  BUILDING_AIRFIELD,
  BUILDING_BARRACKS,
  BUILDING_BATTERY,
  BUILDING_COMMAND,
  BUILDING_COMMS,
  BUILDING_COMPUTE,
  BUILDING_DEPOT,
  BUILDING_FACTORY,
  BUILDING_FUSION,
  BUILDING_HABITAT,
  BUILDING_HQ,
  BUILDING_LAB,
  BUILDING_MINE,
  BUILDING_MISSILE,
  BUILDING_NEST,
  BUILDING_ORBITAL,
  BUILDING_POWER,
  BUILDING_RADAR,
  BUILDING_RAILGUN,
  BUILDING_RARE,
  BUILDING_REFINERY,
  BUILDING_SHIELD,
  BUILDING_SHIPYARD,
  BUILDING_SILO,
  BUILDING_SOLAR,
  BUILDING_STORAGE,
  BUILDING_TURRET,
  LAYER_AIR,
  LAYER_ORBIT,
  UNIT_BEAST_FIRST,
  UNIT_DEFS,
} from '../sim/defs';

/*
 * The pictograms of the interface (docs/04 §12): one drawing for each kind of building, each class of
 * unit, knowledge and each resource, drawn on a 24 by 24 grid as a line of constant weight with the
 * solid parts filled in. The same drawing is put on the badge over a building in the picture, on its
 * build button, on the name over it and on the card under the pointer, so a kind is told apart by its
 * shape and never by a letter.
 */

export interface Icon {
  /** The outline, stroked. */
  d: string;
  /** The solid parts, filled. */
  f: string;
}

const RAD = Math.PI / 180;
const n = (v: number): string => String(Math.round(v * 100) / 100);

function circle(cx: number, cy: number, r: number): string {
  return `M${n(cx - r)},${n(cy)}a${n(r)},${n(r)} 0 1,0 ${n(2 * r)},0a${n(r)},${n(r)} 0 1,0 ${n(-2 * r)},0Z`;
}

function rect(x: number, y: number, w: number, h: number, r = 0): string {
  if (r <= 0) return `M${n(x)},${n(y)}h${n(w)}v${n(h)}h${n(-w)}Z`;
  return (
    `M${n(x + r)},${n(y)}h${n(w - 2 * r)}a${n(r)},${n(r)} 0 0,1 ${n(r)},${n(r)}` +
    `v${n(h - 2 * r)}a${n(r)},${n(r)} 0 0,1 ${n(-r)},${n(r)}` +
    `h${n(-(w - 2 * r))}a${n(r)},${n(r)} 0 0,1 ${n(-r)},${n(-r)}` +
    `v${n(-(h - 2 * r))}a${n(r)},${n(r)} 0 0,1 ${n(r)},${n(-r)}Z`
  );
}

function line(x1: number, y1: number, x2: number, y2: number): string {
  return `M${n(x1)},${n(y1)}L${n(x2)},${n(y2)}`;
}

function points(p: number[], close: boolean): string {
  let s = '';
  for (let i = 0; i < p.length; i += 2) s += (i ? 'L' : 'M') + n(p[i]) + ',' + n(p[i + 1]);
  return close ? s + 'Z' : s;
}

/** A closed polygon. */
function poly(...p: number[]): string {
  return points(p, true);
}

/** An open polyline. */
function open(...p: number[]): string {
  return points(p, false);
}

/** An arc of a circle from one angle to another, in degrees, clockwise on the screen from the +x axis. */
function arc(cx: number, cy: number, r: number, a0: number, a1: number): string {
  const x0 = cx + r * Math.cos(a0 * RAD);
  const y0 = cy + r * Math.sin(a0 * RAD);
  const x1 = cx + r * Math.cos(a1 * RAD);
  const y1 = cy + r * Math.sin(a1 * RAD);
  return `M${n(x0)},${n(y0)}A${n(r)},${n(r)} 0 ${a1 - a0 > 180 ? 1 : 0},1 ${n(x1)},${n(y1)}`;
}

function ellipse(cx: number, cy: number, rx: number, ry: number, rot: number): string {
  const dx = rx * Math.cos(rot * RAD);
  const dy = rx * Math.sin(rot * RAD);
  const a = `${n(rx)},${n(ry)} ${n(rot)} 1,0`;
  return `M${n(cx + dx)},${n(cy + dy)}A${a} ${n(cx - dx)},${n(cy - dy)}A${a} ${n(cx + dx)},${n(cy + dy)}Z`;
}

function ngon(cx: number, cy: number, r: number, sides: number, from = -90): string {
  const p: number[] = [];
  for (let k = 0; k < sides; k++) {
    const a = (from + (360 / sides) * k) * RAD;
    p.push(cx + r * Math.cos(a), cy + r * Math.sin(a));
  }
  return poly(...p);
}

function star(cx: number, cy: number, outer: number, inner: number): string {
  const p: number[] = [];
  for (let k = 0; k < 10; k++) {
    const a = (-90 + 36 * k) * RAD;
    const r = k % 2 ? inner : outer;
    p.push(cx + r * Math.cos(a), cy + r * Math.sin(a));
  }
  return poly(...p);
}

const icon = (d: string, f = ''): Icon => ({ d, f });

/* ---- the parts several drawings share ---- */

const BOLT = poly(13.6, 2.6, 5.6, 13.6, 11.3, 13.6, 10.3, 21.4, 18.4, 10.4, 12.7, 10.4);

const GEM = poly(12, 3, 20, 9.6, 12, 21, 4, 9.6) + line(4, 9.6, 20, 9.6) + line(8.6, 9.6, 12, 21) + line(15.4, 9.6, 12, 21);

const SILO = line(3, 19.6, 21, 19.6) + rect(8, 11, 8, 8.6, 0.6) + poly(12, 3, 14.6, 8.6, 9.4, 8.6) + line(8, 15.2, 16, 15.2);

const FLAME =
  'M12,3C12,3 6.6,8.2 6.6,13.4A5.4,5.4 0 0,0 17.4,13.4C17.4,10.6 16.1,8.3 14.6,6.4C14.5,8.3 13.6,9.6 12.5,10.2C12.9,7.6 12.6,5 12,3Z';
const FLAME_CORE = 'M12,12.9C13,13.9 13.5,14.6 13.5,15.4A1.5,1.5 0 0,1 10.5,15.4C10.5,14.6 11,13.9 12,12.9Z';

/* ---- the buildings ---- */

const CORE = icon(ngon(12, 12, 9, 6), circle(12, 12, 3));

const MINE_MOUTH = icon(
  poly(2.5, 20, 9, 8, 13, 13.5, 16, 9.5, 21.5, 20) + 'M9.5,20L9.5,16.5A2.5,2.5 0 0,1 14.5,16.5L14.5,20',
);

const CHEVRONS = icon(open(5, 10, 12, 5, 19, 10) + open(5, 15, 12, 10, 19, 15) + open(5, 20, 12, 15, 19, 20));

const MECH_HEAD = icon(
  rect(6.5, 7.5, 11, 9, 2) + line(12, 7.5, 12, 4.4) + line(8.5, 20.2, 15.5, 20.2),
  circle(9.9, 12, 1.25) + circle(14.1, 12, 1.25) + circle(12, 3.4, 1.1),
);

const TURRET = icon(
  poly(4.5, 20.6, 19.5, 20.6, 17, 16.4, 7, 16.4) +
    arc(12, 16.4, 4.4, 180, 360) +
    line(14.4, 13.4, 20.6, 7.2) +
    line(16, 15, 21.6, 9.4),
);

const TRUCK = icon(
  rect(2.6, 7, 11.4, 8.4, 0.8) +
    open(14, 15.4, 14, 10.2, 17.6, 10.2, 21, 13.2, 21, 15.4) +
    line(2.6, 15.4, 21, 15.4) +
    circle(7.2, 18.4, 1.9) +
    circle(17, 18.4, 1.9),
);

const SCOPE = icon(
  circle(12, 12, 8.6) + line(12, 12, 18.1, 5.9) + arc(12, 12, 4.8, 30, 150),
  circle(12, 12, 1.1) + circle(15.2, 14.6, 1.3),
);

const ROCKET = icon(
  poly(12, 2.8, 14.6, 7.5, 14.6, 17, 9.4, 17, 9.4, 7.5) +
    poly(9.4, 13.2, 6, 18.8, 9.4, 18.8) +
    poly(14.6, 13.2, 18, 18.8, 14.6, 18.8) +
    line(11, 19.6, 11, 21.4) +
    line(13, 19.6, 13, 21.4),
  circle(12, 9.6, 1.1),
);

const DOME = icon(
  arc(12, 18.5, 9.5, 180, 360) + line(2.5, 18.5, 21.5, 18.5) + open(10, 18.5, 10, 14.8, 14, 14.8, 14, 18.5),
  circle(12, 11.6, 1.2),
);

const SHIP = icon(poly(3, 13, 21, 13, 17.6, 19.5, 6.4, 19.5) + line(12, 13, 12, 3.5) + poly(12, 4, 18.5, 11, 12, 11));

const ORBIT = icon(ellipse(12, 12, 9.6, 4.2, -24), circle(12, 12, 2.8) + circle(17.6, 6.5, 1.5));

const ATOM = icon(ellipse(12, 12, 9.4, 3.7, 45) + ellipse(12, 12, 9.4, 3.7, -45), circle(12, 12, 2));

const SUN = icon(
  circle(12, 12, 3.9) +
    [0, 45, 90, 135, 180, 225, 270, 315]
      .map((a) => line(12 + 6.4 * Math.cos(a * RAD), 12 + 6.4 * Math.sin(a * RAD), 12 + 9.2 * Math.cos(a * RAD), 12 + 9.2 * Math.sin(a * RAD)))
      .join(''),
);

const BATTERY = icon(
  rect(6.5, 6, 11, 14.5, 1.8) + rect(9.9, 3.2, 4.2, 2.8, 0.6),
  rect(9, 8.4, 6, 2.4, 0.5) + rect(9, 11.8, 6, 2.4, 0.5) + rect(9, 15.2, 6, 2.4, 0.5),
);

const CRATES = icon(rect(3.5, 12, 7.6, 8, 0.9) + rect(12.9, 12, 7.6, 8, 0.9) + rect(8.2, 4, 7.6, 8, 0.9));

const PLANE = icon(
  'M12,2.8C13.1,2.8 13.7,3.8 13.7,5.2L13.7,9.4L20.8,14L20.8,16.2L13.7,13.8L13.7,18L16.2,20.2L16.2,21.4L12,20.3L7.8,21.4L7.8,20.2L10.3,18L10.3,13.8L3.2,16.2L3.2,14L10.3,9.4L10.3,5.2C10.3,3.8 10.9,2.8 12,2.8Z',
);

const COMMAND = icon(star(12, 12.6, 9.2, 3.9));

const ANTENNA = icon(
  line(12, 9.6, 12, 20.6) +
    line(8, 20.6, 16, 20.6) +
    arc(12, 8.6, 4.7, 150, 210) +
    arc(12, 8.6, 4.7, -30, 30) +
    arc(12, 8.6, 8.2, 152, 208) +
    arc(12, 8.6, 8.2, -28, 28),
  circle(12, 8.6, 1.8),
);

const FLASK = icon(
  'M9.6,3.5L9.6,9L5.2,17.6Q4.4,20.6 7.2,20.6L16.8,20.6Q19.6,20.6 18.8,17.6L14.4,9L14.4,3.5' +
    line(8, 3.5, 16, 3.5) +
    line(7.1, 15.8, 16.9, 15.8),
);

const CHIP = icon(
  rect(7, 7, 10, 10, 1.6) +
    [9.5, 12, 14.5].map((v) => line(v, 7, v, 3.8) + line(v, 17, v, 20.2) + line(7, v, 3.8, v) + line(17, v, 20.2, v)).join(''),
  rect(10.2, 10.2, 3.6, 3.6, 0.6),
);

const RAIL = icon(
  rect(2.6, 9.4, 14, 5.2, 0.8) +
    rect(16.6, 10.6, 4.8, 2.8, 0.6) +
    line(6, 8, 6, 16) +
    line(9.6, 8, 9.6, 16) +
    line(13.2, 8, 13.2, 16) +
    line(9.6, 14.6, 9.6, 20) +
    line(6.6, 20, 12.6, 20),
);

const SHIELD = icon(
  'M12,3L19.6,5.9L19.6,11.4C19.6,16 16.6,19.6 12,21C7.4,19.6 4.4,16 4.4,11.4L4.4,5.9Z' +
    'M12,7L16.6,8.5L16.6,11.4C16.6,14.2 14.7,16.3 12,17.4C9.3,16.3 7.4,14.2 7.4,11.4L7.4,8.5Z',
);

const FLAK = icon(
  circle(12, 12, 6.3) +
    line(12, 2.6, 12, 5.2) +
    line(12, 18.8, 12, 21.4) +
    line(2.6, 12, 5.2, 12) +
    line(18.8, 12, 21.4, 12) +
    line(12, 15.4, 12, 9.6) +
    open(9.5, 11.8, 12, 9.3, 14.5, 11.8),
);

const CRYSTALS = icon(
  poly(12, 2.8, 14.6, 7.2, 14.6, 19, 9.4, 19, 9.4, 7.2) +
    poly(6.8, 10.6, 8.4, 13.2, 8.4, 19, 5.2, 19, 5.2, 13.2) +
    poly(17.2, 10.6, 18.8, 13.2, 18.8, 19, 15.6, 19, 15.6, 13.2) +
    line(3.2, 19, 20.8, 19),
);

const BUILDING_ICONS: Record<number, Icon> = {
  [BUILDING_HQ]: CORE,
  [BUILDING_POWER]: icon(BOLT),
  [BUILDING_BARRACKS]: CHEVRONS,
  [BUILDING_REFINERY]: icon(FLAME, FLAME_CORE),
  [BUILDING_FACTORY]: MECH_HEAD,
  [BUILDING_TURRET]: TURRET,
  [BUILDING_DEPOT]: TRUCK,
  [BUILDING_RADAR]: SCOPE,
  [BUILDING_MISSILE]: ROCKET,
  [BUILDING_MINE]: MINE_MOUTH,
  [BUILDING_HABITAT]: DOME,
  [BUILDING_SHIPYARD]: SHIP,
  [BUILDING_ORBITAL]: ORBIT,
  [BUILDING_FUSION]: ATOM,
  [BUILDING_SOLAR]: SUN,
  [BUILDING_BATTERY]: BATTERY,
  [BUILDING_STORAGE]: CRATES,
  [BUILDING_RARE]: icon(GEM),
  [BUILDING_AIRFIELD]: PLANE,
  [BUILDING_COMMAND]: COMMAND,
  [BUILDING_COMMS]: ANTENNA,
  [BUILDING_LAB]: FLASK,
  [BUILDING_COMPUTE]: CHIP,
  [BUILDING_RAILGUN]: RAIL,
  [BUILDING_SHIELD]: SHIELD,
  [BUILDING_AA]: FLAK,
  [BUILDING_SILO]: icon(SILO),
  [BUILDING_NEST]: CRYSTALS,
};

/** The drawing of a kind of building. */
export function buildingIcon(kind: number): Icon {
  return BUILDING_ICONS[kind] ?? CORE;
}

/* ---- the classes of unit ---- */

const INFANTRY = icon(
  circle(12, 6.4, 2.8) + 'M6.2,20.6L7.8,13.4Q8.3,10.8 11,10.8L13,10.8Q15.7,10.8 16.2,13.4L17.8,20.6',
);

const VEHICLE = icon(
  rect(3.6, 11, 16.8, 6, 1.4) +
    open(9, 11, 9.6, 7.4, 14.6, 7.4, 15.2, 11) +
    line(14.6, 9.2, 21.2, 9.2) +
    circle(7.2, 18.6, 1.9) +
    circle(12, 18.6, 1.9) +
    circle(16.8, 18.6, 1.9),
);

const MECH = icon(
  rect(8.4, 5.6, 7.2, 7.4, 1.4) +
    line(8.4, 8, 4.8, 11.8) +
    line(15.6, 8, 19.2, 11.8) +
    line(9.8, 13, 8.6, 20.4) +
    line(14.2, 13, 15.4, 20.4) +
    line(6.6, 20.4, 10.2, 20.4) +
    line(13.8, 20.4, 17.4, 20.4),
  rect(10, 7.8, 4, 1.6, 0.6),
);

const JET = icon('M12,2.8L14.2,10L21,16.4L21,18.6L14.2,16.6L13.2,19.4L15.4,21L12,20.2L8.6,21L10.8,19.4L9.8,16.6L3,18.6L3,16.4L9.8,10Z');

const CRUISER = icon(
  poly(2.6, 12.4, 6.4, 9.2, 16, 9.2, 21.4, 12.4, 16, 15.2, 6.4, 15.2) + open(9.4, 9.2, 9.4, 6.4, 13.8, 6.4, 13.8, 9.2),
  circle(9, 12.2, 0.9) + circle(12, 12.2, 0.9) + circle(15, 12.2, 0.9),
);

const BEAST = icon('M12,2.6L15,8.8L20,6L18.2,15L12,21.4L5.8,15L4,6L9,8.8Z' + line(9, 8.8, 12, 21.4) + line(15, 8.8, 12, 21.4));

/** The drawing of a class of unit: what it is on foot or wheels, in the air or in orbit. */
export function unitIcon(kind: number): Icon {
  if (kind >= UNIT_BEAST_FIRST) return BEAST;
  const def = UNIT_DEFS[kind];
  if (def.layer === LAYER_AIR) return JET;
  if (def.layer === LAYER_ORBIT) return CRUISER;
  if (def.height < 3) return INFANTRY;
  return def.height < 5 ? VEHICLE : MECH;
}

/* ---- what is not a thing on the field ---- */

export const KNOWLEDGE = icon('M3.6,6.6Q7.6,4.8 12,7Q16.4,4.8 20.4,6.6L20.4,18Q16.4,16.2 12,18.4Q7.6,16.2 3.6,18Z' + line(12, 7, 12, 18.4));

const ORE = icon(
  poly(12, 3.4, 19.6, 8.6, 17.4, 19.6, 6.6, 19.6, 4.4, 8.6) +
    line(4.4, 8.6, 19.6, 8.6) +
    line(9.2, 8.6, 12, 19.6) +
    line(14.8, 8.6, 12, 19.6),
);

const PEOPLE = icon(circle(12, 7, 3.2) + 'M5.6,20.4Q6,13.6 12,13.6Q18,13.6 18.4,20.4');

const SKYLINE = icon(rect(4, 11, 4.2, 9.4, 0.6) + rect(9.6, 5, 5, 15.4, 0.6) + rect(16.2, 13, 3.8, 7.4, 0.6));

const CLOUD = icon(
  'M7,18C4.2,18 3.2,15.4 4.8,13.8C4.4,10.6 7.6,8.8 10,10C11.2,7 15.8,6.6 17.2,9.6C20.4,9.4 21.6,13.6 19.4,15.6C19.2,17.2 18,18 16.6,18Z',
);

export const RES_MINERAL = ORE;
export const RES_RARE = icon(GEM);
export const RES_POWER = icon(BOLT);
export const RES_POP = PEOPLE;
export const RES_CITY = SKYLINE;
export const RES_SILO = icon(SILO);
export const RES_SKY = CLOUD;
export const RES_KNOWLEDGE = KNOWLEDGE;

/* ---- putting a drawing on the page and on a canvas ---- */

const NS = 'http://www.w3.org/2000/svg';
const shown = new WeakMap<Element, string>();

/** The drawing as an element to put inside a node; it takes its colour from the text around it. */
export function iconSvg(ic: Icon, cls = 'ico'): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', cls);
  svg.setAttribute('aria-hidden', 'true');
  if (ic.d) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', ic.d);
    p.setAttribute('class', 's');
    svg.appendChild(p);
  }
  if (ic.f) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', ic.f);
    p.setAttribute('class', 'f');
    svg.appendChild(p);
  }
  return svg;
}

/** Puts a drawing in a node, and only when it is not the one already there. */
export function setIcon(node: Element, ic: Icon): void {
  const key = ic.d + '|' + ic.f;
  if (shown.get(node) === key) return;
  shown.set(node, key);
  node.replaceChildren(iconSvg(ic));
}

/** Draws the picture in a square of `size` pixels whose top left corner is at x, y. */
export function drawIcon(g: CanvasRenderingContext2D, ic: Icon, x: number, y: number, size: number, color: string, weight = 1.7): void {
  g.save();
  g.translate(x, y);
  g.scale(size / 24, size / 24);
  g.lineWidth = weight;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (ic.d) {
    g.strokeStyle = color;
    g.stroke(new Path2D(ic.d));
  }
  if (ic.f) {
    g.fillStyle = color;
    g.fill(new Path2D(ic.f));
  }
  g.restore();
}
