import type { GameState } from './state';

/**
 * The second act. Once the debt is paid, the Brasswrights' Guild offers The Gilded Gear a charter: earn seven
 * Guild Seals by proving yourself across every part of the trade. Each seal pays a stipend; all seven make you
 * a Guildmaster (a closing letter), and the shop carries on as long as you like.
 */

export const GUILD = "The Brasswrights' Guild";
export const SEAL_STIPEND = 200;

export interface Objective {
  id: string;
  name: string;
  desc: string;
  progress(s: GameState): [number, number];
}

const upgradeLevels = (s: GameState) => Object.values(s.upgrades).reduce((a, b) => a + (b ?? 0), 0);

export const OBJECTIVES: Objective[] = [
  { id: 'rep', name: 'A Name in the City', desc: 'Reach 80 reputation', progress: (s) => [s.reputation, 80] },
  { id: 'sale', name: 'The Big Sale', desc: 'Sell a single piece for 1,000g or more', progress: (s) => [s.stats.bestSale, 1000] },
  { id: 'fakes', name: "Forger's Bane", desc: 'Turn away 15 forgeries', progress: (s) => [s.stats.fakesTurned, 15] },
  { id: 'warden', name: 'Vault Breaker', desc: 'Defeat the Vault Warden in the Undercroft', progress: (s) => [s.stats.wardens, 1] },
  { id: 'behemoth', name: 'Foundry Hero', desc: 'Defeat the Brass Behemoth in a raid', progress: (s) => [s.raids.won, 1] },
  { id: 'shop', name: 'A Proper Emporium', desc: 'Own 12 levels of shop improvements', progress: (s) => [upgradeLevels(s), 12] },
  { id: 'vault', name: 'The Gilded Vault', desc: 'Hold 8,000g at closing time', progress: (s) => [s.gold, 8000] },
];

export interface CharterState {
  seals: string[];
  granted: boolean;
}

export interface LifetimeStats {
  /** Highest single price fetched, in the shop or at the Fair. */
  bestSale: number;
  fakesTurned: number;
  wardens: number;
  /** Everything ever taken in sales, in the shop and at the Fair. */
  earned: number;
  sold: number;
  commissions: number;
  /** Thieves from the Wanted board caught. */
  wanted: number;
  /** Raids and delves won at Perilous or Deadly. */
  tierWins: number;
}

export function freshStats(): LifetimeStats {
  return { bestSale: 0, fakesTurned: 0, wardens: 0, earned: 0, sold: 0, commissions: 0, wanted: 0, tierWins: 0 };
}

export function charterOpen(s: GameState): boolean {
  return s.story.cleared;
}

export function recordSale(s: GameState, price: number): void {
  s.stats.bestSale = Math.max(s.stats.bestSale, price);
  s.stats.earned += price;
  s.stats.sold++;
}

/**
 * Awards any newly earned seals (called at closing time). Pays the stipend for each, and when the last one is
 * earned, queues the Guildmaster letter for the next morning. Returns the objectives just completed.
 */
export function awardSeals(s: GameState): Objective[] {
  if (!charterOpen(s) || s.charter.granted) return [];
  const fresh = OBJECTIVES.filter((o) => {
    if (s.charter.seals.includes(o.id)) return false;
    const [cur, need] = o.progress(s);
    return cur >= need;
  });
  for (const o of fresh) {
    s.charter.seals.push(o.id);
    s.gold += SEAL_STIPEND;
  }
  if (s.charter.seals.length >= OBJECTIVES.length) {
    s.charter.granted = true;
    s.story.event = { kind: 'charter', amount: 0, day: s.day };
  }
  return fresh;
}
