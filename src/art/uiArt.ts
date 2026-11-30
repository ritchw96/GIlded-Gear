import { colourSafe } from '../theme';
import Phaser from 'phaser';
import { seeded } from '../game/rng';
import {
  TAU, curl, drawGear, ensureTexture, glow, grain, linear, metal, radial, rivet, roundRect, sphere, wood, type Ctx,
} from './canvas';

/** Shadow margin baked around panels. */
export const PANEL_PAD = 10;

/** Parchment sheet inside a riveted brass frame with gear corner ornaments. */
export function parchmentPanel(scene: Phaser.Scene, w: number, h: number): string {
  return ensureTexture(scene, `panel-${w}x${h}`, w + PANEL_PAD * 2, h + PANEL_PAD * 2, (ctx) => {
    ctx.translate(PANEL_PAD, PANEL_PAD);
    drawParchmentPanel(ctx, w, h);
  });
}

function drawParchmentPanel(ctx: Ctx, w: number, h: number): void {
  const fr = 13;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 6;
  roundRect(ctx, 0, 0, w, h, 14);
  ctx.fillStyle = '#6a4a18';
  ctx.fill();
  ctx.restore();
  roundRect(ctx, 0, 0, w, h, 14);
  ctx.fillStyle = metal(ctx, 0, 0, w, h, 'brass');
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,20,0,0.6)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, 4.5, 4.5, w - 9, h - 9, 11);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,240,190,0.5)';
  ctx.lineWidth = 1;
  roundRect(ctx, 6, 6, w - 12, h - 12, 10);
  ctx.stroke();
  // Parchment
  ctx.save();
  roundRect(ctx, fr, fr, w - fr * 2, h - fr * 2, 6);
  ctx.clip();
  ctx.fillStyle = radial(ctx, w / 2, h * 0.4, Math.max(w, h) * 0.75, [[0, '#f8eed6'], [0.55, '#ecdcb4'], [1, '#c8a870']]);
  ctx.fillRect(fr, fr, w - fr * 2, h - fr * 2);
  const r = seeded(w * 31 + h);
  for (let i = 0; i < 5; i++) {
    const x = fr + r() * (w - fr * 2), y = fr + r() * (h - fr * 2), rad = 20 + r() * 40;
    ctx.fillStyle = radial(ctx, x, y, rad, [[0, 'rgba(150,110,50,0)'], [0.85, 'rgba(150,110,50,0.08)'], [1, 'rgba(150,110,50,0)']]);
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  ctx.strokeStyle = 'rgba(120,90,50,0.06)';
  ctx.lineWidth = 0.6;
  for (let i = 0; i < 60; i++) {
    const x = fr + r() * w, y = fr + r() * h, a = r() * TAU, l = 4 + r() * 10;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
  ctx.restore();
  grain(ctx, fr, fr, w - fr * 2, h - fr * 2, 0.09);
  // Burnished inner edge
  ctx.save();
  roundRect(ctx, fr, fr, w - fr * 2, h - fr * 2, 6);
  ctx.clip();
  ctx.filter = 'blur(6px)';
  ctx.strokeStyle = 'rgba(110,70,30,0.35)';
  ctx.lineWidth = 12;
  roundRect(ctx, fr, fr, w - fr * 2, h - fr * 2, 6);
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = 'rgba(40,20,0,0.55)';
  ctx.lineWidth = 1.2;
  roundRect(ctx, fr, fr, w - fr * 2, h - fr * 2, 6);
  ctx.stroke();
  // Double rule
  ctx.strokeStyle = 'rgba(90,60,30,0.35)';
  ctx.lineWidth = 0.8;
  roundRect(ctx, fr + 8, fr + 8, w - fr * 2 - 16, h - fr * 2 - 16, 4);
  ctx.stroke();
  roundRect(ctx, fr + 11, fr + 11, w - fr * 2 - 22, h - fr * 2 - 22, 3);
  ctx.stroke();
  // Rivets along the frame
  for (let x = 40; x < w - 30; x += 56) {
    rivet(ctx, x, 6.5, 2);
    rivet(ctx, x, h - 6.5, 2);
  }
  for (let y = 40; y < h - 30; y += 56) {
    rivet(ctx, 6.5, y, 2);
    rivet(ctx, w - 6.5, y, 2);
  }
  // Corner ornaments
  for (const [x, y, sx, sy] of [[fr + 2, fr + 2, 1, 1], [w - fr - 2, fr + 2, -1, 1], [fr + 2, h - fr - 2, 1, -1], [w - fr - 2, h - fr - 2, -1, -1]]) {
    ctx.strokeStyle = metal(ctx, x - 20, y - 20, x + 20, y + 20, 'brass');
    ctx.lineWidth = 1.8;
    curl(ctx, x + sx * 10, y + sy * 3, 0.9, sx, sy);
    curl(ctx, x + sx * 3, y + sy * 10, 0.9, sx, sy);
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 3;
    ctx.shadowOffsetY = 1.5;
    drawGear(ctx, x + sx * 2, y + sy * 2, 11, 10, 'brass', 0);
    ctx.restore();
    sphere(ctx, x + sx * 2, y + sy * 2, 3, 0xb3412f);
  }
}

// ------------------------------------------------------------------ buttons

export type ButtonVariant = 'brass' | 'green' | 'red';
export type ButtonState = 'idle' | 'hover' | 'down';
export const BTN_PAD = 5;

const FACES: Record<ButtonVariant, [number, string][]> = {
  brass: [[0, '#f8e09a'], [0.45, '#dcae4c'], [0.55, '#b88428'], [1, '#7a5214']],
  green: [[0, '#7ab27a'], [0.5, '#3e7048'], [1, '#22422a']],
  red: [[0, '#d0705a'], [0.5, '#8e3224'], [1, '#521810']],
};
/** The colour-blind palette's stand-in for green. */
const BLUE: [number, string][] = [[0, '#86b4e8'], [0.5, '#2f62a0'], [1, '#183660']];

export function buttonTexture(scene: Phaser.Scene, variant: ButtonVariant, w: number, h: number, state: ButtonState): string {
  const blue = variant === 'green' && colourSafe();
  return ensureTexture(scene, `btn-${blue ? 'blue' : variant}-${w}x${h}-${state}`, w + BTN_PAD * 2, h + BTN_PAD * 2, (ctx) => {
    ctx.translate(BTN_PAD, BTN_PAD);
    const r = Math.min(10, h * 0.3);
    const dy = state === 'down' ? 1.5 : 0;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    roundRect(ctx, 1, state === 'down' ? 2 : 3.5, w, h, r);
    ctx.fill();
    roundRect(ctx, 0, dy, w, h, r);
    ctx.fillStyle = linear(ctx, 0, dy, 0, dy + h, [[0, '#f6d880'], [0.5, '#9a6a1e'], [1, '#3e280a']]);
    ctx.fill();
    roundRect(ctx, 2.5, dy + 2.5, w - 5, h - 5, r - 2);
    ctx.fillStyle = linear(ctx, 0, dy + 2, 0, dy + h - 2, blue ? BLUE : FACES[variant]);
    ctx.fill();
    if (variant !== 'brass') grain(ctx, 2, dy + 2, w - 4, h - 4, 0.08);
    if (state !== 'idle') {
      roundRect(ctx, 2.5, dy + 2.5, w - 5, h - 5, r - 2);
      ctx.fillStyle = state === 'hover' ? 'rgba(255,245,210,0.16)' : 'rgba(0,0,0,0.18)';
      ctx.fill();
    }
    // Gloss
    roundRect(ctx, 5, dy + 4, w - 10, h * 0.38, r - 3);
    ctx.fillStyle = linear(ctx, 0, dy + 4, 0, dy + 4 + h * 0.38, [[0, 'rgba(255,255,255,0.35)'], [1, 'rgba(255,255,255,0.02)']]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(30,15,0,0.35)';
    ctx.lineWidth = 0.8;
    roundRect(ctx, 5.5, dy + 5.5, w - 11, h - 11, r - 3);
    ctx.stroke();
    if (w >= 120) {
      rivet(ctx, 9, dy + h / 2, 2);
      rivet(ctx, w - 9, dy + h / 2, 2);
    }
  });
}

// ------------------------------------------------------------------ dialogue, HUD, icons

export const DIALOG_W = 520;
export const DIALOG_H = 122;

export function dialogTexture(scene: Phaser.Scene): string {
  return ensureTexture(scene, 'dialog', DIALOG_W + PANEL_PAD * 2, DIALOG_H + PANEL_PAD * 2, (ctx) => {
    ctx.translate(PANEL_PAD, PANEL_PAD);
    const w = DIALOG_W, h = DIALOG_H;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.7)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 5;
    roundRect(ctx, 0, 0, w, h, 12);
    ctx.fillStyle = metal(ctx, 0, 0, w, h, 'brass');
    ctx.fill();
    ctx.restore();
    ctx.save();
    roundRect(ctx, 6, 6, w - 12, h - 12, 8);
    ctx.clip();
    wood(ctx, 6, 6, w - 12, h - 12, 0x2a120a, 41);
    ctx.fillStyle = radial(ctx, w / 2, h / 2, w * 0.6, [[0, 'rgba(255,170,100,0.08)'], [1, 'rgba(0,0,0,0.45)']]);
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,220,150,0.25)';
    ctx.lineWidth = 1;
    roundRect(ctx, 11, 11, w - 22, h - 22, 5);
    ctx.stroke();
    for (const [x, y] of [[12, 12], [w - 12, 12], [12, h - 12], [w - 12, h - 12]]) rivet(ctx, x, y, 2.5);
  });
}

