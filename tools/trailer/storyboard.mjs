/**
 * The trailer as data: what is shown, for how long, and what is written over it.
 * Both the capture (tools/trailer/capture.mjs) and the score (tools/trailer/audio.mjs) read this file, so
 * the cuts and the music cannot drift apart.
 *
 * Timing is counted in bars of four beats at 100 bpm, so every cut lands on a bar line.
 */
export const FPS = 30;
export const WIDTH = 1920;
export const HEIGHT = 1080;
export const BPM = 100;
export const BEAT = 60 / BPM;
export const BAR = BEAT * 4;

const frames = (bars) => Math.round(bars * BAR * FPS);
const FIELD = '?skip=1&hold=1&nocine=1';
const CUT = 0.25;

/**
 * Each shot: its id, its length in bars, the address the page opens with, and the words over it.
 * The game's own interface is never in the picture: only the letterbox, the caption and the title stay.
 *
 * The order is the arc of the act: the frozen world, the camp that grows, the machines the pilot climbs
 * into, the ground it fights on in every sky, what flies, the body itself, the tide, and then orbit.
 */
export const SHOTS = [
  {
    id: 'open',
    bars: 2,
    url: FIELD,
    fadeIn: 1.6,
    caption: { zh: '母星冰封三百年', en: 'A WORLD FROZEN FOR THREE HUNDRED YEARS' },
  },
  {
    id: 'title',
    bars: 2,
    url: FIELD,
    flashIn: 0.4,
    title: { name: '铸星', act: '第一幕 · 夺回', sub: 'STARFORGE' },
  },
  {
    id: 'command',
    bars: 2,
    url: FIELD,
    flashIn: CUT,
    caption: { zh: '统御 · 采集、建造、列阵', en: 'COMMAND' },
  },
  {
    id: 'armor',
    bars: 2,
    url: FIELD,
    flashIn: CUT,
    caption: { zh: '钢铁 · 坐进任何一台机器', en: 'ANY MACHINE, ONE PILOT' },
  },
  {
    id: 'battle',
    bars: 3,
    url: FIELD,
    flashIn: CUT,
    caption: { zh: '会战 · 四百单位同屏', en: 'FOUR HUNDRED UNITS, ONE FRAME' },
  },
  {
    id: 'eyes',
    bars: 2,
    url: FIELD,
    flashIn: CUT,
    caption: { zh: '第一人称 · 身在战线之中', en: 'FIRST PERSON, INSIDE THE LINE' },
  },
  {
    id: 'mech',
    bars: 2,
    url: FIELD,
    flashIn: CUT,
    caption: { zh: '机甲 · 十二米高的脚步', en: 'MECHS' },
  },
  {
    id: 'storm',
    bars: 2,
    url: FIELD,
    flashIn: CUT,
    caption: { zh: '暴风雪 · 十步之外', en: 'THE BLIZZARD' },
  },
  {
    id: 'night',
    bars: 2,
    url: FIELD,
    flashIn: CUT,
    caption: { zh: '极光夜 · 光幕下的交火', en: 'UNDER THE AURORA' },
  },
  {
    id: 'hover',
    bars: 2,
    url: FIELD,
    flashIn: CUT,
    caption: { zh: '悬浮战舰 · 掠过冰原', en: 'HOVER WARSHIP' },
  },
  {
    id: 'fighter',
    bars: 2,
    url: FIELD,
    flashIn: CUT,
    caption: { zh: '战机 · 从头顶掠过', en: 'FIGHTER' },
  },
  {
    id: 'lander',
    bars: 2,
    url: FIELD,
    flashIn: CUT,
    caption: { zh: '登陆舰 · 把战线送到地面', en: 'LANDER' },
  },
  {
    id: 'foot',
    bars: 2,
    url: FIELD,
    caption: { zh: '铸身 · 以血肉登阶', en: 'THE BODY IS FORGED' },
  },
  {
    id: 'soar',
    bars: 3,
    url: FIELD,
    flashIn: CUT,
    caption: { zh: '星躯 · 凌空四十米', en: 'SOAR' },
  },
  {
    id: 'star',
    bars: 2,
    url: FIELD,
    caption: { zh: '铸星 · 掌昼夜于一手', en: 'KINDLE THE STAR' },
  },
  {
    id: 'boss',
    bars: 3,
    url: FIELD,
    flashIn: CUT,
    caption: { zh: '潮汐之主 · 霜脊', en: 'THE MASTER OF THE TIDE' },
  },
  {
    id: 'well',
    bars: 3,
    url: '?skip=1&hold=1',
    flashIn: CUT,
    caption: { zh: '点燃母井 · 十二座地脉井回应', en: 'LIGHT THE MOTHER WELL' },
  },
  {
    id: 'fleet',
    bars: 2,
    url: FIELD,
    flashIn: CUT,
    caption: { zh: '轨道舰队 · 天穹之上', en: 'THE FLEET ABOVE THE WORLD' },
  },
  {
    id: 'hull',
    bars: 2,
    url: FIELD,
    flashIn: CUT,
    caption: { zh: '巡洋舰 · 行星的边缘', en: 'CRUISER AT THE EDGE OF THE WORLD' },
  },
  {
    id: 'lift',
    bars: 3,
    url: FIELD,
    flashIn: CUT,
    caption: { zh: '升空', en: 'LIFT OFF' },
  },
  {
    id: 'upper',
    bars: 2,
    url: FIELD,
    caption: { zh: '三百年来，第一次有人从凛原升空', en: 'THE FIRST ASCENT IN THREE HUNDRED YEARS' },
  },
  {
    id: 'station',
    bars: 2,
    url: FIELD,
    caption: { zh: '旧空间站 · 殖民舰队留下的', en: 'THE OLD STATION' },
  },
  {
    id: 'belt',
    bars: 2,
    url: FIELD,
    caption: { zh: '碎脊带 · 金属小行星', en: 'THE SHATTERED BELT' },
  },
  {
    id: 'gate',
    bars: 3,
    url: FIELD,
    caption: { zh: '旧星门 · 它还在等人回来', en: 'THE OLD GATE STILL WAITS' },
  },
  {
    id: 'end',
    bars: 3,
    url: FIELD,
    title: { name: '铸星', act: '第一幕 · 夺回', sub: '全部画面由游戏引擎实时渲染' },
    fadeOut: 1.4,
  },
];

for (const s of SHOTS) s.frames = frames(s.bars);

/** Where each shot starts, in frames and in seconds. */
export const STARTS = [];
let at = 0;
for (const s of SHOTS) {
  STARTS.push({ id: s.id, frame: at, seconds: at / FPS });
  at += s.frames;
}
export const TOTAL_FRAMES = at;
export const TOTAL_SECONDS = at / FPS;
