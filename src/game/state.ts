import type { Look } from './customers';
import type { Item } from './items';
import type { MaterialBag } from './materials';
import type { GearLevels } from './workshop';
import type { KitLevels } from './expedition';
import { customersPerDay, upkeep, type ShopUpgrades } from './upgrades';
import { clamp } from './rng';
import { collectDebt, freshStory, type StoryState } from './story';
import type { CharterState, LifetimeStats } from './charter';
import { LEVEL_XP, type Progress } from './progression';

const SAVE_KEY = 'gilded-gear-save-v1';

export interface DayLog {
  startGold: number;
  startRep: number;
  bought: number;
  sold: number;
  spent: number;
  earned: number;
  fakesBought: number;
  fakesSpotted: number;
}

export interface Player {
  name: string;
  look: Look;
}

/** The default shopkeeper until the character creator exists. */
export function defaultPlayer(): Player {
  return {
    name: 'Shopkeeper',
    look: {
      species: 'human', outfit: 'apron', skin: 0xe0b48f, coat: 0x6a3a1a, trim: 0x3f6f8f, hair: 0xa8482a, eyes: 0x4a7a9a,
      hairStyle: 1, hat: 'goggles', mustache: false, beard: false, monocle: false, shifty: false, build: 1,
    },
  };
}

export interface GameState {
  version: 1;
  player: Player;
  day: number;
  gold: number;
  reputation: number;
  inventory: Item[];
  customersPerDay: number;
  customerIndex: number;
  log: DayLog;
  /** Crafting materials brought back from raids. */
  materials: MaterialBag;
  raids: { fought: number; won: number };
  /** Permanent raid gear bought in the Workshop. */
  gear: GearLevels;
  /** Shop and business upgrades. */
  upgrades: ShopUpgrades;
  /** Expedition kit (lantern, lockpicks, armour...). */
  kit: KitLevels;
  expeditions: { delves: number; deepest: number };
  /** Market Events: auctions attended, best price fetched, and the day of the last fair. */
  fairs: { attended: number; best: number; lastDay: number };
  /** The inherited debt and its instalments. */
  story: StoryState;
  /** Tutorial progress: false until the guided first day is finished or skipped. */
  tutorialDone: boolean;
  /** The Guild Charter (the second act, after the debt). */
  charter: CharterState;
  stats: LifetimeStats;
  /** Shop level experience (unlocks modes and improvements). */
  progress: Progress;
  /** True the day after a night out: the shop opens late with fewer customers. */
  lateStart?: boolean;
}

export function freshLog(s: Pick<GameState, 'gold' | 'reputation'>): DayLog {
  return { startGold: s.gold, startRep: s.reputation, bought: 0, sold: 0, spent: 0, earned: 0, fakesBought: 0, fakesSpotted: 0 };
}

export function newGame(): GameState {
  const base = { gold: 600, reputation: 40 };
  return {
    version: 1, player: defaultPlayer(), day: 1, ...base, inventory: [], customersPerDay: 8, customerIndex: 0, log: freshLog(base),
    materials: {}, raids: { fought: 0, won: 0 }, gear: {}, upgrades: {}, kit: {},
    expeditions: { delves: 0, deepest: 0 }, fairs: { attended: 0, best: 0, lastDay: 0 },
    story: freshStory(), tutorialDone: false,
    charter: { seals: [], granted: false }, stats: { bestSale: 0, fakesTurned: 0, wardens: 0 },
    progress: { xp: 0, seenLevel: 1 },
  };
}

/** Customers lost the morning after a night out (you open late, bleary-eyed). */
export const LATE_START_PENALTY = 3;

/** Ends the night: pays the upkeep and any instalment due, then opens the next day. */
export function startNextDay(s: GameState, opts: { late?: boolean } = {}): void {
  s.gold = Math.max(0, s.gold - upkeep(s));
  collectDebt(s);
  s.day += 1;
  s.lateStart = !!opts.late;
  s.customersPerDay = customersPerDay(s) - (s.lateStart ? LATE_START_PENALTY : 0);
  s.customerIndex = 0;
  s.log = freshLog(s);
}

export function changeRep(s: GameState, delta: number): void {
  s.reputation = clamp(Math.round(s.reputation + delta), 0, 100);
}

export function save(s: GameState): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(s));
  } catch {
    // Storage may be unavailable (private mode); the game still runs.
  }
}

export function load(): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as GameState;
    if (!s || s.version !== 1) return null;
    s.player ??= defaultPlayer();
    s.materials ??= {};
    s.raids ??= { fought: 0, won: 0 };
    s.gear ??= {};
    s.upgrades ??= {};
    s.kit ??= {};
    s.expeditions ??= { delves: 0, deepest: 0 };
    s.fairs ??= { attended: 0, best: 0, lastDay: 0 };
    // Saves from before the debt existed: well-established shops start debt-free.
    s.story ??= { ...freshStory(), introSeen: s.day > 1, cleared: s.day > 6 };
    s.tutorialDone ??= true;
    s.charter ??= { seals: [], granted: false };
    s.stats ??= { bestSale: s.fairs.best, fakesTurned: 0, wardens: 0 };
    // Shops from before shop levels keep every mode they already had (level 4).
    s.progress ??= s.day > 1 ? { xp: LEVEL_XP[3], seenLevel: 4 } : { xp: 0, seenLevel: 1 };
    return s;
  } catch {
    return null;
  }
}

export function clearSave(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    /* ignore */
  }
}
