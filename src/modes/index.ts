import Phaser from 'phaser';
import { world } from '../world';

/**
 * The night modes (raids, delves and the Fair) are split into their own bundles and only downloaded the
 * first time they're played (or prefetched once the game is idle), so the shop opens faster.
 */
export type ModeKey = 'Raid' | 'Expedition' | 'Auction';

const LOADERS = {
  Raid: () => import('./raid'),
  Expedition: () => import('./expedition'),
  Auction: () => import('./auction'),
} as const;

const SLOT = { Raid: 'raid', Expedition: 'delve', Auction: 'auction' } as const;

const loading = new Map<ModeKey, Promise<void>>();

export function isMode(key: string): key is ModeKey {
  return key in LOADERS;
}

/** Downloads a mode (once) and registers its scene and 3D world. */
export function ensureMode(game: Phaser.Game, key: ModeKey): Promise<void> {
  let p = loading.get(key);
  if (!p) {
    p = LOADERS[key]().then((m) => {
      const w = world();
      w.attach(SLOT[key], new m.WorldClass(w.renderer));
      if (!game.scene.getScene(key)) game.scene.add(key, m.SceneClass, false);
    });
    // Let a failed download (e.g. offline before it was ever cached) be retried.
    p.catch(() => loading.delete(key));
    loading.set(key, p);
  }
  return p;
}

/** Starts a mode scene from another scene, loading it first if needed. */
export async function startMode(from: Phaser.Scene, key: ModeKey, data?: object): Promise<void> {
  await ensureMode(from.game, key);
  from.scene.start(key, data);
}

/** Fetches every mode in the background once the game is idle, so starting one later is instant. */
export function prefetchModes(game: Phaser.Game): void {
  // The timeout makes sure it still happens on busy or backgrounded pages that never go idle.
  const idle = (f: () => void) => ('requestIdleCallback' in window ? window.requestIdleCallback(f, { timeout: 4000 }) : setTimeout(f, 3000));
  idle(() => (Object.keys(LOADERS) as ModeKey[]).forEach((k) => void ensureMode(game, k).catch(() => undefined)));
}
