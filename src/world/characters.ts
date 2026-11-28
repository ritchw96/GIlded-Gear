import type { Look } from '../game/customers';
import { Pix } from './pixel';
import { ShadedSprite, mixc, ramp, scale, type Ramp } from './shaded';

/**
 * HD-2D style character sprites in a 3/4 view (facing right), 48x72 pixels per frame.
 * Every character is assembled from the layered parts in a Look, so the same code will
 * power the character creator.
 */
export const FW = 48;
export const FH = 72;
export const FRAME_COUNT = 6;
export const ANIMS = { idle: [0, 1], walk: [2, 3, 4, 5] } as const;
/** World units per character pixel: a frame is 1 x 1.5 units. */
export const CHAR_PX = 1 / 48;

interface LegPose { fx: number; lift: number; knee: number }
interface Pose { bob: number; near: LegPose; far: LegPose; swing: number }

const POSES: Pose[] = [
  { bob: 0, near: { fx: 1.5, lift: 0, knee: 0.6 }, far: { fx: -1.5, lift: 0, knee: 0.4 }, swing: 0 },
  { bob: 1, near: { fx: 1.5, lift: 0, knee: 1.1 }, far: { fx: -1.5, lift: 0, knee: 0.9 }, swing: 0 },
  { bob: 0, near: { fx: 6, lift: 0, knee: 1 }, far: { fx: -6, lift: 0, knee: 0 }, swing: 1 },
  { bob: -1, near: { fx: 0.5, lift: 0, knee: 1 }, far: { fx: -1, lift: 3.5, knee: 3 }, swing: 0 },
  { bob: 0, near: { fx: -6, lift: 0, knee: 0 }, far: { fx: 6, lift: 0, knee: 1 }, swing: -1 },
  { bob: -1, near: { fx: -1, lift: 3.5, knee: 3 }, far: { fx: 0.5, lift: 0, knee: 1 }, swing: 0 },
];

interface Proportions { head: number; hip: number; sw: number }
const BODY: Record<Look['species'], Proportions> = {
  human: { head: 22, hip: 54, sw: 1 },
  elf: { head: 21, hip: 54, sw: 0.88 },
  dwarf: { head: 29, hip: 58, sw: 1.25 },
  goblin: { head: 26, hip: 56, sw: 0.88 },
  automaton: { head: 22, hip: 54, sw: 1.05 },
};

const CX = 24.5;
const GROUND = 69;

export function characterSheet(look: Look): HTMLCanvasElement {
  const sheet = new Pix(FW * FRAME_COUNT, FH);
  POSES.forEach((pose, i) => drawCharacter(look, pose).blit(sheet, i * FW, 0));
  return sheet.toCanvas();
}

/** A single standing frame, handy for portraits and the character creator preview. */
export function characterPortrait(look: Look): HTMLCanvasElement {
  return drawCharacter(look, POSES[0]).toCanvas();
}

function coatColor(L: Look): number {
  if (L.outfit === 'aviator') return mixc(L.coat, 0x7a4a26, 0.6);
  return L.coat;
}

