/** Device-level preferences (not part of the save game). Audio volumes live in src/audio/engine.ts. */
const KEY = 'gilded-gear-settings';

export interface Settings {
  /** Camera shake on hits, scandals and traps. */
  shake: boolean;
}

let cur: Settings = load();

function load(): Settings {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>;
    return { shake: s.shake ?? true };
  } catch {
    return { shake: true };
  }
}

export function settings(): Readonly<Settings> {
  return cur;
}

export function setSettings(p: Partial<Settings>): void {
  cur = { ...cur, ...p };
  try {
    localStorage.setItem(KEY, JSON.stringify(cur));
  } catch {
    /* storage unavailable */
  }
}