export function nameplateTexture(scene: Phaser.Scene): string {
  return ensureTexture(scene, 'nameplate', 240, 34, (ctx) => {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 2;
    ctx.beginPath();
    ctx.moveTo(14, 4);
    ctx.lineTo(226, 4);
    ctx.lineTo(236, 17);
    ctx.lineTo(226, 30);
    ctx.lineTo(14, 30);
    ctx.lineTo(4, 17);
    ctx.closePath();
    ctx.fillStyle = metal(ctx, 0, 4, 0, 30, 'brass');
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(40,20,0,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(16, 8);
    ctx.lineTo(224, 8);
    ctx.lineTo(231, 17);
    ctx.lineTo(224, 26);
    ctx.lineTo(16, 26);
    ctx.lineTo(9, 17);
    ctx.closePath();
    ctx.stroke();
  });
}

export function hudTexture(scene: Phaser.Scene): string {
  return ensureTexture(scene, 'hud', 1280, 66, (ctx) => {
    ctx.fillStyle = linear(ctx, 0, 0, 0, 54, [[0, '#1c120c'], [1, '#2e1c12']]);
    ctx.fillRect(0, 0, 1280, 54);
    grain(ctx, 0, 0, 1280, 54, 0.1);
    ctx.fillStyle = linear(ctx, 0, 62, 0, 66, [[0, 'rgba(0,0,0,0.6)'], [1, 'rgba(0,0,0,0)']]);
    ctx.fillRect(0, 62, 1280, 4);
    ctx.fillStyle = metal(ctx, 0, 53, 0, 62, 'brass');
    ctx.fillRect(0, 53, 1280, 9);
    for (let x = 20; x < 1280; x += 40) rivet(ctx, x, 57.5, 2);
    // Central cartouche for the shop name
    const cx = 640, w = 330;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.7)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, 8);
    ctx.lineTo(cx + w / 2, 8);
    ctx.quadraticCurveTo(cx + w / 2 + 22, 32, cx + w / 2, 58);
    ctx.lineTo(cx - w / 2, 58);
    ctx.quadraticCurveTo(cx - w / 2 - 22, 32, cx - w / 2, 8);
    ctx.closePath();
    ctx.fillStyle = metal(ctx, 0, 8, 0, 58, 'brass');
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(cx - w / 2 + 8, 14);
    ctx.lineTo(cx + w / 2 - 8, 14);
    ctx.quadraticCurveTo(cx + w / 2 + 8, 33, cx + w / 2 - 8, 52);
    ctx.lineTo(cx - w / 2 + 8, 52);
    ctx.quadraticCurveTo(cx - w / 2 - 8, 33, cx - w / 2 + 8, 14);
    ctx.closePath();
    ctx.fillStyle = linear(ctx, 0, 14, 0, 52, [[0, '#2a1a10'], [1, '#140a06']]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,220,150,0.3)';
    ctx.lineWidth = 1;
    ctx.stroke();
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 4;
      drawGear(ctx, cx + s * (w / 2 + 2), 33, 15, 12, 'brass', 0);
      ctx.restore();
      sphere(ctx, cx + s * (w / 2 + 2), 33, 4, 0x6fd0e0);
    }
    // Inset plates for the stats
    for (const [x, pw] of [[12, 380], [880, 388]]) {
      roundRect(ctx, x, 9, pw, 38, 8);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,210,140,0.18)';
      ctx.stroke();
    }
  });
}

