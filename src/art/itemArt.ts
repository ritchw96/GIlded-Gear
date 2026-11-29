import Phaser from 'phaser';
import type { Item } from '../game/items';
import { seeded } from '../game/rng';
import { RARITY } from '../theme';
import {
  RES, TAU, css, drawGear, ensureTexture, glow, linear, metal, mix, radial, rivet, roundRect, shade, sparkle, sphere,
  type Ctx, type Metal,
} from './canvas';

export const ITEM_SIZE = 160;

export function itemTexture(scene: Phaser.Scene, item: Item): string {
  return ensureTexture(scene, `item-${item.id}`, ITEM_SIZE, ITEM_SIZE, (ctx) => {
    ctx.translate(ITEM_SIZE / 2, ITEM_SIZE / 2 - 4);
    drawItem(ctx, item);
  });
}

/** An item's painted picture, about 130px across at scale 1. */
export function createItemView(scene: Phaser.Scene, item: Item, scale = 1): Phaser.GameObjects.Container {
  const container = scene.add.container(0, 0);
  const img = scene.add.image(0, 0, itemTexture(scene, item)).setScale(scale / RES);
  container.add(img);
  if (item.rarity === 3) {
    const shine = scene.add.image(0, 0, itemTexture(scene, item)).setScale(scale / RES).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
    container.add(shine);
    scene.tweens.add({ targets: shine, alpha: 0.35, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }
  return container;
}

export function drawItem(ctx: Ctx, item: Item): void {
  const r = seeded(item.seed);
  const glowCol = RARITY[item.rarity].glow;
  const shoddy = item.badChecks.includes('craft');
  const k: Metal = shoddy ? 'dull' : item.typeId === 'lantern' ? 'copper' : 'brass';

  switch (item.typeId) {
    case 'watch': watch(ctx, k, glowCol, item.rarity, r); break;
    case 'compass': compass(ctx, k, r); break;
    case 'lantern': lantern(ctx, k, glowCol, shoddy, item.rarity); break;
    case 'bird': bird(ctx, k, glowCol, shoddy); break;
    case 'dagger': dagger(ctx, k, glowCol, shoddy); break;
    case 'goggles': goggles(ctx, k, glowCol, item.rarity); break;
    case 'flask': flask(ctx, k, glowCol, r); break;
    case 'musicbox': musicbox(ctx, k, glowCol, shoddy, item.rarity); break;
    case 'telescope': telescope(ctx, k, glowCol, item.rarity); break;
    case 'pistol': pistol(ctx, k, glowCol, shoddy, item.rarity); break;
  }

  // Tarnish and scratches on worn pieces
  const wear = item.condition < 0.6 ? 7 : item.condition < 0.8 ? 3 : 0;
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < wear; i++) {
    const x = (r() - 0.5) * (item.typeId === 'dagger' ? 14 : 60), y = (r() - 0.5) * 60;
    ctx.fillStyle = radial(ctx, x, y, 12, [[0, 'rgba(40,60,30,0.3)'], [1, 'rgba(40,60,30,0)']]);
    ctx.fillRect(x - 12, y - 12, 24, 24);
    const a = r() * TAU, len = 5 + r() * 10;
    ctx.strokeStyle = 'rgba(255,250,230,0.5)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }
  ctx.restore();

  // Behind the item: rarity aura and a soft contact shadow
  ctx.save();
  ctx.globalCompositeOperation = 'destination-over';
  if (item.rarity >= 2) glow(ctx, 0, 0, 78, glowCol, item.rarity === 3 ? 0.5 : 0.32);
  ctx.filter = 'blur(4px)';
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.beginPath();
  ctx.ellipse(4, 64, 46, 7, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
  if (item.rarity === 3) {
    for (let i = 0; i < 4; i++) sparkle(ctx, (r() - 0.5) * 120, (r() - 0.5) * 110, 4 + r() * 5, 'rgba(255,245,200,0.9)');
  }
}

/** Knurled edge ticks around a circle. */
function knurl(ctx: Ctx, x: number, y: number, r0: number, r1: number, n: number): void {
  ctx.lineWidth = 0.8;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    ctx.strokeStyle = i % 2 ? 'rgba(40,20,0,0.5)' : 'rgba(255,240,200,0.35)';
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0);
    ctx.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1);
    ctx.stroke();
  }
}

function metalDisc(ctx: Ctx, x: number, y: number, r: number, k: Metal): void {
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.arc(x + 1.5, y + 2.5, r, 0, TAU);
  ctx.fill();
  ctx.fillStyle = metal(ctx, x - r, y - r, x + r, y + r, k);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  ctx.fillStyle = radial(ctx, x, y, r, [[0, 'rgba(255,250,220,0.35)'], [0.5, 'rgba(255,250,220,0)'], [1, 'rgba(0,0,0,0.25)']], x - r * 0.4, y - r * 0.45, 1);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

function glassGlint(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.82, Math.PI * 1.08, Math.PI * 1.42);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath();
  ctx.arc(x + r * 0.45, y + r * 0.45, 1.6, 0, TAU);
  ctx.fill();
}

// ------------------------------------------------------------------ pieces

