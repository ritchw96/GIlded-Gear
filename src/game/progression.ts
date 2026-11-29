import type { GameState } from './state';
import type { ShopUpgradeId } from './upgrades';

/**
 * Shop level: the business grows as you trade. Experience comes from every purchase and sale, forgeries
 * turned away, and nights out. Each level unlocks something new: the night modes first, then the better tools
 * and improvements, so the game opens up a piece at a time instead of all at once.
 */

/** Total experience needed to reach each level (index = level - 1). */
export const LEVEL_XP = [0, 60, 180, 360, 600, 900, 1300, 1800, 2400, 3100];
export const MAX_LEVEL = LEVEL_XP.length;

export type Feature = 'delve' | 'fair' | 'raid' | 'workshop';

/** The level at which each mode or screen opens. */
export const FEATURE_LEVEL: Record<Feature, number> = {
  workshop: 1,
  delve: 2,
  fair: 3,
  raid: 4,
};

export const FEATURE_NAME: Record<Feature, string> = {
  delve: 'Delve the Undercroft',
  fair: 'The Grand Aether Fair',
  raid: 'Raid the Foundry',
  workshop: 'The Workshop',
};

/** Shop improvements that need a bigger, better-known business first. */
export const UPGRADE_LEVEL: Partial<Record<ShopUpgradeId, number>> = {
  window: 2,
  tea: 2,
  apprentice: 4,
  watchdog: 3,
  fork: 5,
  gauge: 6,
};

export interface Progress {
  xp: number;
  /** The level last announced at closing time (so new unlocks are shown once). */
  seenLevel: number;
}

export function shopLevel(s: GameState): number {
  let lv = 1;
  for (let i = 1; i < LEVEL_XP.length; i++) if (s.progress.xp >= LEVEL_XP[i]) lv = i + 1;
  return lv;
}

/** Experience into the current level, and how much the level needs (null at the top level). */
export function levelProgress(s: GameState): { into: number; need: number | null } {
  const lv = shopLevel(s);
  if (lv >= MAX_LEVEL) return { into: s.progress.xp - LEVEL_XP[MAX_LEVEL - 1], need: null };
  return { into: s.progress.xp - LEVEL_XP[lv - 1], need: LEVEL_XP[lv] - LEVEL_XP[lv - 1] };
}

export function unlocked(s: GameState, f: Feature): boolean {
  return shopLevel(s) >= FEATURE_LEVEL[f];
}

export function upgradeUnlocked(s: GameState, id: ShopUpgradeId): boolean {
  return shopLevel(s) >= (UPGRADE_LEVEL[id] ?? 1);
}

/** Experience for the things that grow a business. */
export const XP = {
  buy: 3,
  /** A sale earns a tenth of its price (at least 2). */
  sale: (price: number) => Math.max(2, Math.round(price / 10)),
  forgery: 10,
  /** A lot sold at the Fair: a twentieth of its price. */
  lot: (price: number) => Math.max(5, Math.round(price / 20)),
  delve: (depthReached: number) => 12 + 8 * depthReached,
  raid: (won: boolean) => (won ? 60 : 20),
};

export function gainXp(s: GameState, n: number): void {
  s.progress.xp += Math.max(0, Math.round(n));
}

/** What each level brings, for the closing-time announcement and the progress screen. */
export function unlocksAt(level: number): string[] {
  const out: string[] = [];
  for (const [f, lv] of Object.entries(FEATURE_LEVEL) as [Feature, number][]) if (lv === level && lv > 1) out.push(FEATURE_NAME[f]);
  for (const [id, lv] of Object.entries(UPGRADE_LEVEL) as [ShopUpgradeId, number][]) if (lv === level) out.push(UPGRADE_NAMES[id]);
  if (level === 6) out.push('Perilous raids and delves');
  if (level === 8) out.push('Deadly raids and delves');
  if (level >= 7) out.push(`Buyers pay ${level - 6}% more (renown)`);
  return out;
}

const UPGRADE_NAMES: Record<ShopUpgradeId, string> = {
  cases: 'Glass Display Cases', lamps: 'Gaslight Chandeliers', sign: 'Painted Shop Sign', window: 'Window Display',
  tea: 'Tea Service', apprentice: 'Apprentice Appraiser', watchdog: 'Brass Watchdog', fork: 'Aether Tuning Fork', gauge: 'Gear Gauge',
};

/** From level 7 a well-known shop commands a little more from every buyer. */
export function renownBonus(s: GameState): number {
  return 1 + Math.max(0, shopLevel(s) - 6) * 0.01;
}

/** Levels reached since the last closing-time announcement (and marks them seen). */
export function newLevels(s: GameState): number[] {
  const lv = shopLevel(s);
  const out: number[] = [];
  for (let l = s.progress.seenLevel + 1; l <= lv; l++) out.push(l);
  s.progress.seenLevel = Math.max(s.progress.seenLevel, lv);
  return out;
}

// ------------------------------------------------------------------ danger tiers for nights out

export interface Tier {
  name: string;
  blurb: string;
  /** Shop level needed. */
  level: number;
  /** Raid monsters' health and damage. */
  hp: number;
  dmg: number;
  /** Raid materials multiplier. */
  loot: number;
  /** Undercroft: foes and relics behave as if this many depths deeper. */
  depth: number;
}

export const TIERS: Tier[] = [
  { name: 'Ordinary', blurb: 'The usual dangers and the usual rewards.', level: 1, hp: 1, dmg: 1, loot: 1, depth: 0 },
  { name: 'Perilous', blurb: 'Tougher foes. More materials, rarer relics, more coin.', level: 6, hp: 1.6, dmg: 1.25, loot: 1.6, depth: 1 },
  { name: 'Deadly', blurb: 'Only for the well-equipped. The richest hauls of all.', level: 8, hp: 2.3, dmg: 1.5, loot: 2.3, depth: 2 },
];

export function maxTier(s: GameState): number {
  let t = 0;
  TIERS.forEach((x, i) => { if (shopLevel(s) >= x.level) t = i; });
  return t;
}
