import type { World } from './World';

let current: World | null = null;

export function setWorld(w: World): void {
  current = w;
}

/** The shared HD-2D world rendered behind the Phaser UI. */
export function world(): World {
  if (!current) throw new Error('World not created yet');
  return current;
}
