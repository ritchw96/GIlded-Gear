import type { ToolSet } from './items';
import { renownBonus, upgradeUnlocked } from './progression';
import type { GameState } from './state';

/** Permanent improvements to the shop itself, bought with gold from the day summary. */
export type ShopUpgradeId = 'cases' | 'lamps' | 'sign' | 'window' | 'tea' | 'apprentice' | 'watchdog' | 'fork' | 'gauge';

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
    effect: (l) => `${12 + 3 * l} shelf spaces`, cost: (n) => [0, 320, 850][n],
  },
  {
    id: 'lamps', name: 'Gaslight Chandeliers', max: 3, blurb: 'Stock that gleams sells dearer.',
    effect: (l) => `Buyers pay up to +${8 * l}%`, cost: (n) => [0, 220, 480, 950][n],
  },
  {
    id: 'sign', name: 'Painted Shop Sign', max: 3, blurb: 'Draws more folk through the door.',
    effect: (l) => `${8 + l} customers a day`, cost: (n) => [0, 260, 560, 1050][n],
  },
  {
    id: 'window', name: 'Window Display', max: 2, blurb: 'Passers-by see what you have for sale.',
    effect: (l) => `+${8 * l}% chance a customer comes to buy`, cost: (n) => [0, 200, 520][n],
  },
  {
    id: 'tea', name: 'Tea Service', max: 2, blurb: 'A cup of tea makes anyone more patient.',
    effect: (l) => `+${l} patience for every customer`, cost: (n) => [0, 160, 420][n],
  },
  {
    id: 'apprentice', name: 'Apprentice Appraiser', max: 1, blurb: 'Checks every hallmark while you talk.',
    effect: () => 'Hallmarks are read for free', cost: () => 650,
  },
  {
    id: 'watchdog', name: 'Brass Watchdog', max: 1, blurb: 'Growls at anyone with light fingers.',
    effect: () => 'Warns you when a browser is a pickpocket', cost: () => 380,
  },
  {
    id: 'fork', name: 'Aether Tuning Fork', max: 1, blurb: 'Fakes ring hollow when struck.',
    effect: () => 'New test: catches master forgeries', cost: () => 380,
  },
  {
    id: 'gauge', name: 'Gear Gauge', max: 1, blurb: 'Counts the teeth on clockwork.',
    effect: () => 'New test for clockwork pieces', cost: () => 480,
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
  return (1 + 0.08 * upgradeLevel(s, 'lamps')) * renownBonus(s);
}

export function buyerChanceBonus(s: GameState): number {
  return 0.08 * upgradeLevel(s, 'window');
}

export function extraPatience(s: GameState): number {
  return upgradeLevel(s, 'tea');
}

export function tools(s: GameState): ToolSet {
  return { fork: upgradeLevel(s, 'fork') > 0, gauge: upgradeLevel(s, 'gauge') > 0 };
}

export function hasApprentice(s: GameState): boolean {
  return upgradeLevel(s, 'apprentice') > 0;
}

/** Nightly running costs: lamp oil, wages and rent. Grows as the shop grows. */
export function upkeep(s: GameState): number {
  const levels = Object.values(s.upgrades).reduce((a, b) => a + (b ?? 0), 0);
  return 10 + 2 * Math.min(s.day, 20) + 3 * levels;
}

export function buyUpgrade(s: GameState, u: ShopUpgradeDef): boolean {
  const next = upgradeLevel(s, u.id) + 1;
  if (next > u.max || s.gold < u.cost(next) || !upgradeUnlocked(s, u.id)) return false;
  s.gold -= u.cost(next);
  s.upgrades[u.id] = next;
  s.customersPerDay = customersPerDay(s);
  return true;
}
