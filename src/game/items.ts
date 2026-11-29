import { chance, pick, rand, randInt, seeded, shuffle, uid, weighted } from './rng';

export type ItemTypeId = 'watch' | 'compass' | 'lantern' | 'bird' | 'dagger' | 'goggles' | 'flask' | 'musicbox' | 'telescope' | 'pistol';
export type CheckId = 'mark' | 'weight' | 'craft' | 'tone' | 'gears';
export type Rarity = 0 | 1 | 2 | 3;

export const CHECKS: { id: CheckId; label: string; button: string }[] = [
  { id: 'mark', label: 'Hallmark', button: 'Hallmark' },
  { id: 'weight', label: 'Weight', button: 'Weigh' },
  { id: 'craft', label: 'Workmanship', button: 'Examine' },
  { id: 'tone', label: 'Ring', button: 'Strike' },
  { id: 'gears', label: 'Gear train', button: 'Gauge' },
];

/** Item types with a gear train the Gear Gauge can measure. */
export const MECHANICAL: ItemTypeId[] = ['watch', 'bird', 'compass', 'musicbox', 'pistol'];

/** Which inspection tools the shop owns beyond the basic three. */
export interface ToolSet {
  fork: boolean;
  gauge: boolean;
}

/** The tests that can be run on this item with the tools at hand. */
export function checksFor(i: Item, tools: ToolSet): CheckId[] {
  const out: CheckId[] = ['mark', 'weight', 'craft'];
  if (tools.fork) out.push('tone');
  if (tools.gauge && MECHANICAL.includes(i.typeId)) out.push('gears');
  return out;
}

/** The gear-tooth count each maker uses in their escapements (what the Gear Gauge checks against). */
export const MAKER_TEETH: Record<string, number> = {
  'Cogsworth & Sons': 24, 'Ironvale Guild': 30, 'Madame Verrine': 18, 'Aetherworks Co.': 36, 'Old Brassmere': 20,
  'Thistlewick Foundry': 28, 'The Gilded Gear': 32,
};

export function gearTeeth(i: Item): { counted: number; spec: number } {
  const spec = MAKER_TEETH[i.maker] ?? 24;
  if (!i.badChecks.includes('gears')) return { counted: spec, spec };
  const r = seeded(i.seed + 31);
  const off = (r() < 0.5 ? -1 : 1) * (1 + Math.floor(r() * 4));
  return { counted: spec + off, spec };
}

interface ItemType {
  id: ItemTypeId;
  names: string[];
  material: string;
  weight: number;
  base: number;
  craftOk: string;
  craftBad: string;
}

export const ITEM_TYPES: Record<ItemTypeId, ItemType> = {
  watch: {
    id: 'watch', names: ['Pocket Watch', 'Chronometer', 'Fob Watch'], material: 'solid brass', weight: 180, base: 55,
    craftOk: 'Hand-cut gears and a jewelled escapement. It ticks sweetly.',
    craftBad: 'The gears are stamped tin. The movement barely turns.',
  },
  compass: {
    id: 'compass', names: ['Brass Compass', 'Ley-line Compass', 'Sky Compass'], material: 'brass and glass', weight: 140, base: 45,
    craftOk: 'The needle swings true and settles on ley-north.',
    craftBad: 'The needle is glued in place. It never moves.',
  },
  lantern: {
    id: 'lantern', names: ['Aether Lantern', 'Glowstone Lamp', 'Spirit Lantern'], material: 'copper and aether-glass', weight: 620, base: 70,
    craftOk: 'The core hums softly: real aether crystal inside.',
    craftBad: 'The "aether core" is painted glass around a candle stub.',
  },
  bird: {
    id: 'bird', names: ['Clockwork Songbird', 'Mechanical Wren', 'Automaton Finch'], material: 'brass and steel', weight: 340, base: 90,
    craftOk: 'Wind it and it sings, every feather articulated.',
    craftBad: 'The wings are glued on and the key turns nothing.',
  },
  dagger: {
    id: 'dagger', names: ['Rune Dagger', 'Etched Stiletto', 'Glyphblade'], material: 'rune-forged steel', weight: 410, base: 65,
    craftOk: 'The runes flare faintly at your touch: true enchantment.',
    craftBad: 'The runes are cheap paint. They flake under your nail.',
  },
  goggles: {
    id: 'goggles', names: ['Aviator Goggles', "Tinker's Goggles", 'Aetherscope Goggles'], material: 'brass and leather', weight: 260, base: 40,
    craftOk: 'The lenses click cleanly through three magnifications.',
    craftBad: 'Plain window glass, and the dials are only painted on.',
  },
  flask: {
    id: 'flask', names: ["Alchemist's Flask", 'Elixir Phial', 'Philter Bottle'], material: 'thick crystal', weight: 300, base: 50,
    craftOk: 'The liquid shifts colour as it swirls: a living elixir.',
    craftBad: 'Coloured water. It smells faintly of tea.',
  },
  musicbox: {
    id: 'musicbox', names: ['Clockwork Music Box', 'Aether Chime Box', 'Singing Casket'], material: 'lacquered wood and brass', weight: 520, base: 60,
    craftOk: 'Lift the lid and a waltz plays, every pin on the cylinder true.',
    craftBad: 'The cylinder pins are glued on. It rattles out three wrong notes.',
  },
  telescope: {
    id: 'telescope', names: ['Brass Spyglass', 'Star Telescope', "Skyfarer's Glass"], material: 'brass and ground glass', weight: 680, base: 75,
    craftOk: 'Draw it out and the far rooftops snap into crisp focus.',
    craftBad: 'The lenses are bottle glass. Everything swims in a blur.',
  },
  pistol: {
    id: 'pistol', names: ['Pocket Steam Pistol', 'Aether Derringer', 'Duelling Pepperbox'], material: 'blued steel and walnut', weight: 450, base: 85,
    craftOk: 'The action cycles with a buttery click and a hiss of true steam.',
    craftBad: 'The hammer is a painted stub. Nothing inside is connected.',
  },
};

