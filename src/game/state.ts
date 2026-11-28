import type { Look } from './customers';
import type { Item } from './items';
import type { MaterialBag } from './materials';
import type { GearLevels } from './workshop';
import { clamp } from './rng';

export const MAX_INVENTORY = 12;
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
}

export function freshLog(s: Pick<GameState, 'gold' | 'reputation'>): DayLog {
  return { startGold: s.gold, startRep: s.reputation, bought: 0, sold: 0, spent: 0, earned: 0, fakesBought: 0, fakesSpotted: 0 };
}

export function newGame(): GameState {
  const base = { gold: 600, reputation: 40 };
  return {
    version: 1, player: defaultPlayer(), day: 1, ...base, inventory: [], customersPerDay: 8, customerIndex: 0, log: freshLog(base),
    materials: {}, raids: { fought: 0, won: 0 }, gear: {},
  };
}

export function startNextDay(s: GameState): void {
  s.day += 1;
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