function watch(ctx: Ctx, k: Metal, glowCol: number, rarity: number, r: () => number): void {
  // Chain
  for (let i = 0; i < 11; i++) {
    const t = i / 10;
    const x = -8 - t * 54, y = -54 - Math.sin(t * Math.PI) * 12 + t * 34;
    ctx.strokeStyle = metal(ctx, x - 4, y - 4, x + 4, y + 4, k);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(x, y, i % 2 ? 1.6 : 3.6, 3.2, t, 0, TAU);
    ctx.stroke();
  }
  // Bow and crown
  ctx.strokeStyle = metal(ctx, -9, -70, 9, -52, k);
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(0, -62, 8, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = metal(ctx, -7, 0, 7, 0, k);
  roundRect(ctx, -7, -56, 14, 12, 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,20,0,0.5)';
  ctx.lineWidth = 0.8;
  for (let x = -5; x <= 5; x += 2.5) {
    ctx.beginPath();
    ctx.moveTo(x, -55);
    ctx.lineTo(x, -45);
    ctx.stroke();
  }
  if (rarity >= 1) {
    glow(ctx, 0, -50, 10, glowCol, 0.6);
    sphere(ctx, 0, -50, 3.2, glowCol, 1.2);
  }
  // Case
  metalDisc(ctx, 0, 4, 50, k);
  knurl(ctx, 0, 4, 46, 50, 90);
  ctx.strokeStyle = 'rgba(40,20,0,0.45)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, 4, 43, 0, TAU);
  ctx.stroke();
  // Enamel face
  ctx.fillStyle = radial(ctx, 0, 4, 40, [[0, '#fffaf0'], [0.75, '#efe3c8'], [1, '#c8b285']], -10, -6, 2);
  ctx.beginPath();
  ctx.arc(0, 4, 40, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(60,40,20,0.6)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.arc(0, 4, 35, 0, TAU);
  ctx.arc(0, 4, 32.5, 0, TAU);
  ctx.stroke();
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * TAU;
    const long = i % 5 === 0;
    ctx.strokeStyle = '#3a2a1a';
    ctx.lineWidth = long ? 1.4 : 0.6;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * (long ? 31 : 32.5), 4 + Math.sin(a) * (long ? 31 : 32.5));
    ctx.lineTo(Math.cos(a) * 35, 4 + Math.sin(a) * 35);
    ctx.stroke();
  }
  ctx.fillStyle = '#2a1a0e';
  ctx.font = '700 8px Cinzel';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  [['XII', 0, -22], ['III', 23, 4], ['VI', 0, 28], ['IX', -23, 4]].forEach(([s, x, y]) => ctx.fillText(s as string, x as number, (y as number) + 4));
  // Open heart showing the movement
  if (rarity >= 1) {
    ctx.fillStyle = '#1a1008';
    ctx.beginPath();
    ctx.arc(0, 16, 11, 0, TAU);
    ctx.fill();
    drawGear(ctx, -3, 15, 8, 10, 'gold', 0);
    drawGear(ctx, 5, 20, 5, 8, 'steel', 0);
    sphere(ctx, -3, 15, 1.6, 0xd02030);
    ctx.strokeStyle = metal(ctx, -11, 5, 11, 27, 'gold');
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 16, 11, 0, TAU);
    ctx.stroke();
  }
  // Hands
  const ha = r() * TAU, ma = r() * TAU;
  ctx.fillStyle = '#1a120a';
  const hand = (a: number, len: number, w: number) => {
    ctx.save();
    ctx.translate(0, 4);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(-w / 2, 4);
    ctx.lineTo(-w / 3, -len * 0.7);
    ctx.quadraticCurveTo(-w * 1.6, -len * 0.82, 0, -len);
    ctx.quadraticCurveTo(w * 1.6, -len * 0.82, w / 3, -len * 0.7);
    ctx.lineTo(w / 2, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  hand(ha, 19, 2.6);
  hand(ma, 29, 1.8);
  sphere(ctx, 0, 4, 3, 0xd8a845);
  glassGlint(ctx, 0, 4, 40);
}

function compass(ctx: Ctx, k: Metal, r: () => number): void {
  // Open lid
  ctx.fillStyle = metal(ctx, -46, -64, 46, -18, k);
  ctx.beginPath();
  ctx.ellipse(0, -42, 46, 22, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = radial(ctx, 0, -42, 40, [[0, 'rgba(0,0,0,0.05)'], [1, 'rgba(0,0,0,0.45)']]);
  ctx.beginPath();
  ctx.ellipse(0, -42, 39, 17, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,235,180,0.35)';
  ctx.lineWidth = 0.8;
  for (let i = 1; i <= 3; i++) {
    ctx.beginPath();
    ctx.ellipse(0, -42, i * 11, i * 4.5, 0, 0, TAU);
    ctx.stroke();
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    ctx.beginPath();
    ctx.moveTo(0, -42);
    ctx.lineTo(Math.cos(a) * 34, -42 + Math.sin(a) * 14);
    ctx.stroke();
  }
  ctx.fillStyle = metal(ctx, -10, -30, 10, -20, k);
  roundRect(ctx, -10, -28, 20, 8, 2);
  ctx.fill();
  // Case
  metalDisc(ctx, 0, 12, 48, k);
  knurl(ctx, 0, 12, 44, 48, 80);
  // Map-paper face
  ctx.fillStyle = radial(ctx, 0, 12, 38, [[0, '#f6ebcc'], [0.8, '#e2cc98'], [1, '#b8996a']], -8, 4, 2);
  ctx.beginPath();
  ctx.arc(0, 12, 38, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,80,40,0.25)';
  ctx.lineWidth = 0.6;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.ellipse(0, 12, 36, Math.abs(i) * 9 + 1, 0, 0, TAU);
    ctx.stroke();
  }
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * TAU;
    ctx.strokeStyle = 'rgba(50,30,15,0.7)';
    ctx.lineWidth = i % 9 === 0 ? 1.2 : 0.5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 33, 12 + Math.sin(a) * 33);
    ctx.lineTo(Math.cos(a) * 36.5, 12 + Math.sin(a) * 36.5);
    ctx.stroke();
  }
  // Compass rose with split-shaded points
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU - Math.PI / 2;
    const len = i % 2 === 0 ? 30 : 17;
    const w = i % 2 === 0 ? 5 : 3.5;
    const tip = [Math.cos(a) * len, 12 + Math.sin(a) * len];
    const left = [Math.cos(a - Math.PI / 2) * w, 12 + Math.sin(a - Math.PI / 2) * w];
    const right = [Math.cos(a + Math.PI / 2) * w, 12 + Math.sin(a + Math.PI / 2) * w];
    ctx.fillStyle = i === 0 ? '#b8402c' : '#5a4430';
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.lineTo(left[0], left[1]);
    ctx.lineTo(tip[0], tip[1]);
    ctx.fill();
    ctx.fillStyle = i === 0 ? '#e8705a' : '#a89070';
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.lineTo(right[0], right[1]);
    ctx.lineTo(tip[0], tip[1]);
    ctx.fill();
  }
  ctx.fillStyle = '#2a1a0e';
  ctx.font = '700 7px Cinzel';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  [['N', 0, -14], ['E', 26, 12], ['S', 0, 38], ['W', -26, 12]].forEach(([s, x, y]) => ctx.fillText(s as string, x as number, y as number));
  // Needle
  const a = (r() - 0.5) * 1.1;
  ctx.save();
  ctx.translate(0, 12);
  ctx.rotate(a);
  ctx.shadowColor = 'rgba(0,0,0,0.4)';
  ctx.shadowBlur = 3;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = linear(ctx, -4, 0, 4, 0, [[0, '#e84a30'], [0.5, '#e84a30'], [0.51, '#8a1e10'], [1, '#8a1e10']]);
  ctx.beginPath();
  ctx.moveTo(-4, 0);
  ctx.lineTo(0, -31);
  ctx.lineTo(4, 0);
  ctx.fill();
  ctx.fillStyle = linear(ctx, -4, 0, 4, 0, [[0, '#d8e0e8'], [0.5, '#d8e0e8'], [0.51, '#6a747e'], [1, '#6a747e']]);
  ctx.beginPath();
  ctx.moveTo(-4, 0);
  ctx.lineTo(0, 31);
  ctx.lineTo(4, 0);
  ctx.fill();
  ctx.restore();
  sphere(ctx, 0, 12, 3.5, 0xd8a845);
  glassGlint(ctx, 0, 12, 38);
}

