import type { Mode } from './input';

export interface ActionDef {
  id: string;
  label: string;
  bit: number;
}

const def = (id: string, label: string, index: number): ActionDef => ({ id, label, bit: 1 << index });

/** What each mode can do, and what it is called in the settings (docs/02 §3). Bits are per mode. */
export const ACTIONS: Record<Mode, ActionDef[]> = {
  foot: [
    def('fire', '射击', 0),
    def('aim', '瞄准', 1),
    def('sprint', '冲刺', 2),
    def('jump', '跳跃、滑翔或凌空', 3),
    def('interact', '交互或上载具', 4),
    def('scan', '铸星：点燃或熄灭恒星', 5),
    def('skill', '战术技能', 6),
    def('nextTarget', '切换目标', 7),
    def('slot1', '快捷栏 1', 8),
    def('slot2', '快捷栏 2', 9),
    def('slot3', '快捷栏 3', 10),
    def('slot4', '快捷栏 4', 11),
  ],
  vehicle: [
    def('fire', '主武器', 0),
    def('alt', '副武器或锁定', 1),
    def('boost', '推进', 2),
    def('ascend', '上升', 3),
    def('descend', '下降', 4),
    def('shield', '护盾或技能', 5),
    def('exit', '离开载具', 6),
  ],
  ship: [
    def('fire', '主炮', 0),
    def('missile', '导弹', 1),
    def('boost', '加力', 2),
    def('brake', '制动', 3),
    def('rollLeft', '左滚转', 4),
    def('rollRight', '右滚转', 5),
    def('nextTarget', '切换目标', 6),
    def('dock', '降落或跃迁', 7),
  ],
  command: [
    def('select', '选择或框选', 0),
    def('order', '命令', 1),
    def('attackMove', '攻击移动', 2),
    def('stop', '停止', 3),
    def('build', '建造菜单', 4),
    def('home', '回到基地', 5),
    def('hero', '回到主角', 6),
    def('superWeapon', '超级武器', 7),
    def('pause', '战术暂停', 8),
  ],
};

export const MODES: Mode[] = ['foot', 'vehicle', 'ship', 'command'];

export const MODE_LABEL: Record<Mode, string> = {
  foot: '步行',
  vehicle: '载具与机甲',
  ship: '飞船',
  command: '战术指挥',
};

/** Action id to a key code ('KeyE', 'Space', 'Tab'...) or a mouse button ('Mouse0'). */
export type KeyMap = Record<string, string>;
export type Bindings = Record<Mode, KeyMap>;

export const DEFAULT_BINDINGS: Bindings = {
  foot: {
    fire: 'Mouse0',
    aim: 'Mouse2',
    sprint: 'ShiftLeft',
    jump: 'Space',
    interact: 'KeyE',
    scan: 'KeyR',
    skill: 'KeyQ',
    nextTarget: 'Tab',
    slot1: 'Digit1',
    slot2: 'Digit2',
    slot3: 'Digit3',
    slot4: 'Digit4',
  },
  vehicle: {
    fire: 'Mouse0',
    alt: 'Mouse2',
    boost: 'ShiftLeft',
    ascend: 'Space',
    descend: 'KeyC',
    shield: 'KeyQ',
    exit: 'KeyE',
  },
  ship: {
    fire: 'Mouse0',
    missile: 'Mouse2',
    boost: 'ShiftLeft',
    brake: 'Space',
    rollLeft: 'KeyQ',
    rollRight: 'KeyE',
    nextTarget: 'KeyT',
    dock: 'KeyG',
  },
  command: {
    select: 'Mouse0',
    order: 'Mouse2',
    attackMove: 'KeyX',
    stop: 'KeyZ',
    build: 'KeyB',
    home: 'KeyH',
    hero: 'Space',
    superWeapon: 'KeyK',
    pause: 'KeyP',
  },
};

/**
 * Action id to a gamepad button index ('0' is A, '10' is the left stick pressed in) or to a chord of
 * them ('6+7': both triggers). Keys and pad are set separately.
 */
export const DEFAULT_PAD_BINDINGS: Bindings = {
  foot: {
    fire: '7',
    aim: '6',
    sprint: '10',
    jump: '0',
    interact: '2',
    scan: '3',
    skill: '1',
    nextTarget: '11',
    slot1: '12',
    slot2: '13',
    slot3: '14',
    slot4: '15',
  },
  vehicle: {
    fire: '7',
    alt: '6',
    boost: '10',
    ascend: '0',
    descend: '1',
    shield: '2',
    exit: '3',
  },
  ship: {
    fire: '7',
    missile: '6',
    boost: '10',
    brake: '1',
    rollLeft: '4',
    rollRight: '5',
    nextTarget: '11',
    dock: '0',
  },
  command: {
    select: '2',
    order: '1',
    attackMove: '3',
    stop: '8',
    build: '4',
    home: '5',
    hero: '0',
    superWeapon: '6+7',
    pause: '9',
  },
};

const clone = (b: Bindings): Bindings => ({
  foot: { ...b.foot },
  vehicle: { ...b.vehicle },
  ship: { ...b.ship },
  command: { ...b.command },
});

/** Keys that stand for the same thing whichever side they are on. */
export function normalizeCode(code: string): string {
  if (code === 'ShiftRight') return 'ShiftLeft';
  if (code === 'ControlRight') return 'ControlLeft';
  if (code === 'AltRight') return 'AltLeft';
  return code;
}

/** The live tables the input layer reads. The settings module keeps them in step with what is saved. */
export const keyBindings: Bindings = clone(DEFAULT_BINDINGS);
export const padBindings: Bindings = clone(DEFAULT_PAD_BINDINGS);

/** The action bits a key code or a mouse button stands for in one mode. */
export function bitsFor(mode: Mode, code: string): number {
  let bits = 0;
  const map = keyBindings[mode];
  for (const a of ACTIONS[mode]) if (map[a.id] === code) bits |= a.bit;
  return bits;
}

/** Give an action a key; whatever held that key before in the same mode takes the one this action had. */
export function rebind(bindings: Bindings, mode: Mode, id: string, code: string): Bindings {
  const next = clone(bindings);
  const old = next[mode][id];
  next[mode][id] = code;
  if (old !== undefined) for (const k of Object.keys(next[mode])) if (k !== id && next[mode][k] === code) next[mode][k] = old;
  return next;
}

/** The same for a pad button or chord. */
export function rebindPad(bindings: Bindings, mode: Mode, id: string, code: string): Bindings {
  return rebind(bindings, mode, id, code);
}

const NAMES: Record<string, string> = {
  Space: '空格',
  Tab: 'Tab',
  ShiftLeft: '左 Shift',
  ShiftRight: '右 Shift',
  ControlLeft: '左 Ctrl',
  ControlRight: '右 Ctrl',
  AltLeft: '左 Alt',
  AltRight: '右 Alt',
  Mouse0: '鼠标左键',
  Mouse1: '鼠标中键',
  Mouse2: '鼠标右键',
};

/** What a binding is called on the settings screen. */
export function bindingLabel(code: string | undefined): string {
  if (!code) return '—';
  if (NAMES[code]) return NAMES[code]!;
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return code;
}

const PAD_NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L3', 'R3', '↑', '↓', '←', '→', 'Home'];

/** What a pad binding is called on the settings screen: '0' is A, '6+7' is LT + RT. */
export function padLabel(code: string | undefined): string {
  if (!code) return '—';
  return code
    .split('+')
    .map((p) => PAD_NAMES[Number(p)] ?? '按键 ' + p)
    .join(' + ');
}
