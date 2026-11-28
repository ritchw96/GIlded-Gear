import Phaser from 'phaser';
import { seeded } from '../game/rng';

/**
 * Painted-art toolkit. Art is drawn with the browser's Canvas 2D API (gradients, shadows,
 * blending) into textures at RES x resolution, then shown at 1/RES scale.
 */
export type Ctx = CanvasRenderingContext2D;
export const RES = 2;
export const TAU = Math.PI * 2;

export function makeTexture(scene: Phaser.Scene, key: string, w: number, h: number, draw: (ctx: Ctx) => void): string {
  const tm = scene.textures;
  if (tm.exists(key)) tm.remove(key);
  const tex = tm.createCanvas(key, Math.ceil(w * RES), Math.ceil(h * RES));
  if (!tex) return key;
  const ctx = tex.getContext();
  ctx.save();
  ctx.scale(RES, RES);
  draw(ctx);
  ctx.restore();
  tex.refresh();
  return key;
}

export function ensureTexture(scene: Phaser.Scene, key: string, w: number, h: number, draw: (ctx: Ctx) => void): string {
  return scene.textures.exists(key) ? key : makeTexture(scene, key, w, h, draw);
}

/** Adds a painted texture at its natural (layout) size. */
export function art(scene: Phaser.Scene, x: number, y: number, key: string, ox = 0.5, oy = 0.5): Phaser.GameObjects.Image {
  return scene.add.image(x, y, key).setOrigin(ox, oy).setScale(1 / RES);
}

// ---------- colour ----------

export function rgbOf(c: number): [number, number, number] {
  return [(c >> 16) & 255, (c >> 8) & 255, c & 255];
}

export function css(c: number, a = 1): string {
  const [r, g, b] = rgbOf(c);
  return `rgba(${r},${g},${b},${a})`;
}

export function shade(c: number, f: number): number {
  const [r, g, b] = rgbOf(c).map((v) => Math.max(0, Math.min(255, Math.round(v * f))));
  return (r << 16) | (g << 8) | b;
}

export function mix(a: number, b: number, t: number): number {
  const A = rgbOf(a), B = rgbOf(b);
  const ch = (i: number) => Math.round(A[i] * (1 - t) + B[i] * t);
  return (ch(0) << 16) | (ch(1) << 8) | ch(2);
}

type Stops = [number, string][];

export function linear(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, stops: Stops): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