function lantern(ctx: Ctx, k: Metal, glowCol: number, shoddy: boolean, rarity: number): void {
  const power = shoddy ? 0.45 : 1;
  // Hanging ring and cap
  ctx.strokeStyle = metal(ctx, -9, -74, 9, -56, k);
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(0, -66, 8, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = metal(ctx, -32, -60, 32, -36, k);
  ctx.beginPath();
  ctx.moveTo(-32, -38);
  ctx.quadraticCurveTo(-26, -58, 0, -60);
  ctx.quadraticCurveTo(26, -58, 32, -38);
  ctx.closePath();
  ctx.fill();
  for (let x = -18; x <= 18; x += 9) {
    ctx.fillStyle = 'rgba(20,10,0,0.6)';
    roundRect(ctx, x - 2, -52, 4, 9, 2);
    ctx.fill();
  }
  ctx.fillStyle = metal(ctx, 0, -44, 0, -34, k);
  roundRect(ctx, -37, -44, 74, 9, 3);
  ctx.fill();
  // Glass cylinder with inner glow
  ctx.save();
  roundRect(ctx, -28, -35, 56, 73, 6);
  ctx.clip();
  ctx.fillStyle = css(glowCol, 0.12 * power);
  ctx.fillRect(-28, -35, 56, 73);
  glow(ctx, 0, 2, 50, glowCol, 0.55 * power);
  if (rarity >= 2 && !shoddy) {
    ctx.strokeStyle = css(glowCol, 0.2);
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 14, 2 + Math.sin(a) * 14);
      ctx.lineTo(Math.cos(a) * 40, 2 + Math.sin(a) * 40);
      ctx.stroke();
    }
  }
  // Aether crystal
  ctx.shadowColor = css(glowCol, power);
  ctx.shadowBlur = 16 * power;
  const crystal = [[0, -20], [10, -10], [10, 12], [0, 22], [-10, 12], [-10, -10]];
  ctx.fillStyle = linear(ctx, -10, 0, 10, 0, [[0, css(mix(glowCol, 0xffffff, 0.75 * power))], [0.5, css(mix(glowCol, 0xffffff, 0.3 * power))], [1, css(shade(glowCol, 0.5 + 0.3 * power))]]);
  ctx.beginPath();
  crystal.forEach(([x, y], i) => (i ? ctx.lineTo(x, y + 2) : ctx.moveTo(x, y + 2)));
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(0, 24);
  ctx.moveTo(-10, -8);
  ctx.lineTo(0, -2);
  ctx.lineTo(10, -8);
  ctx.stroke();
  // Glass reflections
  ctx.fillStyle = linear(ctx, -28, 0, 28, 0, [[0, 'rgba(255,255,255,0.28)'], [0.14, 'rgba(255,255,255,0.04)'], [0.82, 'rgba(255,255,255,0)'], [0.92, 'rgba(255,255,255,0.2)'], [1, 'rgba(255,255,255,0.04)']]);
  ctx.fillRect(-28, -35, 56, 73);
  ctx.restore();
  // Cage bars
  for (const x of [-29, 26]) {
    ctx.fillStyle = metal(ctx, x, 0, x + 3, 0, k);
    ctx.fillRect(x, -36, 4, 76);
  }
  ctx.strokeStyle = metal(ctx, -2, 0, 2, 0, k);
  ctx.lineWidth = 1.6;
  ctx.globalAlpha = 0.8;
  ctx.beginPath();
  ctx.moveTo(-13, -35);
  ctx.lineTo(-13, 38);
  ctx.moveTo(13, -35);
  ctx.lineTo(13, 38);
  ctx.stroke();
  ctx.globalAlpha = 1;
  // Base and feet
  ctx.fillStyle = metal(ctx, 0, 36, 0, 48, k);
  roundRect(ctx, -37, 37, 74, 10, 3);
  ctx.fill();
  ctx.fillStyle = metal(ctx, -30, 46, 30, 56, k);
  ctx.beginPath();
  ctx.moveTo(-30, 46);
  ctx.lineTo(30, 46);
  ctx.lineTo(24, 54);
  ctx.lineTo(-24, 54);
  ctx.closePath();
  ctx.fill();
  for (const x of [-26, 26]) sphere(ctx, x, 56, 4, 0xb87a30);
  for (const x of [-30, -10, 10, 30]) rivet(ctx, x, 42, 1.6);
}

