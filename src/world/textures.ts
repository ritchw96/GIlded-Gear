import * as THREE from 'three';
import { seeded } from '../game/rng';
import { Pix, dk, lt } from './pixel';

/** Wraps a pixel canvas as a crisp, nearest-filtered Three.js texture. */
export function pixelTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeatX !== 1 || repeatY !== 1) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
  }
  return t;
}

function speckle(P: Pix, x0: number, y0: number, w: number, h: number, c: number, n: number, seed: number): void {
  const r = seeded(seed);
  for (let i = 0; i < n; i++) P.set(x0 + Math.floor(r() * w), y0 + Math.floor(r() * h), c);
}

export function floorPlanks(): HTMLCanvasElement {
  const P = new Pix(32, 32);
  const tones = [0x6a3e22, 0x5e361e, 0x744428, 0x643a20];
  for (let row = 0; row < 4; row++) {
    const base = tones[row];
    P.rect(0, row * 8, 32, 8, base);
    P.row(row * 8, 0, 31, lt(base, 0.12));
    P.row(row * 8 + 7, 0, 31, dk(base, 0.6));
    const seam = (row * 13 + 5) % 32;
    for (let y = row * 8; y < row * 8 + 7; y++) P.set(seam, y, dk(base, 0.55));
    speckle(P, 0, row * 8 + 1, 32, 6, dk(base, 0.85), 14, row + 1);
    speckle(P, 0, row * 8 + 1, 32, 6, lt(base, 0.08), 8, row + 9);
    P.set((seam + 16) % 32, row * 8 + 3, dk(base, 0.7));
  }
  return P.toCanvas();
}

export function wallpaper(): HTMLCanvasElement {
  const P = new Pix(16, 24);
  const base = 0x22362f, motif = 0x31503f, hi = 0x3e6450;
  P.rect(0, 0, 16, 24, base);
  speckle(P, 0, 0, 16, 24, dk(base, 0.9), 12, 3);
  const m = (cx: number, cy: number) => {
    P.set(cx, cy - 4, motif);
    P.row(cy - 3, cx - 1, cx + 1, motif);
    P.row(cy - 2, cx - 2, cx + 2, motif);
    P.row(cy - 1, cx - 2, cx + 2, hi);
    P.row(cy, cx - 1, cx + 1, motif);
    P.set(cx, cy + 1, motif);
    P.set(cx - 3, cy - 3, motif);
    P.set(cx + 3, cy - 3, motif);
    P.set(cx, cy + 3, motif);
  };
  m(8, 7);
  m(0, 19);
  m(16, 19);
  for (let x = 0; x < 16; x += 4) P.set(x, 13, motif);
  return P.toCanvas();
}

export function wainscot(): HTMLCanvasElement {
  const P = new Pix(32, 24);
  const base = 0x4a2414;
  P.rect(0, 0, 32, 24, base);
  P.row(0, 0, 31, 0xc9a14a);
  P.row(1, 0, 31, dk(0xc9a14a, 0.6));
  P.rect(3, 5, 26, 15, dk(base, 0.8));
  P.row(5, 3, 28, dk(base, 0.55));
  P.row(19, 3, 28, lt(base, 0.15));
  for (let y = 5; y < 20; y++) {
    P.set(3, y, dk(base, 0.55));
    P.set(28, y, lt(base, 0.15));
  }
  P.rect(5, 7, 22, 11, lt(base, 0.05));
  speckle(P, 5, 7, 22, 11, dk(base, 0.85), 18, 11);
  P.row(23, 0, 31, dk(base, 0.5));
  return P.toCanvas();
}

