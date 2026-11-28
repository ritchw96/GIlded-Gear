import { Pix } from './pixel';

/**
 * A tiny volumetric sprite renderer. Body parts are drawn as rounded primitives (ellipsoids,
 * capsules, cylinders). Each pixel gets a surface normal, is lit from the upper left, and the
 * light is quantised into a 5-step colour ramp. The result reads as hand-shaded pixel art:
 * rounded forms, hue-shifted shadows, coloured outlines and inner contour lines between parts.
 */

export type Ramp = [number, number, number, number, number];

const L = (() => {
  const v = [-0.5, -0.72, 0.48];
  const n = Math.hypot(...v);
  return v.map((c) => c / n) as [number, number, number];
})();

const BAYER = [0, 0.5, 0.75, 0.25];

function ch(c: number, s: number): number {
  return (c >> s) & 255;
}

export function mixc(a: number, b: number, t: number): number {
  const m = (s: number) => Math.round(ch(a, s) * (1 - t) + ch(b, s) * t);
  return (m(16) << 16) | (m(8) << 8) | m(0);
}

export function scale(c: number, f: number): number {
  const m = (s: number) => Math.max(0, Math.min(255, Math.round(ch(c, s) * f)));
  return (m(16) << 16) | (m(8) << 8) | m(0);
}

/** Five tones from deep shadow to highlight, with cool shadows and warm lights. */
export function ramp(base: number, kind: 'cloth' | 'skin' | 'metal' | 'hair' | 'glow' = 'cloth'): Ramp {
  if (kind === 'metal') {
    return [mixc(scale(base, 0.32), 0x1a1030, 0.2), scale(base, 0.62), base, mixc(base, 0xfff2c8, 0.4), mixc(base, 0xffffff, 0.75)];
  }
  if (kind === 'glow') return [scale(base, 0.6), scale(base, 0.85), base, mixc(base, 0xffffff, 0.45), 0xffffff];
  const coolDeep = kind === 'skin' ? 0x5a2030 : 0x241838;
  const coolMid = kind === 'skin' ? 0x8a3a40 : 0x3a2c5a;
  return [
    mixc(scale(base, 0.42), coolDeep, 0.35),
    mixc(scale(base, 0.7), coolMid, 0.18),
    base,
    mixc(scale(base, 1.1), 0xfff0d0, kind === 'hair' ? 0.22 : 0.16),
    mixc(base, 0xfff8e8, kind === 'skin' ? 0.42 : 0.5),
  ];
}

interface Opts {
  clip?: (x: number, y: number) => boolean;
  /** Keep the shading of whatever is underneath (for decals like lapels and trims). */
  inherit?: boolean;
  /** Brightness offset. */
  bias?: number;
  /** Skip the inner contour line where this part overlaps others. */
  noEdge?: boolean;
}

export class ShadedSprite {
  private readonly mat: Int16Array;
  private readonly lit: Float32Array;
  private readonly nxs: Float32Array;
  private readonly part: Int16Array;
  private readonly edge: Uint8Array;
  private readonly over: Int32Array;
  private readonly ramps: Ramp[] = [];
  private order = 0;

  constructor(readonly w: number, readonly h: number) {
    const n = w * h;
    this.mat = new Int16Array(n).fill(-1);
    this.lit = new Float32Array(n);
    this.nxs = new Float32Array(n);
    this.part = new Int16Array(n).fill(-1);
    this.edge = new Uint8Array(n);
    this.over = new Int32Array(n).fill(-1);
  }

  material(r: Ramp): number {
    this.ramps.push(r);
    return this.ramps.length - 1;
  }