export const MAKERS = ['Cogsworth & Sons', 'Ironvale Guild', 'Madame Verrine', 'Aetherworks Co.', 'Old Brassmere', 'Thistlewick Foundry'];
export const RARITY_MULT = [1, 3.2, 9, 28];
const PREFIX = [
  ['Tarnished', 'Plain', 'Sturdy', 'Everyday'],
  ['Fine', 'Polished', 'Gilded', 'Engraved'],
  ['Masterwork', 'Royal', 'Arcane', 'Exquisite'],
  ['Mythic', 'Fabled', 'Starforged', 'Legendary'],
];

export interface Item {
  id: string;
  typeId: ItemTypeId;
  name: string;
  maker: string;
  rarity: Rarity;
  condition: number;
  isFake: boolean;
  badChecks: CheckId[];
  baseValue: number;
  weight: number;
  seed: number;
  paid?: number;
  /** Genuine, but stolen: the Watch may trace it (and confiscate it) once it's on your shelves. */
  stolen?: boolean;
  /** What the player has found out: true = check passed, false = check failed. */
  known: Partial<Record<CheckId, boolean>>;
}

export function generateItem(reputation: number, opts: { fake?: boolean } = {}): Item {
  const typeId = pick(Object.keys(ITEM_TYPES) as ItemTypeId[]);
  const t = ITEM_TYPES[typeId];
  const boost = reputation / 100;
  const rarity = weighted<Rarity>([[0, 62 - boost * 20], [1, 27], [2, 9 + boost * 8], [3, 2 + boost * 4]]);
  const isFake = opts.fake ?? false;
  const condition = Math.round(
    weighted([[rand(0.95, 1), 15], [rand(0.8, 0.95), 40], [rand(0.6, 0.8), 30], [rand(0.4, 0.6), 15]]) * 100,
  ) / 100;
  const baseValue = Math.round(t.base * RARITY_MULT[rarity] * rand(0.85, 1.15));

  let badChecks: CheckId[] = [];
  if (isFake) {
    // Rarer forgeries are better made and give themselves away less. A master forgery passes every basic
    // test and only betrays itself to the Tuning Fork (and, for clockwork, the Gear Gauge).
    const master = rarity >= 2 ? chance(0.25) : chance(0.05);
    const n = master ? 0 : rarity >= 2 ? weighted([[1, 70], [2, 30]]) : weighted([[1, 35], [2, 45], [3, 20]]);
    badChecks = shuffle<CheckId>(['mark', 'weight', 'craft']).slice(0, n);
    const mech = MECHANICAL.includes(typeId);
    if (master || chance(0.75)) badChecks.push('tone');
    if (mech && (master || chance(0.85))) badChecks.push('gears');
    if (master && !mech && !badChecks.includes('tone')) badChecks.push('tone');
  }
  const weightRatio = badChecks.includes('weight') ? rand(0.55, 0.75) : rand(0.96, 1.04);

  return {
    id: uid(),
    typeId,
    name: `${pick(PREFIX[rarity])} ${pick(t.names)}`,
    maker: pick(MAKERS),
    rarity,
    condition,
    isFake,
    badChecks,
    baseValue,
    weight: Math.round(t.weight * weightRatio),
    seed: randInt(1, 1_000_000_000),
    known: {},
  };
}

/** A guaranteed-genuine, mint piece made to order (Workshop crafting). Its checks are already known. */
export function forgeItem(typeId: ItemTypeId, rarity: Rarity, name: string, maker: string): Item {
  const t = ITEM_TYPES[typeId];
  return {
    id: uid(),
    typeId,
    name,
    maker,
    rarity,
    condition: 1,
    isFake: false,
    badChecks: [],
    baseValue: Math.round(t.base * RARITY_MULT[rarity] * rand(1.0, 1.15)),
    weight: t.weight,
    seed: randInt(1, 1_000_000_000),
    known: { mark: true, weight: true, craft: true, tone: true, ...(MECHANICAL.includes(typeId) ? { gears: true } : {}) },
  };
}

