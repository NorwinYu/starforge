/** The control modes: what the player is steering. Only one is active at a time (docs/02 §3). */
export type Mode = 'foot' | 'vehicle' | 'ship' | 'command';

/** A frame of input for one simulation step. */
export interface InputFrame {
  /** Movement, -1..1: right and forward. In command mode these are the camera pan. */
  moveX: number;
  moveY: number;
  /** Look, in radians since the last step: yaw to the right and pitch down. */
  lookX: number;
  lookY: number;
  /** Wheel steps since the last step; positive is zoom out. */
  wheel: number;
  /** The action bits of the active mode (engine/bindings.ts). */
  buttons: number;
  /** The mode the frame was sampled for. */
  mode: Mode;
}

export const EMPTY_INPUT: InputFrame = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, wheel: 0, buttons: 0, mode: 'foot' };

/** Round the analogue parts so a recording is the same every time it is replayed. */
export function quantizeInput(f: InputFrame): InputFrame {
  const q = (v: number): number => Math.round(v * 1000) / 1000;
  return { moveX: q(f.moveX), moveY: q(f.moveY), lookX: q(f.lookX), lookY: q(f.lookY), wheel: q(f.wheel), buttons: f.buttons, mode: f.mode };
}

/** Pressed, held and released, from one step's action bits. Allocates nothing. */
export class ButtonEdges {
  private now = 0;
  private before = 0;

  update(buttons: number): void {
    this.before = this.now;
    this.now = buttons;
  }

  held(bit: number): boolean {
    return (this.now & bit) !== 0;
  }

  pressed(bit: number): boolean {
    return (this.now & bit) !== 0 && (this.before & bit) === 0;
  }

  released(bit: number): boolean {
    return (this.now & bit) === 0 && (this.before & bit) !== 0;
  }

  get bits(): number {
    return this.now;
  }
}
