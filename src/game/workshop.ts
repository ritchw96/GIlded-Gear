import { forgeItem, type Item, type ItemTypeId, type Rarity } from './items';
import { MATERIAL_ORDER, type MaterialBag } from './materials';
import { MAX_INVENTORY, type GameState } from './state';

export const WORKSHOP_MAKER = 'The Gilded Gear';

export interface Cost {
  gold?: number;
  mats: MaterialBag;
}

// ------------------------------------------------------------------ crafting

export interface Recipe {
  id: string;
  name: string;
  typeId: ItemTypeId;
  rarity: Rarity;
  blurb: string;
  cost: Cost;
}

export const RECIPES: Recipe[] = [
  { id: 'goggles', name: 'Aetherscope Goggles', typeId: 'goggles', rarity: 1, blurb: 'Brass housings from salvaged cogs, lenses ground with gremlin-fang grit.', cost: { gold: 20, mats: { cogs: 6, fang: 2 } } },
  { id: 'bird', name: 'Clockwork Songbird', typeId: 'bird', rarity: 2, blurb: 'A singing automaton, its voice-box tuned with a sliver of aether.', cost: { gold: 40, mats: { cogs: 8, aether: 2 } } },
  { id: 'lantern', name: 'Aether Lantern', typeId: 'lantern', rarity: 2, blurb: 'A rust-core housing that keeps an aether shard burning for a century.', cost: { gold: 40, mats: { aether: 4, core: 2 } } },
  { id: 'dagger', name: 'Fang-Etched Glyphblade', typeId: 'dagger', rarity: 2, blurb: 'Runes etched with gremlin fangs, quenched in a rust core.', cost: { gold: 40, mats: { fang: 4, core: 3 } } },
  { id: 'watch', name: 'Starforged Chronometer', typeId: 'watch', rarity: 3, blurb: 'A movement driven by a fragment of the Behemoth\'s furnace-heart.', cost: { gold: 80, mats: { heart: 1, cogs: 10, aether: 2 } } },
  { id: 'flask', name: 'Philter of the Behemoth', typeId: 'flask', rarity: 3, blurb: 'Distilled furnace-fire. Collectors will pay anything.', cost: { gold: 80, mats: { heart: 1, aether: 3, core: 3 } } },
];

// ------------------------------------------------------------------ raid gear

export type GearId = 'coat' | 'boots' | 'lodestone' | 'edge' | 'holster';

export interface GearDef {
  id: GearId;
  name: string;
  /** Effect at a given level (1-based), for display. */
  effect: (level: number) => string;
  max: number;
  cost: (nextLevel: number) => Cost;
}

export const GEAR: GearDef[] = [
  { id: 'coat', name: 'Riveted Greatcoat', max: 5, effect: (l) => `+${15 * l} max health`, cost: (n) => ({ gold: 25 * n, mats: { cogs: 4 * n, core: n } }) },
  { id: 'boots', name: 'Pressurised Boots', max: 5, effect: (l) => `+${6 * l}% move speed`, cost: (n) => ({ gold: 20 * n, mats: { fang: 2 * n, cogs: 2 * n } }) },
  { id: 'lodestone', name: 'Lodestone Lining', max: 5, effect: (l) => `+${20 * l}% pickup range`, cost: (n) => ({ gold: 15 * n, mats: { aether: 2 * n, cogs: 2 * n } }) },
  { id: 'edge', name: 'Honed Mechanisms', max: 5, effect: (l) => `+${8 * l}% weapon damage`, cost: (n) => ({ gold: 30 * n, mats: { core: 2 * n, fang: 2 * n } }) },
  { id: 'holster', name: 'Second Holster', max: 1, effect: () => 'Start every raid with a second weapon', cost: () => ({ gold: 100, mats: { heart: 1, aether: 6 } }) },
];

export type GearLevels = Partial<Record<GearId, number>>;

// ------------------------------------------------------------------ transactions

export function canAfford(s: GameState, c: Cost): boolean {
  if ((c.gold ?? 0) > s.gold) return false;
  return MATERIAL_ORDER.every((id) => (c.mats[id] ?? 0) <= (s.materials[id] ?? 0));
}

function pay(s: GameState, c: Cost): void {
  s.gold -= c.gold ?? 0;
  for (const id of MATERIAL_ORDER) {
    const n = c.mats[id] ?? 0;
    if (n) s.materials[id] = (s.materials[id] ?? 0) - n;
  }
}

export type CraftBlock = 'materials' | 'shelves' | null;

export function craftBlock(s: GameState, r: Recipe): CraftBlock {
  if (s.inventory.length >= MAX_INVENTORY) return 'shelves';
  return canAfford(s, r.cost) ? null : 'materials';
}

export function craft(s: GameState, r: Recipe): Item | null {
  if (craftBlock(s, r)) return null;
  pay(s, r.cost);
  const item = forgeItem(r.typeId, r.rarity, r.name, WORKSHOP_MAKER);
  item.paid = 0;
  s.inventory.push(item);
  return item;
}

export function gearLevel(s: GameState, id: GearId): number {
  return s.gear[id] ?? 0;
}

export function upgradeGear(s: GameState, g: GearDef): boolean {
  const next = gearLevel(s, g.id) + 1;
  if (next > g.max || !canAfford(s, g.cost(next))) return false;
  pay(s, g.cost(next));
  s.gear[g.id] = next;
  return true;
}
