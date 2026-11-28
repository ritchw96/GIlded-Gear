/** A tiny pixel-art canvas: set pixels by palette colour, then outline and export. */
export class Pix {
  readonly data: (number | null)[];

  constructor(readonly w: number, readonly h: number) {
    this.data = new Array(w * h).fill(null);
  }

  set(x: number, y: number, c: number | null): void {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.data[y * this.w + x] = c;
  }

  get(x: number, y: number): number | null {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    return this.data[y * this.w + x];
  }

  /** Inclusive horizontal run. */
  row(y: number, x0: number, x1: number, c: number | null): void {
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) this.set(x, y, c);
  }

  rect(x: number, y: number, w: number, h: number, c: number | null): void {
    for (let j = 0; j < h; j++) this.row(y + j, x, x + w - 1, c);
  }

  /** Recolours only pixels that are already set. */
  tint(x: number, y: number, w: number, h: number, c: number): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (this.get(x + i, y + j) !== null) this.set(x + i, y + j, c);
  }

  circle(cx: number, cy: number, r: number, c: number | null): void {
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r + r * 0.6) this.set(x, y, c);
      }
    }
  }

  line(x0: number, y0: number, x1: number, y1: number, c: number, thick = 1): void {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n;
      for (let t = 0; t < thick; t++) this.set(x + t, y, c);
    }
  }

  /** Dark outline around every filled shape (4-neighbour). */
  outline(c: number): void {
    const add: number[] = [];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.get(x, y) !== null) continue;
        if (this.get(x - 1, y) !== null || this.get(x + 1, y) !== null || this.get(x, y - 1) !== null || this.get(x, y + 1) !== null) {
          add.push(y * this.w + x);
        }
      }
    }
    for (const i of add) this.data[i] = c;
  }

  /** Copies this image into a larger sheet at (ox, oy). */
  blit(dst: Pix, ox: number, oy: number): void {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const c = this.get(x, y);
      if (c !== null) dst.set(ox + x, oy + y, c);
    }
  }

  toCanvas(): HTMLCanvasElement {
    const cv = document.createElement('canvas');
    cv.width = this.w;
    cv.height = this.h;
    const ctx = cv.getContext('2d')!;
    const img = ctx.createImageData(this.w, this.h);
    this.data.forEach((c, i) => {
      if (c === null) return;
      img.data[i * 4] = (c >> 16) & 255;
      img.data[i * 4 + 1] = (c >> 8) & 255;
      img.data[i * 4 + 2] = c & 255;
      img.data[i * 4 + 3] = 255;
    });
    ctx.putImageData(img, 0, 0);
    return cv;
  }
}

export function dk(c: number, f = 0.75): number {
  const ch = (s: number) => Math.max(0, Math.min(255, Math.round(((c >> s) & 255) * f)));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

export function lt(c: number, t = 0.3): number {
  const ch = (s: number) => Math.round(((c >> s) & 255) * (1 - t) + 255 * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

export function blend(a: number, b: number, t: number): number {
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

export const OUTLINE = 0x1c0f0a;