function bird(ctx: Ctx, k: Metal, glowCol: number, shoddy: boolean): void {
  const k2: Metal = shoddy ? 'dull' : 'copper';
  // Perch
  ctx.fillStyle = metal(ctx, -3, 0, 3, 0, k);
  ctx.fillRect(-2, 36, 4, 22);
  ctx.fillStyle = metal(ctx, -26, 54, 26, 62, k);
  ctx.beginPath();
  ctx.ellipse(0, 58, 26, 5, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = metal(ctx, -14, 34, 14, 40, 'steel');
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-14, 36);
  ctx.lineTo(14, 36);
  ctx.stroke();
  // Tail feathers
  for (let i = 0; i < 5; i++) {
    ctx.save();
    ctx.translate(-30, 10);
    ctx.rotate(Math.PI * 0.92 + (i - 2) * 0.16);
    ctx.fillStyle = metal(ctx, 0, -5, 40, 5, i % 2 ? k2 : k);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(20, -7, 42, 0);
    ctx.quadraticCurveTo(20, 7, 0, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,20,0,0.5)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(2, 0);
    ctx.lineTo(40, 0);
    ctx.stroke();
    ctx.restore();
  }
  // Body
  ctx.save();
  ctx.translate(0, 8);
  ctx.rotate(-0.2);
  ctx.fillStyle = radial(ctx, 0, 0, 44, [[0, '#fff0b0'], [0.25, css(0xd8a845)], [0.7, css(0x8a5e1a)], [1, css(0x3e2a0c)]], -12, -14, 2);
  if (shoddy) ctx.fillStyle = metal(ctx, -38, -26, 38, 26, 'dull');
  ctx.beginPath();
  ctx.ellipse(0, 0, 38, 26, 0, 0, TAU);
  ctx.fill();
  // Breast plates
  ctx.strokeStyle = 'rgba(60,30,0,0.45)';
  ctx.lineWidth = 0.9;
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      ctx.beginPath();
      ctx.arc(6 + col * 7 + row * 3, 4 + row * 7, 4, 0, Math.PI);
      ctx.stroke();
    }
  }
  ctx.restore();
  // Wing
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.translate(-6, 0);
    ctx.rotate(Math.PI * 0.95 + i * 0.12);
    ctx.fillStyle = metal(ctx, 0, -6, 40, 6, i % 2 ? k : k2);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(18, -9, 38 - i * 4, 0);
    ctx.quadraticCurveTo(18, 8, 0, 0);
    ctx.fill();
    ctx.restore();
  }
  drawGear(ctx, -4, 2, 11, 10, k2, 0);
  rivet(ctx, -4, 2, 2.5);
  // Wind-up key
  ctx.strokeStyle = metal(ctx, -10, -34, -4, -16, k);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-6, -14);
  ctx.lineTo(-8, -30);
  ctx.stroke();
  ctx.fillStyle = metal(ctx, -22, -42, 6, -28, k);
  for (const x of [-15, -1]) {
    ctx.beginPath();
    ctx.ellipse(x, -35, 7, 5, 0, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(30,15,0,0.8)';
  for (const x of [-15, -1]) {
    ctx.beginPath();
    ctx.ellipse(x, -35, 2.5, 1.8, 0, 0, TAU);
    ctx.fill();
  }
  // Head
  metalDisc(ctx, 30, -20, 17, k);
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.translate(26 + i * 4, -34);
    ctx.rotate(-1.9 + i * 0.25);
    ctx.fillStyle = metal(ctx, 0, -3, 16, 3, k2);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(8, -4, 16, 0);
    ctx.quadraticCurveTo(8, 4, 0, 0);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = linear(ctx, 0, -26, 0, -13, [[0, '#e0e6ec'], [0.5, '#a0a8b0'], [1, '#4a525a']]);
  ctx.beginPath();
  ctx.moveTo(44, -26);
  ctx.lineTo(64, -19);
  ctx.lineTo(44, -13);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(45, -19.5);
  ctx.lineTo(62, -19);
  ctx.stroke();
  glow(ctx, 35, -24, 12, glowCol, shoddy ? 0.25 : 0.7);
  sphere(ctx, 35, -24, 4.5, glowCol, 1.2);
}

function dagger(ctx: Ctx, k: Metal, glowCol: number, shoddy: boolean): void {
  ctx.save();
  ctx.rotate(-0.22);
  // Blade with a centre ridge
  const steelL = shoddy ? '#b4b6a8' : '#eef3f8', steelR = shoddy ? '#6a6c60' : '#7a8692';
  ctx.fillStyle = linear(ctx, -10, 0, 0, 0, [[0, '#9aa4ae'], [1, steelL]]);
  ctx.beginPath();
  ctx.moveTo(0, -72);
  ctx.lineTo(-9, -48);
  ctx.lineTo(-10, 8);
  ctx.lineTo(0, 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = linear(ctx, 0, 0, 10, 0, [[0, steelR], [1, '#3a424a']]);
  ctx.beginPath();
  ctx.moveTo(0, -72);
  ctx.lineTo(9, -48);
  ctx.lineTo(10, 8);
  ctx.lineTo(0, 8);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(-0.5, -70);
  ctx.lineTo(-9.5, -47);
  ctx.lineTo(-10, 6);
  ctx.stroke();
  // Glowing runes in the fuller
  ctx.shadowColor = css(glowCol, shoddy ? 0.3 : 1);
  ctx.shadowBlur = shoddy ? 2 : 8;
  ctx.strokeStyle = shoddy ? 'rgba(200,190,150,0.6)' : css(mix(glowCol, 0xffffff, 0.45));
  ctx.lineWidth = 1.3;
  ctx.lineCap = 'round';
  const runes = [
    [[0, -4], [0, 4], [3, 1]], [[-2.5, -3], [0, 3], [2.5, -3]], [[0, -4], [0, 4], [-3, 0], [3, 0]], [[-2, -4], [2, 0], [-2, 4]], [[0, -4], [3, -1], [0, 2], [3, 4]],
  ];
  runes.forEach((pts, i) => {
    const y = -2 - i * 10;
    ctx.beginPath();
    pts.forEach(([x, py], j) => (j ? ctx.lineTo(x, y + py) : ctx.moveTo(x, y + py)));
    ctx.stroke();
  });
  ctx.shadowBlur = 0;
  // Curled crossguard
  ctx.strokeStyle = metal(ctx, -34, 4, 34, 16, k);
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-30, 18);
  ctx.quadraticCurveTo(-30, 8, -16, 10);
  ctx.lineTo(16, 10);
  ctx.quadraticCurveTo(30, 8, 30, 18);
  ctx.stroke();
  for (const x of [-30, 30]) sphere(ctx, x, 19, 4, 0xd8a845);
  ctx.fillStyle = metal(ctx, -8, 4, 8, 18, k);
  ctx.beginPath();
  ctx.moveTo(0, 2);
  ctx.lineTo(8, 11);
  ctx.lineTo(0, 20);
  ctx.lineTo(-8, 11);
  ctx.closePath();
  ctx.fill();
  sphere(ctx, 0, 11, 3.4, glowCol, 1.2);
  // Leather grip with wire wrap
  ctx.fillStyle = linear(ctx, -6, 0, 6, 0, [[0, '#5a3418'], [0.4, '#3a2010'], [1, '#1a0c04']]);
  roundRect(ctx, -6, 18, 12, 34, 3);
  ctx.fill();
  ctx.strokeStyle = metal(ctx, -6, 0, 6, 0, k);
  ctx.lineWidth = 1.2;
  for (let y = 21; y < 50; y += 4.5) {
    ctx.beginPath();
    ctx.moveTo(-6, y);
    ctx.lineTo(6, y + 3);
    ctx.stroke();
  }
  // Pommel
  metalDisc(ctx, 0, 58, 8, k);
  glow(ctx, 0, 58, 10, glowCol, 0.5);
  sphere(ctx, 0, 58, 4, glowCol, 1.2);
  ctx.restore();
}

function goggles(ctx: Ctx, k: Metal, glowCol: number, rarity: number): void {
  // Leather strap
  ctx.fillStyle = linear(ctx, 0, -14, 0, 10, [[0, '#7a4a28'], [0.5, '#4a2a14'], [1, '#2a160a']]);
  ctx.beginPath();
  ctx.moveTo(-72, -6);
  ctx.quadraticCurveTo(0, -18, 72, -6);
  ctx.lineTo(72, 9);
  ctx.quadraticCurveTo(0, -3, -72, 9);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,220,170,0.45)';
  ctx.lineWidth = 0.8;
  ctx.setLineDash([2.5, 2]);
  ctx.beginPath();
  ctx.moveTo(-70, -3);
  ctx.quadraticCurveTo(0, -14, 70, -3);
  ctx.moveTo(-70, 6);
  ctx.quadraticCurveTo(0, -6, 70, 6);
  ctx.stroke();
  ctx.setLineDash([]);
  const lens = mix(0x204a58, glowCol, 0.35);
  for (const s of [-1, 1]) {
    const x = s * 28;
    metalDisc(ctx, x, 0, 27, k);
    knurl(ctx, x, 0, 23.5, 27, 60);
    ctx.fillStyle = metal(ctx, x - 21, -21, x + 21, 21, k === 'dull' ? 'dull' : 'bronze');
    ctx.beginPath();
    ctx.arc(x, 0, 21, 0, TAU);
    ctx.fill();
    ctx.fillStyle = radial(ctx, x, 0, 17, [[0, css(mix(lens, 0xffffff, 0.45))], [0.6, css(lens)], [1, css(shade(lens, 0.35))]], x - 5, -5, 1);
    ctx.beginPath();
    ctx.arc(x, 0, 16.5, 0, TAU);
    ctx.fill();
    glassGlint(ctx, x, 0, 17);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.5;
      rivet(ctx, x + Math.cos(a) * 19, Math.sin(a) * 19, 1.3);
    }
  }
  ctx.fillStyle = metal(ctx, -8, -5, 8, 5, k);
  roundRect(ctx, -8, -5, 16, 9, 3);
  ctx.fill();
  rivet(ctx, 0, -0.5, 1.8);
  if (rarity >= 1) {
    // Hinged jeweller's loupe
    ctx.strokeStyle = metal(ctx, 40, -34, 56, -14, k);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(44, -18);
    ctx.lineTo(54, -30);
    ctx.stroke();
    metalDisc(ctx, 56, -34, 9, k);
    ctx.fillStyle = css(mix(lens, 0xffffff, 0.3));
    ctx.beginPath();
    ctx.arc(56, -34, 5.5, 0, TAU);
    ctx.fill();
  }
  if (rarity >= 2) {
    ctx.strokeStyle = css(glowCol, 0.9);
    ctx.lineWidth = 2;
    ctx.shadowColor = css(glowCol);
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.arc(-28, 0, 19, 0, TAU);
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
}