function drawCharacter(L: Look, pose: Pose): Pix {
  const S = new ShadedSprite(FW, FH);
  const auto = L.species === 'automaton';
  const B = BODY[L.species];
  const b = pose.bob;
  const H = B.head + b;               // head centre
  const sh = B.head + 13.5 + b;       // shoulder line
  const chest = sh + 5;
  const hip = B.hip + b;
  const waist = hip - 5;
  const sw = B.sw;

  // Materials
  const skinR: Ramp = auto ? ramp(0xc8963a, 'metal') : ramp(L.skin, 'skin');
  const skin = S.material(skinR);
  const hair = S.material(ramp(L.hair, 'hair'));
  const coat = S.material(ramp(coatColor(L)));
  const trim = S.material(ramp(L.trim));
  const pants = S.material(ramp(0x3e3446));
  const boots = S.material(ramp(0x553220));
  const gold = S.material(ramp(0xd8a845, 'metal'));
  const steel = S.material(ramp(0x9aa3ad, 'metal'));
  const iron = S.material(ramp(0x4a4642, 'metal'));
  const shirt = S.material(ramp(L.outfit === 'apron' ? 0xc8b48e : 0xece2cc));
  const leather = S.material(ramp(0x7a4a28));
  const fur = S.material(ramp(0xe8dcc0));
  const vest = S.material(ramp(mixc(L.trim, 0x2a1a14, 0.45)));
  const hood = S.material(ramp(scale(L.coat, 0.85)));
  const glass = S.material(ramp(0x5ab8c8, 'glow'));
  const robe = L.outfit === 'robe';
  const longHair = !auto && L.species !== 'goblin' && (L.species === 'elf' || L.hairStyle === 2);

  // ---- behind everything: hood back, long hair
  if (L.hat === 'hood') {
    S.ellipse(23.6, H + 1, 11.6, 12.4, hood);
    S.capsule(22.5, H + 8, 9, 23, sh + 2, 9.6, hood, { noEdge: true });
  } else if (longHair) {
    S.capsule(19.5, H, 6.6, 20, H + 21, 5.4, hair);
  }

  // ---- far arm (in shadow behind the body)
  // In a 3/4 view facing right the far limbs sit to the right, partly hidden by the chest.
  arm(S, L, pose, CX + 4.4 * sw, sh + 1.5, false, coat, skin);

  // ---- coat tails behind the legs
  if (L.outfit === 'frock') S.poly([[CX - 8 * sw, waist - 2], [CX + 6 * sw, waist - 2], [CX + 5 * sw, hip + 8], [CX - 9 * sw, hip + 10]], coat, { bias: -0.15 });

  // ---- legs
  leg(S, CX + 2.4 * sw, hip, pose.far, false, pants, boots);
  leg(S, CX - 2.2 * sw, hip, pose.near, true, pants, boots);
  S.ellipse(CX, hip, 7 * sw, 3.4, pants, { noEdge: true });
  if (robe) S.poly([[CX - 7.6 * sw, waist - 1], [CX + 7.6 * sw, waist - 1], [CX + 10.5 * sw, GROUND + 0.5], [CX - 9.5 * sw, GROUND + 0.5]], coat);

  // ---- torso
  const torsoMat = L.outfit === 'apron' ? shirt : coat;
  S.ellipse(CX, chest, 8.6 * sw, 7.8, torsoMat);
  S.ellipse(CX, waist, 7.4 * sw, 5.6, torsoMat, { noEdge: true });
  S.capsule(25.2, H + 8, 2.7, 25, sh, 2.9, auto ? steel : skin, { bias: -0.3 });
  outfit(S, L, { sh, waist, hip, sw }, { coat, trim, shirt, vest, gold, leather, fur, steel });

  // ---- head
  if (L.species === 'elf') S.capsule(20, H + 1.5, 2.3, 11.5, H - 7.5, 0.6, skin);
  if (L.species === 'goblin') S.capsule(19.5, H + 1, 3.2, 7.5, H - 3, 0.8, skin);

  if (auto) automatonHead(S, L, H, { skin, steel, iron, gold });
  else {
    S.ellipse(25, H, 8.6, 9.6, skin);
    const jaw = L.species === 'dwarf' ? 7.2 : L.species === 'elf' || L.species === 'goblin' ? 5.6 : 6.4;
    S.ellipse(27.6, H + 4.2, jaw, 5.6, skin, { noEdge: true });
    if (L.species !== 'elf' && L.species !== 'goblin') S.ellipse(19.2, H + 2, 2, 2.8, skin);
    face(S, L, H, { skin, hair, gold });
    hairFront(S, L, H, hair, longHair);
  }

  // ---- hats
  hat(S, L, H, { hood, trim, gold, leather, glass, hair });

  // ---- near arm in front
  arm(S, L, pose, CX - 3.8 * sw, sh + 1.5, true, coat, skin);

  if (!auto) faceDots(S, L, H);
  return S.render();
}

function leg(S: ShadedSprite, hx: number, hipY: number, p: LegPose, near: boolean, pants: number, boots: number): void {
  const bias = near ? 0 : -0.35;
  const fy = GROUND - p.lift;
  const fx = hx + p.fx;
  const kx = (hx + fx) / 2 + p.knee, ky = (hipY + fy) / 2 - p.lift * 0.3;
  S.capsule(hx, hipY, 3.3, kx, ky, 2.8, pants, { bias });
  S.capsule(kx, ky, 2.7, fx, fy - 4, 2.4, pants, { bias });
  S.capsule(fx, fy - 4.5, 2.6, fx, fy - 1, 2.5, boots, { bias });
  S.ellipse(fx + 1.8, fy - 0.6, 3.9, 2.1, boots, { bias });
}

