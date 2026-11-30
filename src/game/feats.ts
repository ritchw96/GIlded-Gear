import { RANKS } from './legacy';
import { MAX_LEVEL, shopLevel } from './progression';
import type { GameState } from './state';

/**
 * Achievements. Earned feats are kept in the save (so they travel with a save code) and on the device (so a
 * foreclosure or a new game doesn't lose them). The finest stand as trophies along the shop's window sill.
 */

export type FeatTier = 1 | 2 | 3;
export const FEAT_TIERS = ['', 'Bronze', 'Silver', 'Gold'] as const;

export interface Feat {
  id: string;
  name: string;
  desc: string;
  tier: FeatTier;
  test(s: GameState): boolean;
}

const upgrades = (s: GameState) => Object.values(s.upgrades).reduce((a, b) => a + (b ?? 0), 0);

export const FEATS: Feat[] = [
  // Trade
  { id: 'first-sale', name: 'First Coin', desc: 'Sell your first piece', tier: 1, test: (s) => s.stats.sold >= 1 },
  { id: 'sales-50', name: 'Brisk Trade', desc: 'Sell 50 pieces', tier: 1, test: (s) => s.stats.sold >= 50 },
  { id: 'sales-250', name: 'Merchant Prince', desc: 'Sell 250 pieces', tier: 3, test: (s) => s.stats.sold >= 250 },
  { id: 'big-sale', name: 'Four Figures', desc: 'Sell one piece for 1,000g', tier: 2, test: (s) => s.stats.bestSale >= 1000 },
  { id: 'huge-sale', name: "A King's Ransom", desc: 'Sell one piece for 3,000g', tier: 3, test: (s) => s.stats.bestSale >= 3000 },
  { id: 'rich', name: 'The Strongbox Groans', desc: 'Hold 10,000g at once', tier: 2, test: (s) => s.gold >= 10000 },
  { id: 'legendary', name: 'Pride of the Shelf', desc: 'Have a genuine Legendary in stock', tier: 2, test: (s) => s.inventory.some((i) => i.rarity === 3 && !i.isFake) },
  { id: 'commissions', name: 'At Your Service', desc: 'Complete 5 commissions', tier: 2, test: (s) => s.stats.commissions >= 5 },
  // Forgeries and the Watch
  { id: 'fake-1', name: 'Sharp Eyes', desc: 'Turn away a forgery', tier: 1, test: (s) => s.stats.fakesTurned >= 1 },
  { id: 'fake-50', name: "Nobody's Fool", desc: 'Turn away 50 forgeries', tier: 3, test: (s) => s.stats.fakesTurned >= 50 },
  { id: 'watch', name: 'Friend of the Watch', desc: 'Reach 50 Watch standing', tier: 1, test: (s) => s.watch.standing >= 50 },
  { id: 'wanted-1', name: 'Thief-taker', desc: 'Catch a thief from the Wanted board', tier: 2, test: (s) => s.stats.wanted >= 1 },
  { id: 'wanted-3', name: 'The Board Is Bare', desc: 'Catch three wanted thieves', tier: 3, test: (s) => s.stats.wanted >= 3 },
  // The shop
  { id: 'rep', name: 'Pillar of the City', desc: 'Reach 90 reputation', tier: 2, test: (s) => s.reputation >= 90 },
  { id: 'level-5', name: 'Growing Concern', desc: 'Reach shop level 5', tier: 1, test: (s) => shopLevel(s) >= 5 },
  { id: 'level-10', name: 'Top of the Ladder', desc: 'Reach the highest shop level', tier: 2, test: (s) => shopLevel(s) >= MAX_LEVEL },
  { id: 'upgrades', name: 'A Proper Emporium', desc: 'Own 12 levels of shop improvements', tier: 2, test: (s) => upgrades(s) >= 12 },
  // Nights out
  { id: 'delve', name: 'Into the Dark', desc: 'Delve the Undercroft', tier: 1, test: (s) => s.expeditions.delves >= 1 },
  { id: 'warden', name: 'Vault Breaker', desc: 'Defeat the Vault Warden', tier: 2, test: (s) => s.stats.wardens >= 1 },
  { id: 'behemoth', name: 'Scrap Metal', desc: 'Defeat the Brass Behemoth', tier: 2, test: (s) => s.raids.won >= 1 },
  { id: 'danger', name: 'Danger Money', desc: 'Win a Perilous or Deadly night out', tier: 3, test: (s) => s.stats.tierWins >= 1 },
  { id: 'fair', name: 'Going, Going…', desc: 'Attend the Grand Aether Fair', tier: 1, test: (s) => s.fairs.attended >= 1 },
  // The story
  { id: 'first-debt', name: 'On Account', desc: 'Pay the first instalment on time', tier: 1, test: (s) => s.story.totalPaid > 0 && s.story.stage >= 1 && s.story.missed === 0 },
  { id: 'cleared', name: 'Paid in Full', desc: 'Clear the debt', tier: 2, test: (s) => s.story.cleared && s.story.totalPaid > 0 },
  { id: 'spotless', name: 'Never Late', desc: 'Clear the debt, always on time', tier: 3, test: (s) => s.story.cleared && s.story.totalPaid > 0 && s.story.missed === 0 },
  { id: 'charter', name: 'Guildmaster', desc: 'Be granted the Guild Charter', tier: 3, test: (s) => s.charter.granted },
  { id: 'grand', name: 'Grand Master', desc: 'Reach the highest Guild rank', tier: 3, test: (s) => s.legacy.rank >= RANKS.length },
  { id: 'plus', name: 'Once More, With Feeling', desc: 'Clear the debt in New Game+', tier: 3, test: (s) => s.plus > 0 && s.story.cleared },
];

const KEY = 'gilded-gear-feats';

function onDevice(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function remember(ids: string[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(ids));
  } catch {
    /* storage unavailable */
  }
}

/** Every feat earned, in this save or any other on this device. */
export function earnedFeats(s?: GameState | null): Set<string> {
  return new Set([...onDevice(), ...(s?.feats ?? [])]);
}

/** Records any newly earned feats (in the save and on the device) and returns them. */
export function checkFeats(s: GameState): Feat[] {
  const had = earnedFeats(s);
  const fresh = FEATS.filter((f) => !had.has(f.id) && f.test(s));
  s.feats = FEATS.filter((f) => had.has(f.id) || fresh.includes(f)).map((f) => f.id);
  if (s.feats.length !== onDevice().length) remember(s.feats);
  return fresh;
}

/** The finest earned feats, best first, for the trophies on the window sill. */
export function trophies(s: GameState, max: number): FeatTier[] {
  const had = earnedFeats(s);
  return FEATS.filter((f) => had.has(f.id)).map((f) => f.tier).sort((a, b) => b - a).slice(0, max);
}