function flask(ctx: Ctx, k: Metal, glowCol: number, r: () => number): void {
  const cy = 20, R = 40;
  // Glass bulb (back)
  ctx.fillStyle = radial(ctx, 0, cy, R, [[0, 'rgba(220,240,250,0.08)'], [0.8, 'rgba(210,235,248,0.18)'], [1, 'rgba(200,230,245,0.45)']]);
  ctx.beginPath();
  ctx.arc(0, cy, R, 0, TAU);
  ctx.fill();
  // Liquid
  const d = -4 + r() * 10;
  const t0 = Math.asin(d / (R - 3));
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, cy, R - 3, t0, Math.PI - t0, false);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = linear(ctx, 0, cy + d, 0, cy + R, [[0, css(mix(glowCol, 0xffffff, 0.35), 0.92)], [1, css(shade(glowCol, 0.4), 0.95)]]);
  ctx.fillRect(-R, cy + d - 2, R * 2, R + 4);
  glow(ctx, 0, cy + 14, 36, mix(glowCol, 0xffffff, 0.3), 0.5);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 0.8;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.arc(-20 + r() * 40, cy + d + 6 + r() * 22, 1 + r() * 2.5, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
  const half = Math.sqrt((R - 3) ** 2 - d * d);
  ctx.fillStyle = css(mix(glowCol, 0xffffff, 0.6), 0.7);
  ctx.beginPath();
  ctx.ellipse(0, cy + d, half, 2.5, 0, 0, TAU);
  ctx.fill();
  // Glass edges and shine
  ctx.strokeStyle = 'rgba(230,245,255,0.6)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, cy, R, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = linear(ctx, -30, 0, -16, 0, [[0, 'rgba(255,255,255,0)'], [0.5, 'rgba(255,255,255,0.5)'], [1, 'rgba(255,255,255,0)']]);
  ctx.beginPath();
  ctx.ellipse(-20, cy - 10, 5, 18, 0.35, 0, TAU);
  ctx.fill();
  // Neck, cork and wax
  ctx.fillStyle = 'rgba(215,238,248,0.3)';
  ctx.fillRect(-10, -38, 20, 24);
  ctx.strokeStyle = 'rgba(230,245,255,0.6)';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(-10, -38, 20, 24);
  ctx.fillStyle = linear(ctx, -11, 0, 11, 0, [[0, '#7a5030'], [0.4, '#c09060'], [1, '#6a4020']]);
  roundRect(ctx, -11, -52, 22, 16, 3);
  ctx.fill();
  ctx.fillStyle = 'rgba(80,50,20,0.5)';
  for (let i = 0; i < 8; i++) ctx.fillRect(-9 + r() * 18, -50 + r() * 12, 1.2, 1.2);
  ctx.fillStyle = radial(ctx, 0, -52, 10, [[0, '#d84a3a'], [1, '#7a1a12']], -3, -55, 1);
  ctx.beginPath();
  ctx.ellipse(0, -53, 12, 5, 0, 0, TAU);
  ctx.moveTo(8, -52);
  ctx.quadraticCurveTo(11, -46, 9, -43);
  ctx.quadraticCurveTo(6, -46, 8, -52);
  ctx.fill();
  // Brass filigree cradle
  ctx.strokeStyle = metal(ctx, -R, cy - R, R, cy + R, k);
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, cy, R + 2, Math.PI * 0.12, Math.PI * 0.88);
  ctx.stroke();
  ctx.lineWidth = 1.8;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * 12, -14);
    ctx.bezierCurveTo(s * 30, -6, s * 42, 20, s * 36, 46);
    ctx.stroke();
  }
  ctx.fillStyle = metal(ctx, -14, -18, 14, -12, k);
  roundRect(ctx, -14, -18, 28, 6, 2);
  ctx.fill();
  // Paper tag
  ctx.strokeStyle = 'rgba(80,60,40,0.8)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(10, -30);
  ctx.quadraticCurveTo(26, -24, 34, -10);
  ctx.stroke();
  ctx.save();
  ctx.translate(36, -4);
  ctx.rotate(0.3);
  ctx.fillStyle = '#efe0bc';
  ctx.beginPath();
  ctx.moveTo(-6, -8);
  ctx.lineTo(10, -8);
  ctx.lineTo(10, 8);
  ctx.lineTo(-6, 8);
  ctx.lineTo(-10, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(60,40,20,0.6)';
  ctx.beginPath();
  ctx.moveTo(-3, -2);
  ctx.lineTo(7, -2);
  ctx.moveTo(-3, 2);
  ctx.lineTo(5, 2);
  ctx.stroke();
  ctx.restore();
}

