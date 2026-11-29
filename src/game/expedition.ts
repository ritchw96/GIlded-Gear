import { ITEM_TYPES, RARITY_MULT, generateItem, type Item, type Rarity } from './items';
import { MATERIAL_ORDER, type MaterialBag, type MaterialId } from './materials';
import { chance, pick, rand, randInt, weighted } from './rng';
import type { GameState } from './state';
import type { Cost } from './workshop';

/**
 * Expedition Mode: delve the Undercroft beneath the city room by room, picking doors,
 * fighting turn-based battles, picking locks and hauling relics back to the shop.
 */

// ------------------------------------------------------------------ kit (permanent upgrades)

export type KitId = 'lantern' | 'picks' | 'cuirass' | 'sabre' | 'satchel' | 'tonic';
export type KitLevels = Partial<Record<KitId, number>>;

export interface KitDef {
  id: KitId;
  name: string;
  max: number;
  effect: (level: number) => string;
  cost: (nextLevel: number) => Cost;
}

export const KIT: KitDef[] = [
  { id: 'sabre', name: 'Steam-Driven Sabre', max: 5, effect: (l) => `${atk(l)} attack`, cost: (n) => ({ gold: 40 * n, mats: { cogs: 3 * n, fang: n } }) },
  { id: 'cuirass', name: 'Brass Cuirass', max: 5, effect: (l) => `${hpFor(l)} health`, cost: (n) => ({ gold: 35 * n, mats: { cogs: 4 * n, core: n } }) },
  { id: 'lantern', name: 'Aether Lantern', max: 3, effect: (l) => `See ${[25, 55, 80, 100][l]}% of rooms ahead; traps hurt less`, cost: (n) => ({ gold: 50 * n, mats: { aether: 2 * n } }) },
  { id: 'picks', name: 'Lockpick Roll', max: 3, effect: (l) => `${picksFor(l)} picks, wider sweet spots`, cost: (n) => ({ gold: 30 * n, mats: { fang: 2 * n } }) },
  { id: 'satchel', name: 'Explorer\'s Satchel', max: 3, effect: (l) => `Carry ${3 + l} relics`, cost: (n) => ({ gold: 60 * n, mats: { fang: n, cogs: 2 * n } }) },
  { id: 'tonic', name: 'Tonic Bandolier', max: 3, effect: (l) => `${1 + l} healing tonics per delve`, cost: (n) => ({ gold: 45 * n, mats: { aether: n, core: n } }) },
];

export function kitLevel(s: GameState, id: KitId): number {
  return s.kit[id] ?? 0;
}

const atk = (l: number) => 10 + 4 * l;
const hpFor = (l: number) => 60 + 15 * l;
const picksFor = (l: number) => 3 + l;

// ------------------------------------------------------------------ the dungeon

export const DEPTHS = [
  { name: 'The Old Cellars', tint: 0xffa060, fog: 0x140c0a, monsters: ['cogling', 'gremlin'] as MonsterKind[] },
  { name: 'The Catacombs', tint: 0x80a0ff, fog: 0x0a0c16, monsters: ['gremlin', 'wisp'] as MonsterKind[] },
  { name: 'The Sunken Foundry', tint: 0xff7040, fog: 0x160a08, monsters: ['wisp', 'golem', 'cogling'] as MonsterKind[] },
  { name: 'The Aether Vault', tint: 0xb080ff, fog: 0x100a18, monsters: ['golem', 'wisp'] as MonsterKind[] },
];
export const ROOMS_PER_DEPTH = 4;
export const WARDEN = 'The Vault Warden';

export type MonsterKind = 'cogling' | 'gremlin' | 'wisp' | 'golem' | 'behemoth';
export type RoomKind = 'monster' | 'chest' | 'trap' | 'salvage' | 'shrine' | 'relic' | 'stairs' | 'warden';

export const ROOM_INFO: Record<RoomKind, { name: string; icon: string }> = {
  monster: { name: 'Monster', icon: '⚔' },
  chest: { name: 'Locked Chest', icon: '▣' },
  trap: { name: 'Trapped Hall', icon: '⚠' },
  salvage: { name: 'Salvage', icon: '⚙' },
  shrine: { name: 'Aether Shrine', icon: '✧' },
  relic: { name: 'Relic Plinth', icon: '♛' },
  stairs: { name: 'Stairs Down', icon: '▼' },
  warden: { name: WARDEN, icon: '☠' },
};

export interface Room {
  kind: RoomKind;
  /** Whether the lantern lit this doorway (its contents are known before entering). */
  seen: boolean;
  monster?: MonsterKind;
}

export function rollRoom(depth: number, lantern: number, kind?: RoomKind): Room {
  const k = kind ?? weighted<RoomKind>([['monster', 38], ['chest', 22], ['trap', 13], ['salvage', 14], ['shrine', 7], ['relic', 6]]);
  const room: Room = { kind: k, seen: chance([0.25, 0.55, 0.8, 1][lantern] ?? 1) };
  if (k === 'monster') room.monster = pick(DEPTHS[Math.min(depth, DEPTHS.length - 1)].monsters);
  if (k === 'warden') room.monster = 'behemoth';
  return room;
}

