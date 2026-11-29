import { generateBidderLook } from './customers';
import type { Look } from './customers';
import { estimateValue, genuineValue, type Item } from './items';
import { niceStep, pick, rand, shuffle } from './rng';
import type { GameState } from './state';

/** Market Events: the Grand Aether Fair, held every few days, where rare stock goes under the gavel. */

export const FAIR_NAME = 'The Grand Aether Fair';
export const FAIR_EVERY = 5;
export const MAX_LOTS = 3;
export const COMMISSION = 0.1;

export function isFairNight(s: GameState): boolean {
  return s.day % FAIR_EVERY === 0 && s.fairs.lastDay !== s.day;
}

export function nextFairDay(s: GameState): number {
  const d = Math.ceil(s.day / FAIR_EVERY) * FAIR_EVERY;
  return d === s.day && s.fairs.lastDay === s.day ? d + FAIR_EVERY : d;
}

export interface Bidder {
  name: string;
  title: string;
  look: Look;
  /** The most this bidder will pay for the current lot. */
  limit: number;
  /** Chance they recognise a forgery when it's talked up or examined. */
  savvy: number;
  /** Leans towards a particular kind of piece (bids a little higher on it). */
  fancy: string;
  out: boolean;
}

const NAMES = ['Lady Ottoline Brasswick', 'Baron Sprocketty', 'Professor Quillon', 'Madame Fenwhistle', 'Sir Alastair Coggeshall',
  'Countess Vell', 'Dr. Ignatz Ember', 'Old Mother Thimble', 'The Duke of Smokestack', 'Archivist Pellwyn', 'Captain Rook Valance'];
const TITLES = ['collector of curios', 'aether magnate', 'museum curator', 'clockwork enthusiast', 'airship captain', 'guild treasurer'];
const FANCIES = ['watch', 'compass', 'lantern', 'bird', 'dagger', 'goggles', 'flask', 'musicbox', 'telescope', 'pistol'];

export function makeBidders(n: number): Bidder[] {
  return shuffle(NAMES).slice(0, n).map((name) => ({
    name, title: pick(TITLES), look: generateBidderLook(), limit: 0, savvy: rand(0.12, 0.45), fancy: pick(FANCIES), out: false,
  }));
}

/** Sets each bidder's secret limit for a lot. Collectors pay well above shop prices for rare, fine pieces. */
export function valueLot(bidders: Bidder[], item: Item, reputation: number): void {
  const gv = genuineValue(item);
  const rarityPull = 1 + 0.18 * item.rarity;
  const fineBonus = item.condition >= 0.95 ? 1.15 : item.condition >= 0.8 ? 1.05 : 0.9;
  const repF = 0.85 + reputation / 250;
  for (const b of bidders) {
    const fancy = b.fancy === item.typeId ? 1.2 : 1;
    b.limit = Math.round(gv * rand(0.9, 1.75) * rarityPull * fineBonus * repF * fancy);
    b.out = false;
  }
}

export function openingBid(item: Item): number {
  return Math.max(5, roundTo(estimateValue(item) * 0.4, bidStep(item)));
}

export function bidStep(item: Item): number {
  return niceStep(Math.max(2, estimateValue(item) * 0.06));
}

function roundTo(n: number, step: number): number {
  return Math.max(step, Math.round(n / step) * step);
}

export const RESERVES: { label: string; frac: number }[] = [
  { label: 'No reserve', frac: 0 },
  { label: '60% of estimate', frac: 0.6 },
  { label: '100% of estimate', frac: 1 },
  { label: '140% of estimate', frac: 1.4 },
];