function arm(S: ShadedSprite, L: Look, pose: Pose, sx: number, sy: number, near: boolean, coat: number, skin: number): void {
  const bias = near ? 0.05 : -0.45;
  const sw = near ? pose.swing : -pose.swing;
  const ex = sx + (near ? 0.6 : 0.4) + sw * 1.6, ey = sy + 7;
  const hx = sx + (near ? 1.4 : 0.8) + sw * 3.8, hy = sy + 13;
  const sleeve = L.outfit === 'apron' ? S.material(ramp(0xc8b48e)) : coat;
  S.capsule(sx, sy, 3.1, ex, ey, 2.6, sleeve, { bias });
  if (L.outfit === 'apron') {
    S.capsule(ex, ey, 2.4, hx, hy - 1, 2, skin, { bias });
  } else if (L.outfit === 'robe') {
    S.capsule(ex, ey, 2.6, hx, hy - 1.5, 3.5, sleeve, { bias });
  } else {
    S.capsule(ex, ey, 2.6, hx, hy - 1.5, 2.3, sleeve, { bias });
  }
  S.ellipse(hx + 0.4, hy, 2.2, 2.4, skin, { bias });
}

interface OutfitMats { coat: number; trim: number; shirt: number; vest: number; gold: number; leather: number; fur: number; steel: number }

function outfit(S: ShadedSprite, L: Look, d: { sh: number; waist: number; hip: number; sw: number }, m: OutfitMats): void {
  const { sh, waist, hip } = d;
  switch (L.outfit) {
    case 'frock':
      S.poly([[26.2, sh - 1.5], [32.8, sh - 2], [30, sh + 8]], m.shirt, { inherit: true, bias: 0.3 });
      S.poly([[27.4, sh + 7], [33, sh + 5], [32.6, waist + 4], [27.6, waist + 5]], m.vest, { inherit: true });
      S.ellipse(30.4, sh + 1, 2.4, 2, m.trim);
      S.poly([[29.5, sh + 2.4], [31.3, sh + 2.4], [30.6, sh + 7]], m.trim, { inherit: true, bias: 0.2 });
      S.poly([[25.4, sh - 1.5], [27.6, sh - 1.5], [28.4, sh + 9], [26.6, waist + 3]], m.coat, { inherit: true, bias: 0.25 });
      for (const y of [sh + 9.5, sh + 12.5, sh + 15.5]) S.dot(30.6, y, 0xf6d070);
      S.dot(31.6, sh + 11.5, 0xe8c050);
      S.dot(32.6, sh + 12, 0xe8c050);
      S.dot(21.5, sh + 5, scale(L.trim, 1.3));
      S.dot(22.5, sh + 4.5, scale(L.trim, 1.3));
      break;
    case 'aviator':
      S.poly([[27, waist + 1], [33, waist], [33, waist + 2.4], [27, waist + 3.2]], m.leather, { inherit: true, bias: -0.35 });
      S.dot(31, waist + 1.5, 0xf6d070);
      for (let i = 0; i <= 6; i++) S.ellipse(19.5 + i * 2, sh - 0.5 + Math.abs(3 - i) * 0.3, 2.3, 2, m.fur, { noEdge: i > 0 });
      S.ellipse(28.8, sh + 0.5, 4.4, 1.8, m.trim);
      S.capsule(31.4, sh + 1.5, 2.2, 33.4, sh + 11, 1.4, m.trim);
      break;
    case 'robe':
      S.ellipse(25, sh - 1, 6.4, 2.4, m.trim);
      S.poly([[29.8, sh], [32.4, sh - 0.5], [35.4, GROUND + 0.5], [32.6, GROUND + 0.5]], m.trim, { inherit: true, bias: 0.1 });
      S.poly([[18, GROUND - 1.5], [36, GROUND - 1.5], [36, GROUND + 0.5], [18, GROUND + 0.5]], m.trim, { inherit: true });
      S.dot(30.8, sh + 7, 0xd8f8ff);
      S.dot(30.8, sh + 6, 0x60e0ff);
      S.dot(30.8, sh + 8, 0x2a90c0);
      for (const [x, y] of [[29, sh + 3], [29.8, sh + 5]]) S.dot(x, y, 0xe8c050);
      break;
    case 'apron':
      S.ellipse(28.4, sh - 0.4, 4.2, 2, m.trim);
      S.poly([[25.6, sh + 6], [33.2, sh + 5], [34, hip + 7], [24.6, hip + 8]], m.leather);
      S.capsule(26.6, sh + 6, 0.9, 25.4, sh - 1, 0.9, m.leather, { bias: -0.3 });
      S.poly([[27, sh + 11], [32, sh + 10.5], [32, sh + 14.5], [27, sh + 15]], m.leather, { inherit: true, bias: -0.25 });
      S.dot(28.5, sh + 9.5, 0xb8c2cc);
      S.dot(28.5, sh + 8.5, 0xb8c2cc);
      S.dot(30.5, sh + 9.5, 0xc0402a);
      break;
  }
}