// ------------------------------------------------------------------ combat

export interface Foe {
  kind: MonsterKind;
  name: string;
  hp: number;
  maxHp: number;
  dmg: number;
  /** What it will do next turn (shown to the player). */
  intent: 'attack' | 'heavy' | 'dodge';
  elite: boolean;
}

const FOES: Record<MonsterKind, { name: string; hp: number; dmg: number; heavy: number; dodge: number }> = {
  cogling: { name: 'Cogling', hp: 22, dmg: 5, heavy: 0.15, dodge: 0.1 },
  gremlin: { name: 'Gremlin', hp: 30, dmg: 7, heavy: 0.2, dodge: 0.2 },
  wisp: { name: 'Aether Wisp', hp: 26, dmg: 8, heavy: 0.15, dodge: 0.35 },
  golem: { name: 'Rust Golem', hp: 64, dmg: 11, heavy: 0.35, dodge: 0 },
  behemoth: { name: WARDEN, hp: 200, dmg: 15, heavy: 0.35, dodge: 0 },
};

export function makeFoe(kind: MonsterKind, depth: number): Foe {
  const f = FOES[kind];
  const elite = kind !== 'behemoth' && depth >= 1 && chance(0.12 + depth * 0.05);
  const warden = kind === 'behemoth';
  const mult = (warden ? 1 + 0.15 * depth : 1 + 0.35 * depth) * (elite ? 1.5 : 1);
  const hp = Math.round(f.hp * mult);
  const foe: Foe = { kind, name: elite ? `Elite ${f.name}` : f.name, hp, maxHp: hp, dmg: Math.round(f.dmg * (warden ? 1 + 0.1 * depth : 1 + 0.3 * depth) * (elite ? 1.25 : 1)), intent: 'attack', elite };
  nextIntent(foe);
  return foe;
}

export function nextIntent(f: Foe): void {
  const d = FOES[f.kind];
  f.intent = weighted([['attack', 1 - d.heavy - d.dodge], ['heavy', d.heavy], ['dodge', d.dodge]]);
}

export type Action = 'strike' | 'heavy' | 'brace' | 'tonic' | 'flee';

export interface TurnResult {
  /** Damage dealt to the foe (0 on a miss). */
  dealt: number;
  missed: boolean;
  /** Damage the player takes. */
  taken: number;
  healed: number;
  fled: boolean;
  /** Text lines for the log. */
  lines: string[];
}

/** Resolves one combat turn. Mutates the run (hp, tonics) and the foe. */
export function resolveTurn(run: Run, f: Foe, a: Action): TurnResult {
  const r: TurnResult = { dealt: 0, missed: false, taken: 0, healed: 0, fled: false, lines: [] };
  const intent = f.intent;
  const atkV = run.atk;
  let guard = 1;

  if (a === 'strike' || a === 'heavy') {
    const heavy = a === 'heavy';
    const hitChance = (heavy ? 0.7 : 0.95) - (intent === 'dodge' ? 0.45 : 0);
    if (Math.random() < hitChance) {
      r.dealt = Math.round(atkV * (heavy ? 2 : 1) * rand(0.85, 1.15));
      f.hp = Math.max(0, f.hp - r.dealt);
      r.lines.push(heavy ? `A crushing blow! ${r.dealt} damage.` : `You strike for ${r.dealt}.`);
    } else {
      r.missed = true;
      r.lines.push(intent === 'dodge' ? `The ${f.name} darts aside!` : 'Your swing goes wide.');
    }
  } else if (a === 'brace') {
    guard = 0.25;
    r.lines.push('You brace behind your cuirass.');
  } else if (a === 'tonic') {
    run.tonics--;
    r.healed = Math.min(run.maxHp - run.hp, Math.round(run.maxHp * 0.45));
    run.hp += r.healed;
    r.lines.push(`You gulp a tonic: +${r.healed} health.`);
  } else if (a === 'flee') {
    r.fled = true;
    if (chance(0.5)) {
      r.taken = Math.round(f.dmg * 0.6);
      run.hp = Math.max(0, run.hp - r.taken);
      r.lines.push(`You flee, taking a parting blow (${r.taken}).`);
    } else r.lines.push('You slip away into the dark.');
    return r;
  }

  if (f.hp > 0 && intent !== 'dodge') {
    const raw = f.dmg * (intent === 'heavy' ? 2.2 : 1) * rand(0.85, 1.15);
    r.taken = Math.round(raw * guard);
    run.hp = Math.max(0, run.hp - r.taken);
    if (a === 'brace' && r.taken > 0) {
      const counter = Math.round(atkV * 0.5);
      f.hp = Math.max(0, f.hp - counter);
      r.dealt += counter;
      r.lines.push(`${intent === 'heavy' ? 'You weather the smash' : 'You block'} (${r.taken}) and riposte for ${counter}.`);
    } else {
      r.lines.push(intent === 'heavy' ? `The ${f.name} smashes you for ${r.taken}!` : `The ${f.name} hits you for ${r.taken}.`);
    }
  }
  if (f.hp > 0) nextIntent(f);
  return r;
}

