import { setColourSafe } from '../theme';

/** Device-level preferences (not part of the save game). Audio volumes live in src/audio/engine.ts. */
const KEY = 'gilded-gear-settings';

export interface Settings {
  /** Camera shake on hits, scandals and traps. */
  shake: boolean;
  /** First-time tips from Hesper's shop manual. */
  tips: boolean;
  /** Larger text for small (phone) screens: ledger, dialogue, notes and the top bar. */
  largeText: boolean;
  /** Blues and ambers instead of greens and reds. */
  colourSafe: boolean;
}

/** Phones and tablets get larger text by default. */
const COARSE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

let cur: Settings = load();

function load(): Settings {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>;
    return { shake: s.shake ?? true, tips: s.tips ?? true, largeText: s.largeText ?? COARSE, colourSafe: s.colourSafe ?? false };
  } catch {
    return { shake: true, tips: true, largeText: COARSE, colourSafe: false };
  }
}

setColourSafe(cur.colourSafe);

export function settings(): Readonly<Settings> {
  return cur;
}

export function setSettings(p: Partial<Settings>): void {
  cur = { ...cur, ...p };
  setColourSafe(cur.colourSafe);
  try {
    localStorage.setItem(KEY, JSON.stringify(cur));
  } catch {
    /* storage unavailable */
  }
}
