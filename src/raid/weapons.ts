import { shuffle } from '../game/rng';

export type WeaponId = 'pistol' | 'tesla' | 'gears' | 'flask' | 'aura';
export type PassiveId = 'vigour' | 'boots' | 'magnet' | 'might' | 'haste';

export const MAX_WEAPONS = 4;
export const MAX_LEVEL = 5;

export const WEAPONS: Record<WeaponId, { name: string; blurb: string; levels: string[] }> = {
  pistol: {
    name: 'Steam Pistol', blurb: 'Fires scalding bolts at the nearest foe.',
    levels: ['', '+30% damage', '+1 bolt', 'Faster reload', 'Bolts pierce, +1 bolt'],
  },
  tesla: {
    name: 'Tesla Coil', blurb: 'Lightning arcs between nearby enemies.',
    levels: ['', '+1 chain', '+30% damage', '+1 chain, longer reach', 'Twin strikes'],
  },
  gears: {
    name: 'Gear Saws', blurb: 'Spinning saw-gears orbit you, shredding anything they touch.',
    levels: ['', '+1 gear', '+30% damage', '+1 gear, wider orbit', '+2 gears'],
  },
  flask: {
    name: 'Alchemist Flask', blurb: 'Lobs flasks that leave a burning green pool.',
    levels: ['', 'Bigger pools', '+1 flask', '+40% damage', 'Pools last longer, +1 flask'],
  },
  aura: {
    name: 'Aether Aura', blurb: 'A pulsing ring of aether burns enemies close to you.',
    levels: ['', 'Wider ring', '+40% damage', 'Faster pulses', 'Much wider ring'],
  },
};

export const PASSIVES: Record<PassiveId, { name: string; blurb: string }> = {
  vigour: { name: 'Brass Ribcage', blurb: '+20 max health, and heal 20.' },
  boots: { name: 'Steam Boots', blurb: '+10% move speed.' },
  magnet: { name: 'Lodestone Charm', blurb: '+35% pickup range.' },
  might: { name: 'Whetted Edge', blurb: '+12% damage for all weapons.' },
  haste: { name: 'Overclocked Springs', blurb: 'Weapons fire 8% faster.' },
};

export type Upgrade =
  | { kind: 'weapon'; id: WeaponId; level: number }
  | { kind: 'passive'; id: PassiveId; level: number }
  | { kind: 'heal' };

export interface Loadout {
  weapons: Partial<Record<WeaponId, number>>;
  passives: Partial<Record<PassiveId, number>>;
}

export function upgradeTitle(u: Upgrade): string {
  if (u.kind === 'heal') return 'Hot Tea & Biscuits';
  if (u.kind === 'weapon') return u.level === 1 ? WEAPONS[u.id].name : `${WEAPONS[u.id].name} ${roman(u.level)}`;
  return u.level === 1 ? PASSIVES[u.id].name : `${PASSIVES[u.id].name} ${roman(u.level)}`;
}

export function upgradeText(u: Upgrade): string {
  if (u.kind === 'heal') return 'Restore 40 health. Everything else is maxed out!';
  if (u.kind === 'weapon') return u.level === 1 ? `New weapon. ${WEAPONS[u.id].blurb}` : WEAPONS[u.id].levels[u.level - 1];
  return PASSIVES[u.id].blurb;
}

function roman(n: number): string {
  return ['', 'I', 'II', 'III', 'IV', 'V'][n] ?? String(n);
}

/** Three random choices offered on level-up. */
export function rollUpgrades(l: Loadout): Upgrade[] {
  const pool: Upgrade[] = [];
  const owned = Object.keys(l.weapons).length;
  for (const id of Object.keys(WEAPONS) as WeaponId[]) {
    const lv = l.weapons[id] ?? 0;
    if (lv === 0 && owned < MAX_WEAPONS) pool.push({ kind: 'weapon', id, level: 1 });
    else if (lv > 0 && lv < MAX_LEVEL) pool.push({ kind: 'weapon', id, level: lv + 1 });
  }
  for (const id of Object.keys(PASSIVES) as PassiveId[]) {
    const lv = l.passives[id] ?? 0;
    if (lv < MAX_LEVEL) pool.push({ kind: 'passive', id, level: lv + 1 });
  }
  const picks = shuffle(pool).slice(0, 3);
  while (picks.length < 3) picks.push({ kind: 'heal' });
  return picks;
}