export function radial(ctx: Ctx, x: number, y: number, r: number, stops: Stops, fx = x, fy = y, r0 = 0): CanvasGradient {
  const g = ctx.createRadialGradient(fx, fy, r0, x, y, r);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

// ---------- metals ----------

export type Metal = 'brass' | 'bronze' | 'copper' | 'steel' | 'iron' | 'gold' | 'dull';

const METALS: Record<Metal, string[]> = {
  brass: ['#4a3210', '#a87b2a', '#f3d585', '#d8a845', '#8f6420', '#3e2a0c'],
  bronze: ['#2e1e0c', '#6e4c1e', '#b88a48', '#8e6630', '#553a16', '#22160a'],
  copper: ['#4a1f0e', '#a5552e', '#f0a77a', '#c56e3e', '#7a3a1a', '#3a1a0a'],
  steel: ['#3a4048', '#8a949e', '#eef3f8', '#aab4be', '#5c646e', '#2a2f35'],
  iron: ['#141312', '#36332f', '#6a655e', '#45403b', '#25221f', '#0e0d0c'],
  gold: ['#5a3a00', '#c89a20', '#fff0a0', '#e8b830', '#9a6a10', '#4a2a00'],
  dull: ['#3a3618', '#76703a', '#aca468', '#8e8644', '#56522a', '#2a2810'],
};

export function metalStops(kind: Metal): Stops {
  const m = METALS[kind];
  return [[0, m[0]], [0.2, m[1]], [0.42, m[2]], [0.55, m[3]], [0.8, m[4]], [1, m[5]]];
}

export function metal(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, kind: Metal): CanvasGradient {
  return linear(ctx, x0, y0, x1, y1, metalStops(kind));
}

/** A shaded ball, lit from the upper left. */
export function sphere(ctx: Ctx, x: number, y: number, r: number, base: number, shine = 1): void {
  ctx.fillStyle = radial(ctx, x, y, r, [
    [0, css(mix(base, 0xffffff, 0.6 * shine))],
    [0.35, css(base)],
    [1, css(shade(base, 0.35))],
  ], x - r * 0.35, y - r * 0.4, r * 0.05);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

export function rivet(ctx: Ctx, x: number, y: number, r = 2.5, kind: Metal = 'brass'): void {
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.arc(x + r * 0.3, y + r * 0.4, r, 0, TAU);
  ctx.fill();
  const base = kind === 'iron' ? 0x5a5550 : kind === 'copper' ? 0xc56e3e : kind === 'steel' ? 0xaab4be : 0xd8a845;
  sphere(ctx, x, y, r, base);
}

// ---------- glow, grain, wood ----------

export function glow(ctx: Ctx, x: number, y: number, r: number, color: number, a = 1): void {
  ctx.fillStyle = radial(ctx, x, y, r, [[0, css(color, a)], [0.35, css(color, a * 0.4)], [1, css(color, 0)]]);
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

let noiseTile: HTMLCanvasElement | null = null;
function noise(): HTMLCanvasElement {
  if (!noiseTile) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d')!;
    const d = x.createImageData(128, 128);
    for (let i = 0; i < 128 * 128; i++) {
      const v = Math.random() < 0.5 ? 0 : 255;
      d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v;
      d.data[i * 4 + 3] = Math.floor(Math.random() * 255);
    }
    x.putImageData(d, 0, 0);
    noiseTile = c;
  }
  return noiseTile;
}

/** Fine speckle over whatever is already drawn in the rectangle. */
export function grain(ctx: Ctx, x: number, y: number, w: number, h: number, alpha = 0.08): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = ctx.createPattern(noise(), 'repeat')!;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

/** Paints over existing pixels only (lighting passes). */
export function atop(ctx: Ctx, fill: string | CanvasGradient, x: number, y: number, w: number, h: number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

export function wood(ctx: Ctx, x: number, y: number, w: number, h: number, base: number, seed: number, vertical = false): void {
  const r = seeded(seed);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = css(base);
  ctx.fillRect(x, y, w, h);
  const along = vertical ? h : w;
  const across = vertical ? w : h;
  const lines = Math.max(6, Math.floor((along * across) / 500));
  for (let i = 0; i < lines; i++) {
    const off = r() * across;
    const amp = 0.6 + r() * 2.5;
    const freq = 0.01 + r() * 0.03;
    const phase = r() * TAU;
    ctx.strokeStyle = css(shade(base, r() < 0.55 ? 0.7 : 1.25), 0.1 + r() * 0.18);
    ctx.lineWidth = 0.5 + r() * 1.4;
    ctx.beginPath();
    for (let t = 0; t <= along; t += 12) {
      const d = off + Math.sin(t * freq + phase) * amp;
      const px = vertical ? x + d : x + t;
      const py = vertical ? y + t : y + d;
      if (t === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.restore();
  grain(ctx, x, y, w, h, 0.07);
}

// ---------- shapes ----------

export function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function gearPath(ctx: Ctx, cx: number, cy: number, r: number, teeth: number, depth = 0.14, hole = 0.16): void {
  const inner = r * (1 - depth);
  const step = TAU / teeth;
  ctx.beginPath();
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    const pts: [number, number][] = [[inner, a], [r, a + step * 0.2], [r, a + step * 0.42], [inner, a + step * 0.62]];
    pts.forEach(([rad, ang], j) => {
      const px = cx + Math.cos(ang) * rad, py = cy + Math.sin(ang) * rad;
      if (i === 0 && j === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
  }
  ctx.closePath();
  if (hole > 0) {
    ctx.moveTo(cx + r * hole, cy);
    ctx.arc(cx, cy, r * hole, 0, TAU, true);
  }
}

/** A metal gear with spoke windows cut out and bevelled rims. */
export function drawGear(ctx: Ctx, cx: number, cy: number, r: number, teeth: number, kind: Metal, spokes = 5): void {
  ctx.save();
  gearPath(ctx, cx, cy, r, teeth);
  ctx.fillStyle = metal(ctx, cx - r, cy - r, cx + r, cy + r, kind);
  ctx.fill('evenodd');
  if (spokes > 0 && r > 18) {
    ctx.globalCompositeOperation = 'destination-out';
    const r0 = r * 0.3, r1 = r * 0.64;
    for (let i = 0; i < spokes; i++) {
      const a0 = (i / spokes) * TAU + 0.12, a1 = ((i + 1) / spokes) * TAU - 0.12;
      ctx.beginPath();
      ctx.arc(cx, cy, r1, a0, a1);
      ctx.arc(cx, cy, r0, a1 - 0.05, a0 + 0.05, true);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    // Bevel the spoke windows
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx, cy, r1, 0, TAU);
    ctx.stroke();
  }
  // Rims and hub
  ctx.strokeStyle = 'rgba(255,240,200,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.8, Math.PI * 1.0, Math.PI * 1.6);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.8, Math.PI * 0.05, Math.PI * 0.7);
  ctx.stroke();
  ctx.fillStyle = metal(ctx, cx - r * 0.3, cy - r * 0.3, cx + r * 0.3, cy + r * 0.3, kind);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.3, 0, TAU);
  ctx.arc(cx, cy, r * 0.14, 0, TAU, true);
  ctx.fill('evenodd');
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.3, 0, TAU);
  ctx.stroke();
  ctx.restore();
}

/**
 * Rim light: tints the edge of everything drawn so far on the side facing a light.
 * dx/dy point from the light toward the figure (dx > 0 lights the right-hand edges).
 */
export function rimLight(ctx: Ctx, dx: number, dy: number, color: string, alpha: number): void {
  const src = ctx.canvas;
  const t = document.createElement('canvas');
  t.width = src.width;
  t.height = src.height;
  const tc = t.getContext('2d')!;
  tc.drawImage(src, 0, 0);
  tc.globalCompositeOperation = 'source-in';
  tc.fillStyle = color;
  tc.fillRect(0, 0, t.width, t.height);
  tc.globalCompositeOperation = 'destination-out';
  tc.drawImage(src, -dx * RES, -dy * RES);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = 'source-atop';
  ctx.filter = 'blur(1.5px)';
  ctx.drawImage(t, 0, 0);
  ctx.restore();
}

/** A four-pointed sparkle. */
export function sparkle(ctx: Ctx, x: number, y: number, r: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
}

/** Brass filigree scroll: an S-curl. */
export function curl(ctx: Ctx, x: number, y: number, s: number, flipX = 1, flipY = 1): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flipX * s, flipY * s);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(10, -2, 18, 4, 16, 12);
  ctx.bezierCurveTo(14, 18, 6, 17, 7, 11);
  ctx.bezierCurveTo(8, 7, 12, 8, 12, 11);
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-2, 10, 4, 18, 12, 22);
  ctx.restore();
  ctx.stroke();
}
