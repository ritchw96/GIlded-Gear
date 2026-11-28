import type { GameState } from './state';

/** Permanent improvements to the shop itself, bought with gold from the day summary. */
export type ShopUpgradeId = 'cases' | 'lamps' | 'sign' | 'window' | 'tea' | 'apprentice';

export interface ShopUpgradeDef {
  id: ShopUpgradeId;
  name: string;
  blurb: string;
  max: number;
  /** Effect at a given level (1-based), for display. */
  effect: (level: number) => string;
  cost: (nextLevel: number) => number;
}

export const SHOP_UPGRADES: ShopUpgradeDef[] = [
  {
    id: 'cases', name: 'Glass Display Cases', max: 2, blurb: 'More room on the shelves for stock.',
    effect: (l) => `${12 + 3 * l} shelf spaces`, cost: (n) => [0, 450, 1100][n],
  },
  {
    id: 'lamps', name: 'Gaslight Chandeliers', max: 3, blurb: 'Stock that gleams sells dearer.',
    effect: (l) => `Buyers pay up to +${6 * l}%`, cost: (n) => [0, 300, 650, 1200][n],
  },
  {
    id: 'sign', name: 'Painted Shop Sign', max: 3, blurb: 'Draws more folk through the door.',
    effect: (l) => `${8 + l} customers a day`, cost: (n) => [0, 350, 750, 1400][n],
  },
  {
    id: 'window', name: 'Window Display', max: 2, blurb: 'Passers-by see what you have for sale.',
    effect: (l) => `+${8 * l}% chance a customer comes to buy`, cost: (n) => [0, 280, 700][n],
  },
  {
    id: 'tea', name: 'Tea Service', max: 2, blurb: 'A cup of tea makes anyone more patient.',
    effect: (l) => `+${l} patience for every customer`, cost: (n) => [0, 220, 600][n],
  },
  {
    id: 'apprentice', name: 'Apprentice Appraiser', max: 1, blurb: 'Checks every hallmark while you talk.',
    effect: () => 'Hallmarks are read for free', cost: () => 900,
  },
];

export type ShopUpgrades = Partial<Record<ShopUpgradeId, number>>;

export function upgradeLevel(s: GameState, id: ShopUpgradeId): number {
  return s.upgrades[id] ?? 0;
}

export function shelfCapacity(s: GameState): number {
  return 12 + 3 * upgradeLevel(s, 'cases');
}

export function customersPerDay(s: GameState): number {
  return 8 + upgradeLevel(s, 'sign');
}

/** Multiplier on what buyers are willing to pay. */
export function buyerBonus(s: GameState): number {
  return 1 + 0.06 * upgradeLevel(s, 'lamps');
}

export function buyerChanceBonus(s: GameState): number {
  return 0.08 * upgradeLevel(s, 'window');
}

export function extraPatience(s: GameState): number {
  return upgradeLevel(s, 'tea');
}

export function hasApprentice(s: GameState): boolean {
  return upgradeLevel(s, 'apprentice') > 0;
}

/** Nightly running costs: lamp oil, wages and rent. Grows as the shop grows. */
export function upkeep(s: GameState): number {
  const levels = Object.values(s.upgrades).reduce((a, b) => a + (b ?? 0), 0);
  return 10 + 2 * Math.min(s.day, 20) + 8 * levels;
}

export function buyUpgrade(s: GameState, u: ShopUpgradeDef): boolean {
  const next = upgradeLevel(s, u.id) + 1;
  if (next > u.max || s.gold < u.cost(next)) return false;
  s.gold -= u.cost(next);
  s.upgrades[u.id] = next;
  s.customersPerDay = customersPerDay(s);
  return true;
}