export function windowScene(): HTMLCanvasElement {
  const W = 48, H = 72;
  const P = new Pix(W, H);
  const sky = [0x1c1434, 0x2e1e48, 0x4a2a58, 0x7a3a5a, 0xb0504a, 0xd8703e, 0xf0a050, 0xffd080];
  for (let y = 0; y < H; y++) {
    const t = Math.min(0.999, Math.pow(y / (H * 0.8), 1.3));
    const i = Math.floor(t * (sky.length - 1));
    const frac = t * (sky.length - 1) - i;
    for (let x = 0; x < W; x++) {
      const dither = ((x + y) % 2) * 0.5 < frac - 0.25 ? 1 : 0;
      P.set(x, y, sky[Math.min(sky.length - 1, i + dither)]);
    }
  }
  // Sun and glow
  P.circle(24, 50, 6, 0xffe8b0);
  P.circle(24, 50, 4, 0xfff6e0);
  const r = seeded(5);
  for (let i = 0; i < 14; i++) P.set(Math.floor(r() * W), Math.floor(r() * 18), 0xfff0e0);
  // Clouds
  for (const [cx, cy, w] of [[10, 22, 12], [34, 30, 14], [18, 38, 10]]) {
    P.row(cy, cx - w / 2, cx + w / 2, 0x8a4a68);
    P.row(cy + 1, cx - w / 2 + 2, cx + w / 2 + 2, 0xd07a6a);
  }
  // Far city silhouettes
  const far = 0x5c304a;
  let x = 0;
  while (x < W) {
    const bw = 3 + Math.floor(r() * 5), bh = 6 + Math.floor(r() * 14);
    P.rect(x, 56 - bh, bw, bh + 20, far);
    if (r() < 0.4) P.set(x + Math.floor(bw / 2), 55 - bh, far);
    x += bw;
  }
  P.rect(8, 28, 4, 30, far);
  P.set(9, 26, far);
  P.set(10, 26, far);
  P.set(10, 25, far);
  P.rect(9, 32, 2, 2, 0xffe0a0);
  // Near rooftops with lit windows
  const near = 0x2a1622;
  x = 0;
  while (x < W) {
    const bw = 8 + Math.floor(r() * 7), top = 58 + Math.floor(r() * 5);
    for (let k = 0; k < bw; k++) {
      const peak = top - Math.min(k, bw - k);
      for (let y = Math.max(peak, top - 4); y < H; y++) P.set(x + k, y, near);
    }
    if (r() < 0.7) P.rect(x + 2, top - 8, 2, 6, near);
    x += bw;
  }
  for (let i = 0; i < 18; i++) P.set(Math.floor(r() * W), 63 + Math.floor(r() * 8), 0xffc870);
  return P.toCanvas();
}

export function doorTexture(): HTMLCanvasElement {
  const P = new Pix(20, 40);
  const wood = 0x5a2e18;
  P.rect(0, 0, 20, 40, wood);
  for (let x = 0; x < 20; x += 5) for (let y = 0; y < 40; y++) P.set(x, y, dk(wood, 0.7));
  P.rect(3, 4, 14, 14, dk(wood, 0.85));
  P.rect(5, 6, 10, 10, 0xf0b060);
  P.row(11, 5, 14, dk(wood, 0.6));
  for (let y = 6; y < 16; y++) P.set(10, y, dk(wood, 0.6));
  P.rect(3, 22, 14, 14, dk(wood, 0.85));
  P.rect(15, 21, 2, 2, 0xe0b040);
  P.row(0, 0, 19, 0xc9a14a);
  return P.toCanvas();
}

export function counterFront(): HTMLCanvasElement {
  const P = new Pix(32, 30);
  const base = 0x4a1e10;
  P.rect(0, 0, 32, 30, base);
  P.rect(0, 0, 32, 2, 0xd8a845);
  P.row(2, 0, 31, dk(0xd8a845, 0.6));
  P.rect(3, 6, 26, 19, dk(base, 0.8));
  P.rect(5, 8, 22, 15, lt(base, 0.06));
  P.row(6, 3, 28, dk(base, 0.55));
  P.row(24, 3, 28, lt(base, 0.2));
  speckle(P, 5, 8, 22, 15, dk(base, 0.85), 20, 21);
  P.circle(16, 15, 3, 0xd8a845);
  P.set(16, 15, 0xa83a2a);
  for (const [x, y] of [[4, 7], [27, 7], [4, 23], [27, 23]]) P.set(x, y, 0xf0c050);
  P.rect(0, 27, 32, 3, 0x8a6420);
  return P.toCanvas();
}

export function woodTop(base = 0x6a2c16): HTMLCanvasElement {
  const P = new Pix(16, 16);
  P.rect(0, 0, 16, 16, base);
  for (let y = 0; y < 16; y += 4) P.row(y, 0, 15, lt(base, 0.08));
  speckle(P, 0, 0, 16, 16, dk(base, 0.8), 16, 31);
  return P.toCanvas();
}

