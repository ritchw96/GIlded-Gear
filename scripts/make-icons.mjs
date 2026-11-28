// Generates the app icons (a gilded gear on a plum ground) as PNGs, with no dependencies.
// Run: node scripts/make-icons.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const CRC = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
const crc32 = (buf) => {
  let c = -1;
  for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
};
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, px) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = px(x, y);
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const clamp = (v) => Math.max(0, Math.min(1, v));

/** Samples the emblem at normalised coords (-1..1). Supersampled for smooth edges. */
function emblem(u, v, maskable) {
  const r = Math.hypot(u, v);
  const a = Math.atan2(v, u);
  // Background: a radial plum-to-ink gradient (full bleed for maskable icons, a rounded square otherwise)
  const bgTop = [74, 40, 64], bgBot = [22, 12, 18];
  let col = mix(bgTop, bgBot, clamp((v + 1) / 2 + r * 0.2));
  const corner = maskable ? 1 : Math.max(Math.abs(u), Math.abs(v)) < 0.92 || Math.hypot(Math.abs(u) - 0.72, Math.abs(v) - 0.72) < 0.2 ? 1 : 0;
  if (!corner) return [0, 0, 0, 0];
  const s = maskable ? 0.78 : 0.9;
  const R = r / s;
  // Gear: 12 teeth
  const teeth = 12;
  const tooth = Math.cos(a * teeth) > 0.15 ? 1 : 0;
  const outer = 0.72 + tooth * 0.13;
  if (R < outer && R > 0.2) {
    const shade = clamp(0.55 + (-u - v) * 0.35 / s);
    col = mix([138, 92, 30], [255, 220, 130], shade);
    if (R > outer - 0.05) col = mix(col, [90, 56, 18], 0.5);
    // Spokes cut-outs
    const spoke = Math.cos(a * 5) > 0.55;
    if (R > 0.32 && R < 0.55 && !spoke) col = mix(bgTop, bgBot, 0.6);
    if (R < 0.26) col = [60, 36, 16];
  }
  // Aether core
  if (R < 0.2) col = mix([180, 250, 255], [60, 190, 230], clamp(R / 0.2));
  return [...col, 255];
}

function render(size, maskable) {
  const ss = 3;
  return png(size, (x, y) => {
    let acc = [0, 0, 0, 0];
    for (let j = 0; j < ss; j++) for (let i = 0; i < ss; i++) {
      const u = ((x + (i + 0.5) / ss) / size) * 2 - 1, v = ((y + (j + 0.5) / ss) / size) * 2 - 1;
      const c = emblem(u, v, maskable);
      acc = acc.map((s, k) => s + c[k]);
    }
    return acc.map((s) => Math.round(s / (ss * ss)));
  });
}

mkdirSync('public/icons', { recursive: true });
for (const size of [192, 512]) {
  writeFileSync(`public/icons/icon-${size}.png`, render(size, false));
  writeFileSync(`public/icons/maskable-${size}.png`, render(size, true));
}
writeFileSync('public/icons/apple-touch-icon.png', render(180, true));
writeFileSync('public/favicon.png', render(64, false));
console.log('Icons written to public/icons');
