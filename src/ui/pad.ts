/** Game controllers (standard mapping: Xbox, PlayStation, Steam Deck...). Polled once a frame by FocusScene. */
export const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, SELECT: 8, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 } as const;

export interface PadState {
  connected: boolean;
  lx: number;
  ly: number;
  rx: number;
  ry: number;
  down: boolean[];
  /** Buttons that went down this frame. */
  pressed: boolean[];
}

const DEAD = 0.22;
const dz = (v = 0) => (Math.abs(v) < DEAD ? 0 : (v - Math.sign(v) * DEAD) / (1 - DEAD));

const idle = (): PadState => ({ connected: false, lx: 0, ly: 0, rx: 0, ry: 0, down: [], pressed: [] });
let cur = idle();

export function pollPad(): PadState {
  const list = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
  const pads = [...list].filter((p): p is Gamepad => !!p?.connected);
  // The pad being used, if several are plugged in.
  const p = pads.find((q) => q.buttons.some((b) => b.pressed) || q.axes.some((a) => Math.abs(a) > 0.4)) ?? pads[0];
  if (!p) return (cur = idle());
  const down = p.buttons.map((b) => b.pressed || b.value > 0.5);
  cur = {
    connected: true,
    lx: dz(p.axes[0]), ly: dz(p.axes[1]), rx: dz(p.axes[2]), ry: dz(p.axes[3]),
    down, pressed: down.map((d, i) => d && !cur.down[i]),
  };
  return cur;
}

/** This frame's controller state. */
export function pad(): Readonly<PadState> {
  return cur;
}

/** Movement from the left stick or the d-pad (y up is positive, as the 3D arenas use). */
export function padMove(): { x: number; y: number } {
  const p = cur;
  const x = p.lx || (p.down[PAD.RIGHT] ? 1 : 0) - (p.down[PAD.LEFT] ? 1 : 0);
  const y = -p.ly || (p.down[PAD.UP] ? 1 : 0) - (p.down[PAD.DOWN] ? 1 : 0);
  const d = Math.hypot(x, y);
  return d > 1 ? { x: x / d, y: y / d } : { x, y };
}