export function rug(): HTMLCanvasElement {
  const P = new Pix(32, 20);
  const red = 0x7a1e22, gold = 0xc9a14a, dark = 0x3a0c10;
  P.rect(0, 0, 32, 20, red);
  P.rect(1, 1, 30, 18, dark);
  P.rect(2, 2, 28, 16, red);
  for (let x = 3; x < 29; x += 3) {
    P.set(x, 3, gold);
    P.set(x, 16, gold);
  }
  const diamond = (cx: number, cy: number, s: number, c: number) => {
    for (let k = -s; k <= s; k++) P.row(cy + k, cx - (s - Math.abs(k)), cx + (s - Math.abs(k)), c);
  };
  diamond(16, 10, 5, gold);
  diamond(16, 10, 3, dark);
  diamond(16, 10, 1, gold);
  diamond(6, 10, 2, gold);
  diamond(26, 10, 2, gold);
  return P.toCanvas();
}

export function crateTexture(): HTMLCanvasElement {
  const P = new Pix(16, 16);
  const w = 0x8a5a30;
  P.rect(0, 0, 16, 16, w);
  P.rect(0, 0, 16, 2, dk(w, 0.7));
  P.rect(0, 14, 16, 2, dk(w, 0.7));
  P.rect(0, 0, 2, 16, dk(w, 0.7));
  P.rect(14, 0, 2, 16, dk(w, 0.7));
  P.line(2, 2, 13, 13, dk(w, 0.75), 2);
  for (let y = 5; y < 14; y += 4) P.row(y, 2, 13, lt(w, 0.1));
  return P.toCanvas();
}

export function gearTexture(teeth = 12): HTMLCanvasElement {
  const S = 32;
  const P = new Pix(S, S);
  const c = 16, R = 15, r = 12;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = x - c + 0.5, dy = y - c + 0.5;
    const d = Math.hypot(dx, dy);
    const a = Math.atan2(dy, dx);
    const tooth = Math.cos(a * teeth) > 0.2;
    if (d <= r || (d <= R && tooth)) {
      if (d < 3) continue;
      const spokeGap = d > 5 && d < 9.5 && Math.cos(a * 5) < -0.3;
      if (spokeGap) continue;
      const shadeT = (dx - dy) / (2 * R);
      P.set(x, y, shadeT > 0.2 ? 0x8a5e1a : shadeT < -0.3 ? 0xf0d27a : 0xc8963a);
    }
  }
  P.outline(0x2a1a08);
  return P.toCanvas();
}

export function lampTexture(): HTMLCanvasElement {
  const P = new Pix(12, 16);
  P.row(0, 5, 6, 0x8a6420);
  P.row(1, 3, 8, 0xc9a14a);
  P.row(2, 2, 9, 0xd8a845);
  P.circle(5.5, 8, 4.5, 0xffd890);
  P.circle(5.5, 8, 2.5, 0xfff4d8);
  P.row(13, 4, 7, 0xc9a14a);
  P.set(5, 14, 0x8a6420);
  P.set(6, 14, 0x8a6420);
  P.outline(0x2a1a08);
  return P.toCanvas();
}

export function shelfWood(): HTMLCanvasElement {
  return woodTop(0x5a2814);
}

export function velvet(): HTMLCanvasElement {
  const P = new Pix(16, 16);
  P.rect(0, 0, 16, 16, 0x4a1220);
  for (let x = 0; x < 16; x += 4) for (let y = 0; y < 16; y++) P.set(x, y, 0x3c0e1a);
  speckle(P, 0, 0, 16, 16, 0x5a1a2a, 10, 41);
  return P.toCanvas();
}

export function barrelTexture(): HTMLCanvasElement {
  const P = new Pix(16, 16);
  const w = 0x7a4a26;
  P.rect(0, 0, 16, 16, w);
  for (let x = 0; x < 16; x += 3) for (let y = 0; y < 16; y++) P.set(x, y, dk(w, 0.75));
  P.rect(0, 2, 16, 2, 0x5a5a5a);
  P.rect(0, 12, 16, 2, 0x5a5a5a);
  P.row(2, 0, 15, 0x8a8a8a);
  P.row(12, 0, 15, 0x8a8a8a);
  return P.toCanvas();
}