/** A lacquered music box with its lid thrown open, the brass cylinder and comb inside. */
function musicbox(ctx: Ctx, k: Metal, glowCol: number, shoddy: boolean, rarity: number): void {
  const wood = (x0: number, y0: number, x1: number, y1: number) =>
    linear(ctx, x0, y0, x1, y1, [[0, '#9a4e22'], [0.45, '#6a2e12'], [1, '#3a1606']]);
  // Lid, open and tilted back
  ctx.fillStyle = wood(-50, -62, 50, -10);
  ctx.beginPath();
  ctx.moveTo(-50, -6);
  ctx.lineTo(50, -6);
  ctx.lineTo(42, -58);
  ctx.lineTo(-42, -58);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = linear(ctx, 0, -54, 0, -10, [[0, '#a8283a'], [1, '#5a0e1a']]);
  ctx.beginPath();
  ctx.moveTo(-43, -10);
  ctx.lineTo(43, -10);
  ctx.lineTo(37, -52);
  ctx.lineTo(-37, -52);
  ctx.closePath();
  ctx.fill();
  // A little mirror in the lid
  ctx.fillStyle = radial(ctx, 0, -32, 16, [[0, 'rgba(230,240,250,0.9)'], [1, 'rgba(140,160,180,0.8)']], -5, -38, 1);
  ctx.beginPath();
  ctx.ellipse(0, -31, 13, 15, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = metal(ctx, -14, -46, 14, -16, k);
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Box body
  ctx.fillStyle = wood(-54, -6, 54, 46);
  roundRect(ctx, -54, -6, 108, 50, 4);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,220,170,0.18)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(-50, 4 + i * 8);
    ctx.bezierCurveTo(-20, 1 + i * 8, 20, 8 + i * 8, 50, 3 + i * 8);
    ctx.stroke();
  }
  // Mechanism peeking over the front edge: the pinned cylinder and the comb
  ctx.fillStyle = metal(ctx, -34, -16, 34, -4, k);
  roundRect(ctx, -34, -16, 68, 11, 5);
  ctx.fill();
  ctx.fillStyle = shoddy ? 'rgba(60,50,30,0.6)' : 'rgba(255,245,200,0.9)';
  for (let i = 0; i < 16; i++) ctx.fillRect(-31 + i * 4, -14 + ((i * 7) % 5), 1.2, 1.2);
  // Brass band and corners
  ctx.fillStyle = metal(ctx, -54, -8, 54, -2, k);
  ctx.fillRect(-54, -8, 108, 5);
  for (const [x, y] of [[-50, -2], [50, -2], [-50, 40], [50, 40]]) metalDisc(ctx, x, y, 5, k);
  // Escutcheon and keyhole
  metalDisc(ctx, 0, 22, 8, k);
  ctx.fillStyle = '#1a0e06';
  ctx.beginPath();
  ctx.arc(0, 20, 2.2, 0, TAU);
  ctx.fill();
  ctx.fillRect(-1, 20, 2, 6);
  // Wind-up key on the side
  ctx.strokeStyle = metal(ctx, 54, 14, 72, 26, k);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(54, 20);
  ctx.lineTo(64, 20);
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(70, 20, 5, 8, 0, 0, TAU);
  ctx.stroke();
  if (rarity >= 2) {
    // A tiny aether dancer on a spindle
    ctx.strokeStyle = metal(ctx, -2, -30, 2, -10, k);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(0, -22);
    ctx.stroke();
    glow(ctx, 0, -27, 14, glowCol, shoddy ? 0.25 : 0.7);
    sphere(ctx, 0, -27, 4, glowCol);
  }
}

