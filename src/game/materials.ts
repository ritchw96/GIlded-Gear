/** Crafting materials dropped by monsters in Raid Mode, later crafted into rare stock. */
export type MaterialId = 'cogs' | 'fang' | 'aether' | 'core' | 'heart';

export const MATERIALS: Record<MaterialId, { name: string; color: number; blurb: string }> = {
  cogs: { name: 'Brass Cogs', color: 0xd8a845, blurb: 'Salvaged from coglings and golems.' },
  fang: { name: 'Gremlin Fangs', color: 0xece0c0, blurb: 'Sharp, and oddly valuable to alchemists.' },
  aether: { name: 'Aether Shards', color: 0x6fe0ff, blurb: 'Crystallised wisp-light. Hums faintly.' },
  core: { name: 'Rust Cores', color: 0xe06a30, blurb: 'The still-warm heart of a rust golem.' },
  heart: { name: 'Behemoth Heart', color: 0xff4a2a, blurb: 'A furnace-heart torn from the Brass Behemoth.' },
};

export const MATERIAL_ORDER: MaterialId[] = ['cogs', 'fang', 'aether', 'core', 'heart'];

export type MaterialBag = Partial<Record<MaterialId, number>>;

export function addMaterials(into: MaterialBag, add: MaterialBag, fraction = 1): MaterialBag {
  for (const id of MATERIAL_ORDER) {
    const n = Math.floor((add[id] ?? 0) * fraction);
    if (n > 0) into[id] = (into[id] ?? 0) + n;
  }
  return into;
}

export function countMaterials(bag: MaterialBag): number {
  return MATERIAL_ORDER.reduce((s, id) => s + (bag[id] ?? 0), 0);
}