/** What the item would be worth if it were real. Customers always assume this. */
export function genuineValue(i: Item): number {
  return Math.max(1, Math.round(i.baseValue * i.condition));
}

export function trueValue(i: Item): number {
  return i.isFake ? Math.max(2, Math.round(i.baseValue * 0.06)) : genuineValue(i);
}

/** The price-guide range the player sees for this kind of item in mint condition. */
export function catalogRange(i: Item): [number, number] {
  const mid = ITEM_TYPES[i.typeId].base * RARITY_MULT[i.rarity];
  return [Math.round(mid * 0.85), Math.round(mid * 1.15)];
}

/** The player's rough estimate: catalog midpoint times condition. */
export function estimateValue(i: Item): number {
  const [lo, hi] = catalogRange(i);
  return Math.max(1, Math.round(((lo + hi) / 2) * i.condition));
}

export function conditionLabel(c: number): string {
  if (c >= 0.95) return 'Mint';
  if (c >= 0.8) return 'Fine';
  if (c >= 0.6) return 'Worn';
  return 'Battered';
}

function misspell(name: string, r: () => number): string {
  const chars = name.split('');
  for (let tries = 0; tries < 20; tries++) {
    const j = 1 + Math.floor(r() * (chars.length - 3));
    const a = chars[j], b = chars[j + 1];
    if (/[a-z]/i.test(a) && /[a-z]/i.test(b) && a !== b) {
      chars[j] = b;
      chars[j + 1] = a;
      return chars.join('');
    }
  }
  return name.replace(/s\b/, '');
}

/** What is actually engraved on the item's hallmark plate. Forgeries are misspelled or blurred. */
export function hallmark(i: Item): { text: string; blurred: boolean } {
  if (!i.badChecks.includes('mark')) return { text: i.maker, blurred: false };
  const r = seeded(i.seed + 4 * 7919);
  return r() < 0.5 ? { text: misspell(i.maker, r), blurred: false } : { text: i.maker, blurred: true };
}

export function checkResult(i: Item, check: CheckId): { ok: boolean; text: string; short: string } {
  const r = checkResultLong(i, check);
  return { ...r, short: shortResult(i, check, r.ok) };
}

/** A few words for the ledger when there are too many tests to show the full notes. */
function shortResult(i: Item, check: CheckId, ok: boolean): string {
  switch (check) {
    case 'mark': return ok ? 'crisp and correct' : hallmark(i).blurred ? 'blurred, a cast copy' : `misspelt "${hallmark(i).text}"`;
    case 'weight': return ok ? `${i.weight}g, as expected` : `${i.weight}g, far too light`;
    case 'craft': return ok ? 'guild sigil, true work' : 'crude casting seams';
    case 'tone': return ok ? 'rings clear and long' : 'a dull, hollow thunk';
    case 'gears': {
      const g = gearTeeth(i);
      return ok ? `${g.counted} teeth, to spec` : `${g.counted} teeth, should be ${g.spec}`;
    }
  }
}

function checkResultLong(i: Item, check: CheckId): { ok: boolean; text: string } {
  const ok = !i.badChecks.includes(check);
  const t = ITEM_TYPES[i.typeId];
  switch (check) {
    case 'mark': {
      if (ok) return { ok, text: `Crisp "${i.maker}" hallmark, guild stamp aligned.` };
      const h = hallmark(i);
      return h.blurred
        ? { ok, text: `The "${i.maker}" hallmark is shallow and blurred, like a cast copy.` }
        : { ok, text: `The hallmark reads "${h.text}". That's not right.` };
    }
    case 'weight':
      if (ok) return { ok, text: `${i.weight}g, about right for ${t.material}.` };
      return { ok, text: `Only ${i.weight}g: too light for ${t.material} (expect ~${t.weight}g).` };
    case 'craft':
      if (ok) return { ok, text: t.craftOk + (i.condition < 0.6 ? ' Badly scuffed, though.' : '') };
      return { ok, text: t.craftBad };
    case 'tone':
      if (ok) return { ok, text: `Struck with the fork, the ${t.material} rings clear and true for a long breath.` };
      return { ok, text: 'Struck with the fork, it gives a dull, hollow thunk: base metal under a plated skin.' };
    case 'gears': {
      const g = gearTeeth(i);
      if (ok) return { ok, text: `The escapement wheel has ${g.counted} teeth, exactly ${i.maker}'s pattern.` };
      return { ok, text: `The escapement wheel has ${g.counted} teeth. ${i.maker} always cut ${g.spec}.` };
    }
  }
}

export function isSuspect(i: Item): boolean {
  return Object.values(i.known).some((v) => v === false);
}