export function coinTexture(scene: Phaser.Scene): string {
  return ensureTexture(scene, 'coin', 34, 34, (ctx) => {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.arc(18, 19, 14, 0, TAU);
    ctx.fill();
    ctx.fillStyle = metal(ctx, 3, 3, 31, 31, 'gold');
    ctx.beginPath();
    ctx.arc(17, 17, 14, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,50,0,0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(17, 17, 11.5, 0, TAU);
    ctx.stroke();
    drawGear(ctx, 17, 17, 8, 8, 'gold', 0);
    glow(ctx, 11, 11, 7, 0xffffff, 0.6);
  });
}

export function gaugeTexture(scene: Phaser.Scene): string {
  return ensureTexture(scene, 'gauge', 52, 52, (ctx) => {
    const c = 26;
    ctx.fillStyle = metal(ctx, 0, 0, 52, 52, 'brass');
    ctx.beginPath();
    ctx.arc(c, c, 24, 0, TAU);
    ctx.fill();
    ctx.fillStyle = radial(ctx, c, c, 19, [[0, '#fbf3df'], [0.85, '#e4d2a8'], [1, '#b89a68']]);
    ctx.beginPath();
    ctx.arc(c, c, 19, 0, TAU);
    ctx.fill();
    const start = Math.PI * 0.75, span = Math.PI * 1.5;
    const bands: [number, number, string][] = [[0, 0.3, '#b8402c'], [0.3, 0.6, '#d8a040'], [0.6, 1, '#4a8a3a']];
    for (const [a, b, col] of bands) {
      ctx.strokeStyle = col;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(c, c, 15, start + span * a, start + span * b);
      ctx.stroke();
    }
    ctx.strokeStyle = '#3a2a1a';
    ctx.lineWidth = 0.8;
    for (let i = 0; i <= 10; i++) {
      const a = start + (i / 10) * span;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * 11, c + Math.sin(a) * 11);
      ctx.lineTo(c + Math.cos(a) * 13, c + Math.sin(a) * 13);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.beginPath();
    ctx.ellipse(c - 6, c - 8, 8, 4, -0.6, 0, TAU);
    ctx.fill();
  });
}

export function dividerTexture(scene: Phaser.Scene, w: number): string {
  return ensureTexture(scene, `divider-${w}`, w, 14, (ctx) => {
    ctx.strokeStyle = 'rgba(110,70,30,0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 7);
    ctx.lineTo(w, 7);
    ctx.stroke();
    ctx.fillStyle = metal(ctx, w / 2 - 6, 1, w / 2 + 6, 13, 'brass');
    ctx.beginPath();
    ctx.moveTo(w / 2, 1);
    ctx.lineTo(w / 2 + 6, 7);
    ctx.lineTo(w / 2, 13);
    ctx.lineTo(w / 2 - 6, 7);
    ctx.closePath();
    ctx.fill();
  });
}

// ------------------------------------------------------------------ trophies

const CUPS: Record<number, [string, string, string]> = {
  0: ['rgba(120,90,50,0.22)', 'rgba(120,90,50,0.22)', 'rgba(120,90,50,0.4)'],
  1: ['#e0a070', '#8a4a20', '#3a1c08'], 2: ['#f4f4f0', '#8a909a', '#34383e'], 3: ['#fff0a0', '#c08a18', '#5a3a04'],
};

/** A trophy: bronze is a cog, silver a shield, gold a cup. Tier 0 is an empty place for one. */
export function paintTrophy(ctx: CanvasRenderingContext2D, tier: number, size: number): void {
  const [hi, lo, line] = CUPS[tier];
  const k = size / 48;
  ctx.save();
  ctx.scale(k, k);
  ctx.fillStyle = tier ? linear(ctx, 10, 4, 38, 44, [[0, hi], [1, lo]]) : hi;
  ctx.strokeStyle = line;
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (tier <= 1) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2, r = i % 2 ? 14 : 18;
      ctx.lineTo(24 + Math.cos(a) * r, 22 + Math.sin(a) * r);
    }
  } else if (tier === 2) {
    ctx.moveTo(8, 6);
    ctx.lineTo(40, 6);
    ctx.lineTo(40, 22);
    ctx.quadraticCurveTo(38, 34, 24, 41);
    ctx.quadraticCurveTo(10, 34, 8, 22);
  } else {
    ctx.moveTo(10, 4);
    ctx.lineTo(38, 4);
    ctx.quadraticCurveTo(38, 24, 27, 28);
    ctx.lineTo(27, 36);
    ctx.lineTo(35, 36);
    ctx.lineTo(35, 43);
    ctx.lineTo(13, 43);
    ctx.lineTo(13, 36);
    ctx.lineTo(21, 36);
    ctx.lineTo(21, 28);
    ctx.quadraticCurveTo(10, 24, 10, 4);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (tier === 3) {
    ctx.beginPath();
    ctx.arc(8, 13, 6, Math.PI * 0.5, Math.PI * 1.5);
    ctx.moveTo(40, 7);
    ctx.arc(40, 13, 6, Math.PI * 1.5, Math.PI * 0.5);
    ctx.stroke();
  }
  if (tier === 1) {
    ctx.beginPath();
    ctx.arc(24, 22, 5, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (tier === 2) {
    ctx.beginPath();
    ctx.moveTo(24, 10);
    ctx.lineTo(24, 34);
    ctx.moveTo(12, 18);
    ctx.lineTo(36, 18);
    ctx.stroke();
  }
  ctx.restore();
}

export function trophyTexture(scene: Phaser.Scene, tier: number): string {
  return ensureTexture(scene, `trophy-${tier}`, 48, 48, (c) => paintTrophy(c, tier, 48));
}
