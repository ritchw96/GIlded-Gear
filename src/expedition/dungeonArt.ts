import { seeded } from '../game/rng';
import { Pix, dk, lt } from '../world/pixel';
import { ShadedSprite, ramp } from '../world/shaded';

/** Pixel art for the Undercroft: stone walls, chests, shrines, salvage, stairs and traps. */

export function stoneWall(base = 0x4a4250): HTMLCanvasElement {
  const P = new Pix(64, 64);
  const r = seeded(17);
  for (let by = 0; by < 64; by += 8) {
    const off = (by / 8) % 2 ? 8 : 0;
    for (let bx = -16; bx < 64; bx += 16) {
      const tone = [base, dk(base, 0.9), lt(base, 0.06), dk(base, 0.82)][Math.floor(r() * 4)];
      const x0 = bx + off;
      P.rect(x0, by, 16, 8, tone);
      P.rect(x0, by, 16, 1, lt(tone, 0.14));
      P.rect(x0, by + 7, 16, 1, dk(tone, 0.5));
      P.rect(x0 + 15, by, 1, 8, dk(tone, 0.55));
      for (let i = 0; i < 6; i++) P.set(x0 + 1 + Math.floor(r() * 14), by + 1 + Math.floor(r() * 6), dk(tone, 0.85));
      if (r() < 0.12) for (let i = 0; i < 4; i++) P.set(x0 + 2 + Math.floor(r() * 12), by + 5 + Math.floor(r() * 2), 0x3e5a32);
    }
  }
  return P.toCanvas();
}

export function chestSprite(open: boolean): HTMLCanvasElement {
  const S = new ShadedSprite(40, 36);
  const wood = S.material(ramp(0x7a4422));
  const iron = S.material(ramp(0x6a6058, 'metal'));
  const brass = S.material(ramp(0xd8a845, 'metal'));
  const gold = S.material(ramp(0xffd060, 'glow'));
  // Body
  S.poly([[5, 18], [35, 18], [35, 34], [5, 34]], wood);
  S.poly([[5, 18], [35, 18], [35, 20], [5, 20]], iron, { noEdge: true });
  for (const x of [9, 30]) S.poly([[x, 18], [x + 2, 18], [x + 2, 34], [x, 34]], iron, { noEdge: true });
  if (open) {
    S.ellipse(20, 18, 13, 3.5, gold);
    S.ellipse(15, 16, 3, 2, gold);
    S.ellipse(24, 15.5, 3.5, 2.2, gold);
    S.poly([[5, 2], [35, 2], [35, 14], [5, 14]], wood, { bias: -0.25 });
    S.poly([[5, 12], [35, 12], [35, 14], [5, 14]], iron, { noEdge: true });
  } else {
    S.ellipse(20, 18, 15, 7, wood, { clip: (_x, y) => y <= 18 });
    S.capsule(6, 17, 1, 34, 17, 1, iron);
    S.poly([[18, 17], [22, 17], [22, 24], [18, 24]], brass);
    S.dot(20, 21, 0x1a1008);
    S.dot(20, 22, 0x1a1008);
  }
  return S.render().toCanvas();
}

export function shrineSprite(): HTMLCanvasElement {
  const S = new ShadedSprite(36, 60);
  const stone = S.material(ramp(0x7a7488));
  const crystal = S.material(ramp(0x6fe0ff, 'glow'));
  const brass = S.material(ramp(0xc8963a, 'metal'));
  S.poly([[6, 52], [30, 52], [30, 59], [6, 59]], stone);
  S.poly([[10, 30], [26, 30], [28, 52], [8, 52]], stone);
  S.poly([[7, 26], [29, 26], [29, 31], [7, 31]], stone, { bias: 0.15 });
  S.capsule(11, 26, 1.2, 14, 18, 1, brass);
  S.capsule(25, 26, 1.2, 22, 18, 1, brass);
  S.poly([[18, 3], [24, 13], [18, 25], [12, 13]], crystal);
  S.dot(16, 10, 0xffffff);
  S.dot(16, 11, 0xd8fbff);
  for (const y of [36, 42]) S.dot(18, y, 0x6fe0ff);
  return S.render(0x9ff0ff).toCanvas();
}

export function salvageSprite(): HTMLCanvasElement {
  const S = new ShadedSprite(48, 28);
  const brass = S.material(ramp(0xc8963a, 'metal'));
  const iron = S.material(ramp(0x5a5450, 'metal'));
  const copper = S.material(ramp(0xb8734a, 'metal'));
  S.ellipse(24, 22, 21, 6, iron, { bias: -0.2 });
  S.capsule(6, 20, 2, 26, 12, 2, copper);
  S.ellipse(30, 15, 7, 7, brass);
  S.ellipse(30, 15, 2.5, 2.5, iron);
  S.ellipse(15, 17, 5, 5, brass, { bias: -0.1 });
  S.ellipse(15, 17, 1.8, 1.8, iron);
  S.ellipse(39, 19, 5, 4, iron);
  S.capsule(36, 8, 1.2, 44, 18, 1.2, copper);
  return S.render().toCanvas();
}

export function stairsSprite(): HTMLCanvasElement {
  const P = new Pix(56, 64);
  const stone = 0x6a6276;
  // Arch
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 56; x++) {
      const dx = x - 28, dy = y - 26;
      const outer = y >= 26 ? Math.abs(dx) <= 26 : dx * dx + dy * dy <= 26 * 26;
      const inner = y >= 26 ? Math.abs(dx) <= 18 : dx * dx + dy * dy <= 18 * 18;
      if (outer && !inner) P.set(x, y, ((Math.floor(y / 6) + Math.floor((x + (Math.floor(y / 6) % 2) * 4) / 8)) % 3 === 0) ? dk(stone, 0.88) : stone);
      else if (inner) P.set(x, y, 0x0a0810);
    }
  }
  // Steps descending into the dark
  for (let i = 0; i < 6; i++) {
    const y = 40 + i * 4, w = 17 - i * 2;
    P.row(y, 28 - w, 28 + w, blendDark(0x8a8296, i / 6));
    P.row(y + 1, 28 - w, 28 + w, blendDark(0x5a5266, i / 6));
  }
  // Mortar highlights on the arch
  for (let a = Math.PI; a <= Math.PI * 2; a += 0.22) P.set(28 + Math.cos(a) * 22, 26 + Math.sin(a) * 22, dk(stone, 0.6));
  P.outline(0x16101c);
  return P.toCanvas();
}

function blendDark(c: number, t: number): number {
  return dk(c, 1 - t * 0.8);
}

export function spikesSprite(): HTMLCanvasElement {
  const S = new ShadedSprite(48, 22);
  const steel = S.material(ramp(0x9a9aa8, 'metal'));
  const iron = S.material(ramp(0x4a4448, 'metal'));
  S.poly([[2, 17], [46, 17], [46, 21], [2, 21]], iron);
  for (let x = 5; x < 46; x += 6) S.poly([[x - 2.5, 18], [x, 2 + (x % 4)], [x + 2.5, 18]], steel);
  return S.render().toCanvas();
}

export function plinthTop(): HTMLCanvasElement {
  const P = new Pix(16, 16);
  P.rect(0, 0, 16, 16, 0x6a5a74);
  P.rect(1, 1, 14, 14, 0x7a6a86);
  P.row(0, 0, 15, 0xc9a14a);
  P.row(15, 0, 15, 0xc9a14a);
  for (let y = 0; y < 16; y++) {
    P.set(0, y, 0xc9a14a);
    P.set(15, y, 0xc9a14a);
  }
  return P.toCanvas();
}