function face(S: ShadedSprite, L: Look, H: number, m: { skin: number; hair: number; gold: number }): void {
  // Nose
  if (L.species === 'goblin') S.capsule(32.4, H + 2, 1.9, 37.4, H + 5.8, 0.7, m.skin, { bias: 0.15 });
  else if (L.species === 'dwarf') S.ellipse(33, H + 3.6, 2.7, 2.5, S.material(ramp(mixc(L.skin, 0xd06050, 0.3), 'skin')));
  else S.ellipse(33.2, H + 3.2, 1.4, 1.9, m.skin, { bias: 0.2, noEdge: true });

  // Beard
  if (L.beard) {
    if (L.species === 'dwarf') {
      S.ellipse(28.4, H + 11, 7.8, 11.5, m.hair, { clip: (_x, y) => y >= H + 3 });
      S.capsule(30.4, H + 17, 1.7, 30.8, H + 25, 1.2, m.hair);
      S.ellipse(30.6, H + 21, 2, 1.1, m.gold);
    } else {
      S.ellipse(28.4, H + 6.6, 6.2, 4.6, m.hair, { clip: (_x, y) => y >= H + 3.5 });
    }
  }
  if (L.mustache) {
    S.ellipse(31.6, H + 5.4, 3.3, 1.3, m.hair);
    S.capsule(34.4, H + 5.2, 0.8, 35.6, H + 3.4, 0.6, m.hair, { noEdge: true });
  }
}

function hairFront(S: ShadedSprite, L: Look, H: number, hair: number, longHair: boolean): void {
  const covered = L.hat === 'top' || L.hat === 'bowler' || L.hat === 'cap' || L.hat === 'hood';
  if (L.species === 'goblin') {
    if (!covered) for (const [x, tx] of [[22, 20], [25, 25], [28, 30]]) S.capsule(x, H - 8, 1.4, tx, H - 13, 0.5, hair);
    return;
  }
  if (covered) {
    if (L.hat !== 'hood') {
      // A band of hair around the back of the head, under the hat
      S.ellipse(25, H - 1, 9.2, 8, hair, { clip: (x, y) => x <= 21 && y >= H - 6 && y <= H + 5 });
      S.ellipse(21.4, H + 3.2, 1.2, 2.6, hair, { noEdge: true });
      strands(S, L.hair, H, true);
    }
    return;
  }
  const style = longHair ? 2 : L.hairStyle;
  if (style === 1) {
    S.ellipse(23.6, H - 3.6, 10.2, 7.8, hair, { clip: (x, y) => y <= H + 0.5 && !(x >= 30 && y >= H - 4) });
    S.ellipse(18, H + 3, 4, 6.5, hair, { noEdge: true });
    S.ellipse(28.6, H - 7.6, 4.8, 3.2, hair, { bias: 0.15 });
  } else {
    S.ellipse(24.2, H - 2.8, 9.8, 7.6, hair, { clip: (x, y) => y <= H + 1 && !(x >= 28 && y >= H - 3) });
    S.ellipse(18.6, H + 2, 3.4, 5.2, hair, { noEdge: true });
    if (style === 2) {
      S.ellipse(29.2, H - 4.6, 4.8, 2.8, hair, { bias: 0.1 });
      S.capsule(20.6, H + 1, 2.2, 21, H + 13, 1.6, hair);
    } else {
      S.ellipse(27.6, H - 4, 3.4, 3, hair, { bias: 0.1 });
      S.ellipse(30.6, H - 3, 2.8, 2.6, hair, { bias: 0.15 });
      S.ellipse(32.4, H - 1, 1.6, 2.2, hair, { bias: 0.2 });
    }
  }
  strands(S, L.hair, H, false);
}

