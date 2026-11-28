import { seeded } from '../game/rng';
import { Pix, dk, lt } from '../world/pixel';

/** Pixel textures for the raid arena: the flagstones of a ruined clockwork foundry. */
export function flagstones(): HTMLCanvasElement {
  const P = new Pix(64, 64);
  const r = seeded(91);
  const stones = [0x4a4450, 0x423c48, 0x504858, 0x3e3844];
  for (let by = 0; by < 64; by += 16) {
    const off = (by / 16) % 2 ? 8 : 0;
    for (let bx = -16; bx < 64; bx += 16) {
      const base = stones[Math.floor(r() * stones.length)];
      const x0 = bx + off;
      P.rect(x0, by, 16, 16, base);
      P.rect(x0, by, 16, 1, lt(base, 0.12));
      P.rect(x0, by, 1, 16, lt(base, 0.08));
      P.rect(x0, by + 15, 16, 1, dk(base, 0.55));
      P.rect(x0 + 15, by, 1, 16, dk(base, 0.6));
      for (let i = 0; i < 10; i++) P.set(x0 + 1 + Math.floor(r() * 14), by + 1 + Math.floor(r() * 14), dk(base, 0.85));
      if (r() < 0.3) {
        let cx = x0 + 3 + Math.floor(r() * 10), cy = by + 2;
        for (let i = 0; i < 6; i++) {
          P.set(cx, cy, dk(base, 0.5));
          cx += Math.floor(r() * 3) - 1;
          cy += 2;
        }
      }
      if (r() < 0.15) for (let i = 0; i < 5; i++) P.set(x0 + 2 + Math.floor(r() * 12), by + 12 + Math.floor(r() * 3), 0x3e5a32);
    }
  }
  return P.toCanvas();
}

/** A glowing aether rune circle painted on the floor. */
export function runeCircle(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d')!;
  x.translate(128, 128);
  x.strokeStyle = 'rgba(120,230,255,0.9)';
  x.shadowColor = '#40d8ff';
  x.shadowBlur = 12;
  x.lineWidth = 4;
  for (const r of [110, 92]) {
    x.beginPath();
    x.arc(0, 0, r, 0, Math.PI * 2);
    x.stroke();
  }
  x.lineWidth = 3;
  x.beginPath();
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
    const p = [Math.cos(a) * 92, Math.sin(a) * 92];
    if (i === 0) x.moveTo(p[0], p[1]);
    else x.lineTo(p[0], p[1]);
    const q = (i * 2) % 6;
    const b = (q / 6) * Math.PI * 2 - Math.PI / 2;
    x.lineTo(Math.cos(b) * 92, Math.sin(b) * 92);
    x.moveTo(p[0], p[1]);
  }
  x.stroke();
  x.font = '700 18px Cinzel, Georgia, serif';
  x.fillStyle = 'rgba(160,240,255,0.95)';
  x.textAlign = 'center';
  const runes = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃ';
  for (let i = 0; i < 12; i++) {
    x.save();
    x.rotate((i / 12) * Math.PI * 2);
    x.fillText(runes[i], 0, -98);
    x.restore();
  }
  return c;
}

/** A soft radial glow used for pools, rings and telegraphs. */
export function softDisc(inner: string, outer: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, inner);
  g.addColorStop(0.7, inner);
  g.addColorStop(0.9, outer);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return c;
}

export function ring(color: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  x.strokeStyle = color;
  x.shadowColor = color;
  x.shadowBlur = 10;
  x.lineWidth = 6;
  x.beginPath();
  x.arc(64, 64, 56, 0, Math.PI * 2);
  x.stroke();
  return c;
}