/** A three-draw brass telescope, eyepiece low on the left, objective up on the right. */
function telescope(ctx: Ctx, k: Metal, glowCol: number, rarity: number): void {
  ctx.save();
  ctx.rotate(-0.55);
  const tube = (x: number, len: number, r: number) => {
    ctx.fillStyle = metal(ctx, x, -r, x, r, k);
    roundRect(ctx, x, -r, len, r * 2, 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,250,220,0.25)';
    ctx.fillRect(x + 2, -r + 2, len - 4, 2);
  };
  tube(-72, 50, 9);
  tube(-26, 48, 11.5);
  tube(18, 46, 14);
  // Leather grip on the middle draw
  ctx.fillStyle = linear(ctx, 0, -12, 0, 12, [[0, '#7a4a28'], [0.5, '#4a2a14'], [1, '#2a160a']]);
  ctx.fillRect(-16, -12, 26, 24);
  ctx.strokeStyle = 'rgba(255,220,170,0.4)';
  ctx.setLineDash([2, 2]);
  ctx.lineWidth = 0.8;
  ctx.strokeRect(-14, -10, 22, 20);
  ctx.setLineDash([]);
  // Rings at the joints
  for (const [x, r] of [[-26, 13], [18, 16], [62, 17], [-72, 11]] as const) {
    ctx.fillStyle = metal(ctx, x - 3, -r, x + 3, r, k);
    roundRect(ctx, x - 3, -r, 6, r * 2, 2);
    ctx.fill();
  }
  // Objective lens
  ctx.fillStyle = radial(ctx, 66, 0, 14, [[0, 'rgba(220,245,255,0.95)'], [0.7, 'rgba(90,150,190,0.9)'], [1, 'rgba(30,60,90,0.9)']], 63, -4, 1);
  ctx.beginPath();
  ctx.ellipse(66, 0, 5, 14, 0, 0, TAU);
  ctx.fill();
  // Eyepiece
  ctx.fillStyle = '#1a120a';
  ctx.beginPath();
  ctx.ellipse(-74, 0, 3, 7, 0, 0, TAU);
  ctx.fill();
  if (rarity >= 1) {
    // Finder scope on top
    tube(10, 30, 4);
    for (const x of [14, 34]) {
      ctx.fillStyle = metal(ctx, x - 2, -16, x + 2, -10, k);
      ctx.fillRect(x - 2, -16, 4, 6);
    }
  }
  if (rarity >= 2) {
    glow(ctx, 40, 0, 16, glowCol, 0.5);
    sphere(ctx, 40, 0, 3.5, glowCol);
  }
  ctx.restore();
}