/** Highlight streaks and dark partings so hair reads as hair, not a helmet. */
function strands(S: ShadedSprite, hairCol: number, H: number, underHat: boolean): void {
  const hi = mixc(hairCol, 0xfff4dc, 0.45), dark = scale(hairCol, 0.5);
  if (underHat) {
    S.dot(19, H - 2, hi);
    S.dot(19, H + 1, dark);
    S.dot(20, H + 3, dark);
    return;
  }
  for (const [x, y] of [[21, H - 8], [22, H - 8], [23, H - 9], [25, H - 9], [26, H - 9]]) S.dot(x, y, hi);
  for (const [x, y] of [[18, H - 4], [19, H - 2], [20, H], [26.5, H - 5], [29.5, H - 4]]) S.dot(x, y, dark);
  S.dot(18, H - 5, hi);
}

function faceDots(S: ShadedSprite, L: Look, H: number): void {
  const E = H + 1;
  const lash = 0x1e1218;
  const iris = L.species === 'goblin' ? 0xd8c040 : L.eyes;
  const irisD = scale(iris, 0.55);
  if (L.shifty) {
    for (const x of [28.5, 29.5, 30.5, 31.5]) S.dot(x, E, lash);
    S.dot(29.5, E + 1, irisD);
    S.dot(30.5, E + 1, iris);
    S.dot(25, E, lash);
    S.dot(25, E + 1, irisD);
  } else {
    for (const x of [28.5, 29.5, 30.5]) S.dot(x, E - 1, lash);
    S.dot(31.5, E - 2, lash);
    S.dot(29, E, 0xfaf6ee);
    S.dot(30, E, iris);
    S.dot(29, E + 1, irisD);
    S.dot(30, E + 1, irisD);
    S.dot(25, E - 1, lash);
    S.dot(25, E, iris);
    S.dot(25, E + 1, irisD);
  }
  const brow = scale(L.hair, 0.55);
  const by = E - 3 - (L.species === 'elf' ? 0.5 : 0);
  for (const x of [28, 29, 30]) S.dot(x, by + (L.shifty ? 0.6 : 0), brow);
  S.dot(31, by - (L.species === 'elf' ? 1 : 0.4), brow);
  S.dot(24.6, by, brow);
  if (L.species === 'dwarf') for (const x of [28, 29, 30, 31]) S.dot(x, by - 1, brow);
  // Mouth and blush
  const lip = mixc(L.skin, 0x7a2028, 0.5);
  S.dot(30, H + 6.6, lip);
  S.dot(31, H + 6.6, lip);
  S.dot(32, H + (L.shifty ? 5.6 : 6.2), lip);
  if (L.species === 'goblin') S.dot(31, H + 7.6, 0xf4ecd0);
  if (L.species !== 'goblin') S.dot(31.5, H + 4.2, mixc(L.skin, 0xe05050, 0.35));
  if (L.monocle) {
    for (const [x, y] of [[28, E - 2], [31, E - 2], [32, E], [32, E + 1], [28, E + 2], [31, E + 2], [29, E - 2.6], [30, E + 2.6]]) S.dot(x, y, 0xf0c050);
    for (let i = 0; i < 5; i++) S.dot(32 + i * 0.4, E + 3 + i * 1.6, 0xd8a840);
  }
}

