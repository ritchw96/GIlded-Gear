import type Phaser from 'phaser';
import type { Look } from '../game/customers';
import { generateItem, type ItemTypeId } from '../game/items';
import { ICON, itemIcon } from '../world/sprites';
import { characterPortrait, characterSheet } from '../world/characters';

/**
 * Dev-only: open the game with #cast to see a lineup of character sprites at 8x,
 * or call showCast([indices]) / showWalk(index) from the browser console.
 */
const base = { skin: 0xe0b48f, coat: 0x6a2a2a, trim: 0xc9a14a, hair: 0x5a3a1e, eyes: 0x4a7a9a, hairStyle: 0, mustache: false, beard: false, monocle: false, shifty: false, build: 1 };

export const CAST: Look[] = [
  { ...base, species: 'human', outfit: 'frock', hat: 'top', mustache: true, hairStyle: 1 },
  { ...base, species: 'human', outfit: 'apron', hat: 'goggles', hair: 0xa8482a, coat: 0x6a3a1a, trim: 0x3f6f8f, hairStyle: 1 },
  { ...base, species: 'elf', outfit: 'robe', hat: 'none', skin: 0xf3e0cc, coat: 0x2a3c5e, trim: 0x7a4f9a, hair: 0xe8e0d0, eyes: 0x7a5aa0 },
  { ...base, species: 'dwarf', outfit: 'apron', hat: 'goggles', skin: 0xd09474, hair: 0xa8482a, beard: true, mustache: true, trim: 0xa8442f },
  { ...base, species: 'goblin', outfit: 'aviator', hat: 'none', skin: 0x7c9c5a, coat: 0x4a3460, trim: 0x3f6f8f, hair: 0x1a1a1a, shifty: true },
  { ...base, species: 'automaton', outfit: 'frock', hat: 'bowler', coat: 0x24504a, trim: 0xd8d0c0, eyes: 0x6fe0ff, monocle: true },
  { ...base, species: 'human', outfit: 'aviator', hat: 'cap', skin: 0x9c6a45, hair: 0x2a1b10, coat: 0x7a3a1a, trim: 0x4f8a43 },
  { ...base, species: 'elf', outfit: 'robe', hat: 'hood', skin: 0xe6c6a6, coat: 0x3a4a2c, trim: 0xc9a14a },
  { ...base, species: 'human', outfit: 'frock', hat: 'none', skin: 0xf1d0b0, hair: 0xd8c08a, coat: 0x2a3c5e, trim: 0xa8442f, hairStyle: 2 },
];

function overlay(c: HTMLCanvasElement): void {
  document.getElementById('cast-preview')?.remove();
  c.id = 'cast-preview';
  Object.assign(c.style, { position: 'fixed', left: '0', top: '0', height: '100vh', zIndex: '99', imageRendering: 'pixelated' });
  c.onclick = () => c.remove();
  document.body.appendChild(c);
}

export function showCast(indices = [0, 1, 2, 3]): void {
  const sc = 8;
  const c = document.createElement('canvas');
  c.width = 48 * sc * indices.length;
  c.height = 72 * sc;
  const x = c.getContext('2d')!;
  x.imageSmoothingEnabled = false;
  x.fillStyle = '#3a3448';
  x.fillRect(0, 0, c.width, c.height);
  indices.forEach((li, i) => x.drawImage(characterPortrait(CAST[li % CAST.length]), i * 48 * sc, 0, 48 * sc, 72 * sc));
  overlay(c);
}

export function showWalk(index = 1): void {
  const sheet = characterSheet(CAST[index % CAST.length]);
  const sc = 5;
  const c = document.createElement('canvas');
  c.width = sheet.width * sc;
  c.height = sheet.height * sc;
  const x = c.getContext('2d')!;
  x.imageSmoothingEnabled = false;
  x.fillStyle = '#3a3448';
  x.fillRect(0, 0, c.width, c.height);
  x.drawImage(sheet, 0, 0, c.width, c.height);
  overlay(c);
}

export function showItems(): void {
  const sc = 8;
  const types: ItemTypeId[] = ['watch', 'compass', 'lantern', 'bird', 'dagger', 'goggles', 'flask', 'musicbox', 'telescope', 'pistol'];
  const c = document.createElement('canvas');
  c.width = ICON * sc * types.length;
  c.height = ICON * sc * 2;
  const x = c.getContext('2d')!;
  x.imageSmoothingEnabled = false;
  x.fillStyle = '#3a3448';
  x.fillRect(0, 0, c.width, c.height);
  types.forEach((t, i) => {
    for (let row = 0; row < 2; row++) {
      const it = generateItem(50);
      it.typeId = t;
      it.rarity = row === 0 ? 0 : 3;
      it.condition = 1;
      it.badChecks = [];
      x.drawImage(itemIcon(it), i * ICON * sc, row * ICON * sc, ICON * sc, ICON * sc);
    }
  });
  overlay(c);
}

/**
 * Test harness: replaces the clock so the game can be fast-forwarded with adv(ms) even when
 * the browser tab is in the background (rAF is throttled there).
 */
export function harness(): (ms: number) => string[] {
  const w = window as unknown as { game: Phaser.Game; adv?: (ms: number) => string[]; __t: number; __fake: number };
  if (w.adv) return w.adv;
  w.__t = performance.now();
  w.__fake = Date.now();
  Date.now = () => w.__fake;
  w.adv = (ms: number) => {
    for (let i = 0; i < ms / 16; i++) {
      w.__t += 16.6;
      w.__fake += 16.6;
      w.game.step(w.__t, 16.6);
    }
    return w.game.scene.getScenes(true).map((s) => s.scene.key);
  };
  return w.adv;
}

/** Starts a fresh day and opens the 3D inspection for the first seller (optionally of a given type). */
export function devInspect(typeId?: ItemTypeId, fake = false): string[] {
  const adv = harness();
  const game = (window as unknown as { game: Phaser.Game }).game;
  localStorage.removeItem('gilded-gear-save-v1');
  if (game.scene.isActive('Title')) {
    const t = game.scene.getScene('Title');
    (t.children.list.find((o) => o.type === 'Container') as Phaser.GameObjects.Container).emit('pointerup');
    adv(1200);
  }
  if (game.scene.isActive('Creator')) {
    (game.scene.getScene('Creator') as unknown as { confirm(): void }).confirm();
    adv(1200);
  }
  const shop = game.scene.getScene('Shop') as unknown as {
    customer?: { intent: string; personality: string; item: ReturnType<typeof generateItem> }; busy: boolean; openInspect(): void;
  };
  for (let i = 0; i < 100 && !(shop.customer && !shop.busy); i++) adv(200);
  const c = shop.customer!;
  c.intent = 'sell';
  c.personality = 'honest';
  if (typeId) c.item.typeId = typeId;
  if (fake) {
    c.item.isFake = true;
    c.item.badChecks = ['mark', 'craft', 'weight'];
  }
  shop.openInspect();
  return adv(2500);
}

Object.assign(window as object, { showCast, showWalk, showItems, harness, devInspect });
if (location.hash === '#cast') showCast();