/** A pocket steam pistol: brass boiler, blued barrel, walnut grip, an aether vial on top. */
function pistol(ctx: Ctx, k: Metal, glowCol: number, shoddy: boolean, rarity: number): void {
  // Walnut grip
  ctx.fillStyle = linear(ctx, -50, 0, -20, 50, [[0, '#8a4a20'], [0.5, '#5a2a10'], [1, '#2e1406']]);
  ctx.beginPath();
  ctx.moveTo(-30, -4);
  ctx.quadraticCurveTo(-44, 20, -58, 46);
  ctx.quadraticCurveTo(-46, 56, -32, 50);
  ctx.quadraticCurveTo(-24, 24, -8, 4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,210,150,0.25)';
  ctx.lineWidth = 0.8;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(-40 + i * 2, 14 + i * 5);
    ctx.lineTo(-28 + i * 2, 10 + i * 5);
    ctx.stroke();
  }
  // Barrel
  const steel: Metal = shoddy ? 'dull' : 'steel';
  ctx.fillStyle = metal(ctx, 0, -18, 0, -2, steel);
  roundRect(ctx, -6, -17, 76, 13, 3);
  ctx.fill();
  ctx.fillStyle = '#0e0c0a';
  ctx.beginPath();
  ctx.arc(70, -10.5, 3.5, 0, TAU);
  ctx.fill();
  // Boiler / frame
  ctx.fillStyle = metal(ctx, -30, -26, -30, 12, k);
  roundRect(ctx, -32, -24, 40, 32, 10);
  ctx.fill();
  for (let i = 0; i < 4; i++) rivet(ctx, -26 + i * 10, -18, 1.4);
  for (let i = 0; i < 4; i++) rivet(ctx, -26 + i * 10, 3, 1.4);
  // Hammer
  ctx.fillStyle = metal(ctx, -40, -34, -30, -20, steel);
  ctx.beginPath();
  ctx.moveTo(-32, -20);
  ctx.lineTo(-40, -32);
  ctx.lineTo(-34, -34);
  ctx.lineTo(-26, -22);
  ctx.closePath();
  ctx.fill();
  // Trigger and guard
  ctx.strokeStyle = metal(ctx, -24, 4, -4, 24, k);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(-14, 12, 10, 0.1, Math.PI * 0.95);
  ctx.stroke();
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-12, 6);
  ctx.quadraticCurveTo(-14, 14, -18, 16);
  ctx.stroke();
  // Pressure gauge on the side
  metalDisc(ctx, -12, -8, 8, k);
  ctx.fillStyle = '#f2e8d0';
  ctx.beginPath();
  ctx.arc(-12, -8, 5.5, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#9a2a18';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-12, -8);
  ctx.lineTo(-9, -11.5);
  ctx.stroke();
  if (rarity >= 1) {
    // Aether vial on top of the frame
    glow(ctx, -10, -32, 16, glowCol, shoddy ? 0.2 : 0.55);
    ctx.fillStyle = css(glowCol, shoddy ? 0.4 : 0.9);
    roundRect(ctx, -18, -38, 16, 10, 4);
    ctx.fill();
    ctx.strokeStyle = metal(ctx, -20, -40, 0, -26, k);
    ctx.lineWidth = 1.5;
    roundRect(ctx, -19, -39, 18, 12, 4);
    ctx.stroke();
  }
}