function automatonHead(S: ShadedSprite, L: Look, H: number, m: { skin: number; steel: number; iron: number; gold: number }): void {
  S.ellipse(18.8, H + 1.5, 2.5, 2.6, m.steel);
  S.ellipse(25, H, 9, 9.8, m.skin);
  S.ellipse(28.6, H + 2.4, 5.8, 6.8, m.iron, { clip: (x) => x >= 23 });
  const glow = 0xf0ffff, eye = L.eyes;
  for (const [x, c] of [[29, eye], [30, glow], [31, eye], [25.6, eye]] as const) S.dot(x, H + 1, c);
  S.dot(30, H + 0, mixc(eye, 0xffffff, 0.5));
  for (const x of [28, 29, 30, 31]) S.dot(x, H + 6, 0x141010);
  for (const x of [28.5, 30.5]) S.dot(x, H + 7, 0x141010);
  for (const x of [19.5, 21.5, 23.5]) S.dot(x, H - 6.4, 0xfff0b0);
  if (L.hat === 'none' || L.hat === 'goggles') {
    S.capsule(22, H - 8.5, 0.7, 20.5, H - 15, 0.6, m.steel);
    S.ellipse(20.4, H - 16, 1.8, 1.8, S.material(ramp(eye, 'glow')));
  }
}

function hat(S: ShadedSprite, L: Look, H: number, m: { hood: number; trim: number; gold: number; leather: number; glass: number; hair: number }): void {
  switch (L.hat) {
    case 'top': {
      const silk = S.material(ramp(mixc(L.coat, 0x18121a, 0.72)));
      S.poly([[17.6, H - 20], [31.4, H - 20], [31, H - 8], [18, H - 8]], silk);
      S.ellipse(24.5, H - 20, 6.9, 1.6, silk, { bias: 0.35, noEdge: true });
      S.poly([[17.7, H - 11.5], [31.3, H - 11.5], [31.1, H - 8.6], [17.9, H - 8.6]], m.trim, { inherit: true });
      S.ellipse(25, H - 7.8, 11.6, 2.3, silk, { bias: -0.05 });
      if (L.hairStyle === 1) {
        S.ellipse(27.4, H - 11.2, 1.9, 1.9, m.gold);
        S.ellipse(30.6, H - 11.2, 2.1, 2.1, m.gold);
        S.dot(30.6, H - 11.2, 0x8ae8f0);
        S.dot(27.4, H - 11.2, 0x8ae8f0);
      } else {
        S.ellipse(29.8, H - 10, 1.4, 1.4, m.gold);
      }
      break;
    }
    case 'bowler': {
      const felt = S.material(ramp(mixc(L.coat, 0x3a2414, 0.6)));
      S.ellipse(24.6, H - 5.4, 9.6, 6.6, felt, { clip: (_x, y) => y <= H - 4.4 });
      S.poly([[15, H - 7], [34, H - 7], [34, H - 5.2], [15, H - 5.2]], m.trim, { inherit: true, bias: -0.1 });
      S.ellipse(25, H - 4.4, 11.8, 2, felt, { bias: -0.05 });
      break;
    }
    case 'cap': {
      const tweed = S.material(ramp(mixc(L.coat, 0x8a7a5a, 0.5)));
      S.ellipse(24.2, H - 5, 9.8, 5.4, tweed, { clip: (_x, y) => y <= H - 2.4 });
      S.ellipse(32.8, H - 2.8, 5.2, 1.7, tweed, { bias: -0.3 });
      S.dot(24, H - 10, mixc(L.coat, 0xffffff, 0.3));
      break;
    }
    case 'goggles': {
      S.poly([[15.5, H - 6], [34.5, H - 7], [34.5, H - 4], [15.5, H - 3]], m.leather, {
        clip: (x, y) => ((x + 0.5 - 25) / 9.4) ** 2 + ((y + 0.5 - H) / 10.4) ** 2 <= 1,
      });
      S.ellipse(25.8, H - 4.6, 2.6, 2.6, m.gold);
      S.ellipse(25.8, H - 4.6, 1.5, 1.5, m.glass, { noEdge: true });
      S.ellipse(30.6, H - 5, 3.3, 3.3, m.gold);
      S.ellipse(30.6, H - 5, 2.1, 2.1, m.glass, { noEdge: true });
      S.dot(30, H - 6, 0xffffff);
      break;
    }
    case 'hood':
      S.ellipse(23.6, H + 0.5, 11.6, 12.2, m.hood, {
        clip: (x, y) => ((x + 0.5 - 27.4) / 8.6) ** 2 + ((y + 0.5 - H - 2.5) / 10) ** 2 > 1,
      });
      S.ellipse(23.6, H - 9.5, 7, 2, m.trim, { inherit: true });
      break;
    case 'none':
      break;
  }
}