// ------------------------------------------------------------------ loot

export function rarityForDepth(depth: number, bonus = 0): Rarity {
  const d = depth + bonus;
  return weighted<Rarity>([[0, bonus ? 0 : Math.max(8, 58 - d * 14)], [1, 32], [2, 6 + d * 8], [3, 1 + d * 3 + (bonus ? 3 : 0)]]);
}

/** A genuine relic found in the dungeon: dusty, but real. */
export function lootItem(depth: number, bonus = 0, damaged = false, force?: Rarity): Item {
  const it = generateItem(50, { fake: false });
  const rarity = force ?? rarityForDepth(depth, bonus);
  it.rarity = rarity;
  it.baseValue = Math.round(ITEM_TYPES[it.typeId].base * RARITY_MULT[rarity] * rand(0.9, 1.2));
  const prefix = [['Dusty', 'Forgotten', 'Buried', 'Tarnished'], ['Old', 'Ancestral', 'Vaulted', 'Etched'], ['Sunken', 'Arcane', 'Ancient', 'Gilded'], ['Lost', 'Fabled', 'Starforged', 'Mythic']][rarity];
  it.name = `${pick(prefix)} ${it.name.split(' ').slice(1).join(' ')}`;
  it.condition = Math.round(rand(0.42, 0.88) * (damaged ? 0.55 : 1) * 100) / 100;
  it.paid = 0;
  return it;
}

export function salvageFor(depth: number): MaterialBag {
  const pool: MaterialId[] = (['cogs', 'fang', 'aether', 'core'] as MaterialId[]).slice(0, 2 + Math.min(2, depth));
  const bag: MaterialBag = {};
  for (let i = 0; i < 2 + depth; i++) {
    const id = pick(pool);
    bag[id] = (bag[id] ?? 0) + randInt(1, 3);
  }
  return bag;
}

export function foeDrops(f: Foe, depth: number): MaterialBag {
  const map: Record<MonsterKind, MaterialId[]> = {
    cogling: ['cogs'], gremlin: ['fang'], wisp: ['aether'], golem: ['core', 'cogs'], behemoth: ['heart', 'core', 'aether'],
  };
  const bag: MaterialBag = {};
  for (const id of map[f.kind]) bag[id] = (bag[id] ?? 0) + (id === 'heart' ? 1 : randInt(1, 2 + depth) * (f.elite ? 2 : 1));
  return bag;
}

// ------------------------------------------------------------------ a delve in progress

export interface Run {
  hp: number;
  maxHp: number;
  atk: number;
  picks: number;
  tonics: number;
  satchel: Item[];
  satchelMax: number;
  mats: MaterialBag;
  gold: number;
  depth: number;
  /** Rooms cleared on this depth. */
  room: number;
  roomsCleared: number;
  kills: number;
  /** Lock difficulty: the sweet-spot width in degrees. */
  sweet: number;
  lantern: number;
  /** A shrine blessing that improves the next chest. */
  blessed: boolean;
  /** The night's danger tier: foes, relics and coin act this many depths deeper. */
  tier: number;
}

export function newRun(s: GameState): Run {
  const k = (id: KitId) => kitLevel(s, id);
  return {
    hp: hpFor(k('cuirass')), maxHp: hpFor(k('cuirass')), atk: atk(k('sabre')), picks: picksFor(k('picks')), tonics: 1 + k('tonic'),
    satchel: [], satchelMax: 3 + k('satchel'), mats: {}, gold: 0, depth: 0, room: 0, roomsCleared: 0, kills: 0,
    sweet: 34 + 10 * k('picks'), lantern: k('lantern'), blessed: false, tier: 0,
  };
}

export function addBag(into: MaterialBag, add: MaterialBag): void {
  for (const id of MATERIAL_ORDER) if (add[id]) into[id] = (into[id] ?? 0) + add[id]!;
}

export function bagText(bag: MaterialBag): string {
  const names: Record<MaterialId, [string, string]> = {
    cogs: ['Cog', 'Cogs'], fang: ['Fang', 'Fangs'], aether: ['Aether Shard', 'Aether Shards'], core: ['Rust Core', 'Rust Cores'], heart: ['Behemoth Heart', 'Behemoth Hearts'],
  };
  return MATERIAL_ORDER.filter((id) => bag[id]).map((id) => `${bag[id]} ${names[id][bag[id] === 1 ? 0 : 1]}`).join(', ');
}