  private put(x: number, y: number, m: number, nx: number, ny: number, nz: number, o: Opts, id: number): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    if (o.clip && !o.clip(x, y)) return;
    const i = y * this.w + x;
    if (o.inherit) {
      if (this.mat[i] < 0) return;
    } else {
      this.lit[i] = nx * L[0] + ny * L[1] + nz * L[2] + (o.bias ?? 0);
      this.nxs[i] = nx;
    }
    if (o.inherit) this.lit[i] += o.bias ?? 0;
    this.mat[i] = m;
    this.part[i] = id;
    this.edge[i] = o.noEdge ? 0 : 1;
    this.over[i] = -1;
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, m: number, o: Opts = {}): void {
    const id = ++this.order;
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
        const d = nx * nx + ny * ny;
        if (d > 1) continue;
        this.put(x, y, m, nx, ny, Math.sqrt(1 - d), o, id);
      }
    }
  }

  /** A tapered tube from (x0,y0) radius r0 to (x1,y1) radius r1. */
  capsule(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number, m: number, o: Opts = {}): void {
    const id = ++this.order;
    const dx = x1 - x0, dy = y1 - y0, len2 = dx * dx + dy * dy || 1;
    const R = Math.max(r0, r1);
    for (let y = Math.floor(Math.min(y0, y1) - R); y <= Math.ceil(Math.max(y0, y1) + R); y++) {
      for (let x = Math.floor(Math.min(x0, x1) - R); x <= Math.ceil(Math.max(x0, x1) + R); x++) {
        const px = x + 0.5, py = y + 0.5;
        const t = Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / len2));
        const qx = x0 + dx * t, qy = y0 + dy * t, r = r0 + (r1 - r0) * t;
        const nx = (px - qx) / r, ny = (py - qy) / r;
        const d = nx * nx + ny * ny;
        if (d > 1) continue;
        this.put(x, y, m, nx, ny, Math.sqrt(1 - d), o, id);
      }
    }
  }

  /** A filled polygon shaded like a vertical cylinder (cloth panels, skirts, coat tails). */
  poly(pts: [number, number][], m: number, o: Opts = {}): void {
    const id = ++this.order;
    const ys = pts.map((p) => p[1]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
      const py = y + 0.5;
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
        if ((ay <= py && by > py) || (by <= py && ay > py)) xs.push(ax + ((py - ay) / (by - ay)) * (bx - ax));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const mid = (xs[k] + xs[k + 1]) / 2, half = Math.max(0.5, (xs[k + 1] - xs[k]) / 2);
        for (let x = Math.round(xs[k]); x < Math.round(xs[k + 1]); x++) {
          const nx = Math.max(-0.95, Math.min(0.95, (x + 0.5 - mid) / half));
          this.put(x, y, m, nx, 0, Math.sqrt(1 - nx * nx), o, id);
        }
      }
    }
  }

  /** Paints a fixed colour on top after shading (eyes, buttons, stitching). */
  dot(x: number, y: number, c: number): void {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.over[y * this.w + x] = c;
  }

  /** The ramp colour a given tone index would have at a pixel's material. */
  tone(m: number, i: number): number {
    return this.ramps[m][Math.max(0, Math.min(4, i))];
  }

  render(rim = 0xffa060): Pix {
    const { w, h } = this;
    const P = new Pix(w, h);
    const idx = new Int8Array(w * h).fill(-1);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (this.mat[i] < 0) continue;
        const v = this.lit[i] * 0.5 + 0.5;
        let t = Math.floor(v * 4.7 - 0.1 + BAYER[(x & 1) + ((y & 1) << 1)] * 0.06);
        t = Math.max(0, Math.min(4, t));
        idx[i] = t;
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const m = this.mat[i];
        if (m < 0) continue;
        let t = idx[i];
        // Inner contour where this part sits in front of another part
        if (this.edge[i]) {
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const j = (y + dy) * w + (x + dx);
            if (x + dx < 0 || y + dy < 0 || x + dx >= w || y + dy >= h) continue;
            if (this.mat[j] >= 0 && this.part[j] < this.part[i] && this.part[j] !== this.part[i]) {
              t = Math.max(0, Math.min(t, 1));
              break;
            }
          }
        }
        let c = this.ramps[m][t];
        // Warm rim light from the window on right-facing edges
        if (this.nxs[i] > 0.78 && this.mat[i + 1] !== m) c = mixc(c, rim, 0.35);
        P.set(x, y, this.over[i] >= 0 ? this.over[i] : c);
      }
    }
    // Coloured outline: the darkest tone of the neighbouring material, darkened further
    const add: [number, number][] = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (this.mat[y * w + x] >= 0) continue;
        let best = -1;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const m = this.mat[ny * w + nx];
          if (m >= 0) best = m;
        }
        if (best >= 0) add.push([y * w + x, scale(this.ramps[best][0], 0.55)]);
      }
    }
    for (const [i, c] of add) P.set(i % w, Math.floor(i / w), c);
    return P;
  }
}
