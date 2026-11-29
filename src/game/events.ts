import type { Look } from './customers';
import { ITEM_TYPES, type Item, type ItemTypeId } from './items';
import { chance, pick, randInt } from './rng';
import type { GameState } from './state';

/**
 * City events: every few days something happens in the city for two or three days, changing what sells and who
 * comes through the door. A newsboy brings word in the morning; the Notice Board and the HUD show what's on.
 */
export type CityEventId = 'craze' | 'collectors' | 'festival' | 'forgers' | 'slump' | 'fog';

export interface ActiveEvent {
  id: CityEventId;
  /** Last day the event runs (inclusive). */
  until: number;
  /** For a craze: the kind of item everyone wants. */
  typeId?: ItemTypeId;
  /** Shown to the player once, the morning it starts. */
  announced: boolean;
}

interface EventDef {
  name: (e: ActiveEvent) => string;
  news: (e: ActiveEvent) => string[];
  /** One line for the Notice Board and HUD. */
  effect: (e: ActiveEvent) => string;
}

const kind = (e: ActiveEvent) => (e.typeId ? ITEM_TYPES[e.typeId].names[0] : 'Curio');
const plural = (s: string) => (/(ss|ch|sh|x)$/.test(s) ? `${s}es` : /s$/.test(s) ? s : `${s}s`);

export const EVENTS: Record<CityEventId, EventDef> = {
  craze: {
    name: (e) => `The ${kind(e)} Craze`,
    news: (e) => [`Extra, extra! ${plural(kind(e))} are all the rage in the drawing rooms this week!`, `Everyone wants one. Buyers will pay a pretty penny, shopkeeper.`],
    effect: (e) => `${plural(kind(e))} sell for 35% more`,
  },
  collectors: {
    name: () => "The Collectors' Convention",
    news: () => ["Extra! The Collectors' Convention is in town, and their purses are heavy!", 'They want the rare stuff: Rare and Legendary pieces, the finer the better.'],
    effect: () => 'Rare and Legendary pieces sell for 40% more',
  },
  festival: {
    name: () => 'The Festival of Gears',
    news: () => ['Extra! The Festival of Gears fills the streets with visitors!', 'Expect a crowd through your door, shopkeeper.'],
    effect: () => 'Three extra customers a day',
  },
  forgers: {
    name: () => "A Forgers' Ring",
    news: () => ["Extra! The Watch warns of a forgers' ring working the market district!", "Mind what you buy. The Watch is paying double for every forger reported."],
    effect: () => 'More forgeries about; the Watch pays double rewards',
  },
  slump: {
    name: () => 'A Market Slump',
    news: () => ['Extra! Prices tumble as the aether exchange takes a dive!', 'Folk are selling cheap and buying cheaper.'],
    effect: () => 'Sellers ask 20% less; buyers pay 15% less',
  },
  fog: {
    name: () => 'A Pea-souper Fog',
    news: () => ["Extra! A pea-souper fog rolls in off the canals. Can't see your hand in front of your face!", 'Fewer folk out, and the light-fingered love a fog.'],
    effect: () => 'Two fewer customers; more pickpockets',
  },
};

export const NEWSBOY = 'Pip the Newsboy';
export const NEWSBOY_LOOK: Look = {
  species: 'goblin', outfit: 'apron', skin: 0x8aa86a, coat: 0x6a4a24, trim: 0xd8d0c0, hair: 0x2a1b10, eyes: 0x3a2a1a,
  hairStyle: 2, hat: 'cap', mustache: false, beard: false, monocle: false, shifty: false, build: 0.9,
};

export function activeEvent(s: GameState): ActiveEvent | undefined {
  return s.cityEvent && s.cityEvent.until >= s.day ? s.cityEvent : undefined;
}

export function is(s: GameState, id: CityEventId): boolean {
  return activeEvent(s)?.id === id;
}

/** Overnight: the current event may end, and (from day 4) a new one may begin. */
export function rollEvent(s: GameState): void {
  if (s.cityEvent && s.cityEvent.until < s.day) s.cityEvent = undefined;
  if (s.cityEvent || s.day < 4 || !chance(0.22)) return;
  const id = pick<CityEventId>(['craze', 'craze', 'collectors', 'festival', 'forgers', 'slump', 'fog']);
  s.cityEvent = {
    id, until: s.day + randInt(1, 2), announced: false,
    typeId: id === 'craze' ? pick(Object.keys(ITEM_TYPES) as ItemTypeId[]) : undefined,
  };
}

// ------------------------------------------------------------------ effects

export function eventCustomers(s: GameState): number {
  return is(s, 'festival') ? 3 : is(s, 'fog') ? -2 : 0;
}

/** What a buyer will pay for this item, relative to normal. */
export function eventBuyerMult(s: GameState, item: Item): number {
  const e = activeEvent(s);
  if (!e) return 1;
  if (e.id === 'craze' && item.typeId === e.typeId) return 1.35;
  if (e.id === 'collectors' && item.rarity >= 2) return 1.4;
  if (e.id === 'slump') return 0.85;
  return 1;
}

/** What sellers ask, relative to normal. */
export function eventSellerMult(s: GameState): number {
  return is(s, 'slump') ? 0.8 : 1;
}

/** Chance a seller is swapped for one of the ring's forgers. */
export function extraForgerChance(s: GameState): number {
  return is(s, 'forgers') ? 0.25 : 0;
}

export function watchRewardMult(s: GameState): number {
  return is(s, 'forgers') ? 2 : 1;
}

/** Multiplier on how often lingerers turn up, and how likely they are to be thieves. */
export function fogThieves(s: GameState): { often: number; thief: number } {
  return is(s, 'fog') ? { often: 2, thief: 0.15 } : { often: 1, thief: 0 };
}

export function eventLabel(s: GameState): string {
  const e = activeEvent(s);
  if (!e) return '';
  const left = e.until - s.day;
  return `${EVENTS[e.id].name(e)} (${left <= 0 ? 'last day' : `${left + 1} days`})`;
}
