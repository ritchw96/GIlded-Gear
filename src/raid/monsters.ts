import { Pix } from '../world/pixel';
import { ShadedSprite, ramp } from '../world/shaded';

export type MonsterKind = 'cogling' | 'gremlin' | 'wisp' | 'golem' | 'behemoth';

export interface MonsterSheet {
  canvas: HTMLCanvasElement;
  fw: number;
  fh: number;
  frames: number;
}

/** Two-frame walk cycles for each monster, facing right, shaded like the rest of the HD-2D cast. */
export function monsterSheet(kind: MonsterKind): MonsterSheet {
  const [fw, fh] = SIZE[kind];
  const sheet = new Pix(fw * 2, fh);
  for (let f = 0; f < 2; f++) DRAW[kind](f).blit(sheet, f * fw, 0);
  return { canvas: sheet.toCanvas(), fw, fh, frames: 2 };
}

const SIZE: Record<MonsterKind, [number, number]> = {
  cogling: [32, 28],
  gremlin: [32, 40],
  wisp: [32, 40],
  golem: [48, 56],
  behemoth: [96, 96],
};

const DRAW: Record<MonsterKind, (f: number) => Pix> = {
  cogling(f) {
    const S = new ShadedSprite(32, 28);
    const brass = S.material(ramp(0xc8963a, 'metal'));
    const iron = S.material(ramp(0x5a5248, 'metal'));
    const b = f ? -1 : 0;
    for (const [x, d] of [[9, 1], [15, -1], [21, 1]]) {
      const swing = (f ? 1 : -1) * d * 2;
      S.capsule(x, 18 + b, 1, x + swing - 2, 26, 0.8, iron, { bias: -0.3 });
    }
    S.ellipse(15, 16 + b, 10, 7.5, brass);
    S.ellipse(15, 12 + b, 7, 3.5, brass, { bias: 0.25, noEdge: true });
    S.ellipse(24.5, 17 + b, 4.6, 4, iron);
    for (const [x, d] of [[12, -1], [18, 1]]) {
      const swing = (f ? 1 : -1) * d * 2;
      S.capsule(x, 19 + b, 1.1, x + swing + 2, 26.5, 0.9, iron);
    }
    S.ellipse(11, 10 + b, 3.2, 3.2, iron);
    S.dot(11, 10 + b, 0x1a1410);
    S.capsule(26, 13 + b, 0.5, 29, 8 + b, 0.5, iron);
    S.dot(26.5, 16.5 + b, 0xff6040);
    S.dot(27.5, 16.5 + b, 0xffd0a0);
    return S.render();
  },
  gremlin(f) {
    const S = new ShadedSprite(32, 40);
    const skin = S.material(ramp(0x6a9a48, 'skin'));
    const cloth = S.material(ramp(0x6a4a2a));
    const b = f ? -1 : 0;
    S.capsule(14, 31, 2, f ? 10 : 18, 38, 1.8, skin, { bias: -0.3 });
    S.capsule(17, 31, 2, f ? 21 : 13, 38, 1.8, skin);
    S.capsule(11, 22 + b, 1.6, 6, 27 + b, 1.2, skin, { bias: -0.4 });
    S.ellipse(15.5, 27 + b, 6.5, 6.5, skin);
    S.poly([[10, 29 + b], [21, 29 + b], [22, 33], [9, 33]], cloth);
    S.capsule(12, 13 + b, 2.6, 2, 7 + b, 0.6, skin);
    S.ellipse(18, 15 + b, 7.5, 7, skin);
    S.capsule(24, 15 + b, 1.6, 28.5, 18 + b, 0.6, skin, { bias: 0.2 });
    S.capsule(20, 22 + b, 1.6, 26, 25 + b, 1.2, skin);
    for (const [x, y] of [[26.5, 26], [27, 24.5]]) S.dot(x, y + b, 0xf0ead0);
    S.dot(20, 13 + b, 0xffe040);
    S.dot(23, 13 + b, 0xffe040);
    S.dot(21, 12 + b, 0x1a1008);
    S.dot(24, 12 + b, 0x1a1008);
    for (const x of [19, 20, 21, 22, 23]) S.dot(x, 18 + b, x % 2 ? 0xf4ecd0 : 0x2a1408);
    return S.render(0xff9060);
  },
  wisp(f) {
    const S = new ShadedSprite(32, 40);
    const glow = S.material(ramp(0x60d8f0, 'glow'));
    const core = S.material(ramp(0xc8f8ff, 'glow'));
    const b = f ? -1.5 : 0;
    S.capsule(15, 24 + b, 5.5, 8 + (f ? 2 : -1), 38, 0.6, glow, { bias: -0.1 });
    S.ellipse(16, 17 + b, 8.5, 9, glow);
    S.ellipse(15, 15 + b, 4.5, 5, core, { noEdge: true, bias: 0.3 });
    S.dot(19, 15 + b, 0x0a2030);
    S.dot(22, 15 + b, 0x0a2030);
    S.dot(20.5, 19 + b, 0x0a2030);
    return S.render(0xa0f0ff);
  },
  golem(f) {
    const S = new ShadedSprite(48, 56);
    const rust = S.material(ramp(0x8a5a3a, 'metal'));
    const iron = S.material(ramp(0x5a4e44, 'metal'));
    const moss = S.material(ramp(0x4a6a32));
    const core = S.material(ramp(0xff8a3a, 'glow'));
    const b = f ? -1 : 0;
    S.capsule(18, 40, 4.5, f ? 14 : 20, 53, 4.2, iron, { bias: -0.35 });
    S.capsule(28, 40, 4.5, f ? 30 : 24, 53, 4.2, iron);
    S.capsule(14, 24 + b, 4.5, 10, 40 + b, 5, rust, { bias: -0.45 });
    S.ellipse(9.5, 42 + b, 5, 4.4, iron, { bias: -0.45 });
    S.ellipse(23, 30 + b, 14, 13, rust);
    S.ellipse(19, 21 + b, 6, 3, moss, { inherit: true, bias: 0.1 });
    S.ellipse(26, 31 + b, 4.4, 4.4, core);
    S.ellipse(29, 13 + b, 6.5, 5.5, iron);
    S.dot(32, 12 + b, 0xffa040);
    S.dot(33, 12 + b, 0xffe0a0);
    S.capsule(32, 24 + b, 5, 37, 40 + b, 5.4, rust);
    S.ellipse(37.5, 43 + b, 5.4, 4.8, iron);
    for (const [x, y] of [[16, 26], [30, 25], [20, 38], [28, 39]]) S.dot(x, y + b, 0xd8b090);
    return S.render(0xffa060);
  },
  behemoth(f) {
    const S = new ShadedSprite(96, 96);
    const brass = S.material(ramp(0xc8963a, 'metal'));
    const iron = S.material(ramp(0x4a4440, 'metal'));
    const core = S.material(ramp(0xff7030, 'glow'));
    const smoke = S.material(ramp(0x2a2622));
    const b = f ? -2 : 0;
    S.capsule(24, 14 + b, 3.5, 22, 4 + b, 3.5, smoke);
    S.capsule(33, 12 + b, 3.5, 32, 2 + b, 3.5, smoke);
    S.capsule(38, 68, 9, f ? 30 : 40, 90, 8, iron, { bias: -0.35 });
    S.capsule(56, 68, 9, f ? 60 : 50, 90, 8, iron);
    S.capsule(26, 40 + b, 8, 18, 70 + b, 9.5, brass, { bias: -0.45 });
    S.ellipse(17, 76 + b, 10, 8.5, iron, { bias: -0.45 });
    S.ellipse(46, 54 + b, 28, 25, brass);
    S.ellipse(46, 42 + b, 22, 9, brass, { bias: 0.25, noEdge: true });
    S.ellipse(50, 58 + b, 10, 10, iron);
    S.ellipse(50, 58 + b, 7.5, 7.5, core);
    for (let i = 0; i < 5; i++) S.dot(44 + i * 3, 50 + b, 0x2a2018);
    S.ellipse(58, 24 + b, 12, 10, brass);
    S.ellipse(64, 26 + b, 7, 6.5, iron, { clip: (x) => x >= 59 });
    S.dot(66, 24 + b, 0xff5020);
    S.dot(67, 24 + b, 0xffe0a0);
    S.dot(68, 24 + b, 0xff5020);
    S.capsule(64, 40 + b, 9, 74, 70 + b, 10, brass);
    S.ellipse(75, 76 + b, 11, 9.5, iron);
    for (const [x, y] of [[30, 48], [60, 40], [40, 70], [56, 72], [70, 52]]) S.dot(x, y + b, 0xfff0b0);
    return S.render(0xffa060);
  },
};
