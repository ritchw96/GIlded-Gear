import { generateItem, genuineValue, type Item } from './items';
import { chance, pick, rand, randInt, uid, weighted } from './rng';

export type Personality = 'honest' | 'desperate' | 'shrewd' | 'conartist' | 'clueless';
export type HatStyle = 'top' | 'bowler' | 'goggles' | 'hood' | 'cap' | 'none';
export type Species = 'human' | 'elf' | 'dwarf' | 'goblin' | 'automaton';
export type Outfit = 'frock' | 'aviator' | 'robe' | 'apron';

export interface Look {
  species: Species;
  outfit: Outfit;
  skin: number;
  coat: number;
  trim: number;
  hair: number;
  eyes: number;
  hairStyle: number;
  hat: HatStyle;
  mustache: boolean;
  beard: boolean;
  monocle: boolean;
  shifty: boolean;
  build: number;
}

export interface Customer {
  id: string;
  name: string;
  personality: Personality;
  /** sell: brings an item; buy: wants one of yours; browse: lingers by the shelves; request: a regular's commission. */
  intent: 'sell' | 'buy' | 'browse' | 'request';
  look: Look;
  patience: number;
  maxPatience: number;
  item: Item;
  /** Seller: current asking price. */
  ask: number;
  /** Seller: lowest price they'll secretly take. */
  minAccept: number;
  /** Buyer: the most they'll secretly pay. */
  willingness: number;
  /** Buyer: chance they spot a forgery at the till. */
  savvy: number;
  /** Buyer: their latest counter-offer. */
  lastCounter?: number;
  /** Browser: whether they're really a pickpocket. */
  thief?: boolean;
  /** A wanted thief from the Wanted board, in disguise as a seller. */
  wantedId?: string;
  /** A regular's request this customer is making or collecting. */
  requestId?: string;
}

const FIRST = ['Ada', 'Barnaby', 'Cornelius', 'Delphine', 'Edwin', 'Florence', 'Gideon', 'Hester', 'Ignatius', 'Josephine',
  'Lucius', 'Mabel', 'Nell', 'Octavia', 'Percival', 'Rosalind', 'Silas', 'Theodora', 'Ulric', 'Wilhelmina', 'Augustin', 'Clementine'];
const LAST = ['Copperpot', 'Gearhart', 'Smokesworth', 'Ironfoot', 'Quillby', 'Brassbottom', 'Fennimore', 'Ashgrove',
  'Rivetts', 'Thornwhistle', 'Coalbrook', 'Spindle', 'Ottermere', 'Pemberton', 'Sprocket', 'Kettleby'];
export const SKINS: Record<Species, number[]> = {
  human: [0xf1d0b0, 0xe0b48f, 0xc68e64, 0x9c6a45, 0x6e4a30, 0xf5dcc4],
  elf: [0xf3e0cc, 0xe6c6a6, 0xc9a184, 0xdcd0e6],
  dwarf: [0xe8b496, 0xd09474, 0xa86a4c],
  goblin: [0x7c9c5a, 0x8aa86a, 0x6a8c6c, 0x9aa070],
  automaton: [0xd8a845],
};
export const COATS = [0x6a2a2a, 0x2a3c5e, 0x3a4a2c, 0x4a3460, 0x6a4a24, 0x2e2c30, 0x7a3a1a, 0x24504a];
export const TRIMS = [0xa8442f, 0xc9a14a, 0x3f6f8f, 0x7a4f9a, 0x4f8a43, 0xd8d0c0];
export const HAIR = [0x2a1b10, 0x5a3a1e, 0x9a6a3a, 0xd8c08a, 0x9a9a9a, 0x1a1a1a, 0xa8482a, 0xe8e0d0];
export const EYES = [0x4a7a9a, 0x5a8a4a, 0x6a4a2a, 0x3a2a1a, 0x8a6a2a, 0x7a5aa0];

const PROFILES: Record<Personality, { ask: [number, number]; min: [number, number]; patience: [number, number]; fake: number }> = {
  honest: { ask: [0.65, 0.8], min: [0.45, 0.6], patience: [4, 5], fake: 0.12 },
  desperate: { ask: [0.45, 0.6], min: [0.25, 0.35], patience: [5, 6], fake: 0.12 },
  shrewd: { ask: [0.9, 1.05], min: [0.7, 0.82], patience: [3, 4], fake: 0.05 },
  conartist: { ask: [0.6, 0.8], min: [0.15, 0.3], patience: [4, 5], fake: 1 },
  clueless: { ask: [0.3, 0.55], min: [0.2, 0.3], patience: [5, 6], fake: 0.4 },
};

function makeName(): string {
  return `${pick(FIRST)} ${pick(LAST)}`;
}

function makeLook(personality: Personality): Look {
  const species = weighted<Species>([['human', 50], ['elf', 15], ['dwarf', 14], ['goblin', 11], ['automaton', 10]]);
  const outfit = weighted<Outfit>([['frock', 40], ['aviator', 20], ['robe', species === 'elf' ? 40 : 15], ['apron', species === 'dwarf' ? 35 : 15]]);
  let hat = weighted<HatStyle>([['top', 22], ['bowler', 16], ['goggles', species === 'dwarf' ? 40 : 18], ['cap', 14], ['none', 16]]);
  if (outfit === 'robe' && chance(0.6)) hat = 'hood';
  return {
    species,
    outfit,
    skin: pick(SKINS[species]),
    coat: pick(COATS),
    trim: pick(TRIMS),
    hair: pick(HAIR),
    eyes: species === 'automaton' ? pick([0x6fe0ff, 0xffb347, 0x9cff8a]) : pick(EYES),
    hairStyle: randInt(0, 2),
    hat,
    mustache: species !== 'automaton' && chance(species === 'dwarf' ? 0.9 : 0.3),
    beard: species === 'dwarf' || (species === 'human' && chance(0.12)),
    monocle: chance(0.15),
    // Con artists often can't meet your eye. Occasionally an honest soul is just shy.
    shifty: personality === 'conartist' ? chance(0.6) : chance(0.08),
    build: species === 'dwarf' ? rand(1.12, 1.22) : species === 'elf' ? rand(0.86, 0.95) : rand(0.92, 1.1),
  };
}

export function generateSeller(reputation: number, force: { personality?: Personality; fake?: boolean; stolen?: boolean } = {}): Customer {
  const personality = force.personality ?? weighted<Personality>([
    ['honest', 30], ['desperate', 14], ['shrewd', 20], ['conartist', Math.max(8, 24 - reputation / 8)], ['clueless', 14],
  ]);
  const p = PROFILES[personality];
  const item = generateItem(reputation, { fake: force.fake ?? chance(p.fake) });
  // Some genuine pieces from shady or desperate sellers are stolen.
  if (!item.isFake && force.stolen !== false) item.stolen = force.stolen ?? chance(personality === 'conartist' ? 0.35 : personality === 'desperate' ? 0.12 : 0.03);
  const gv = genuineValue(item);
  const ask = Math.max(2, Math.round(gv * rand(...p.ask)));
  const minAccept = Math.max(1, Math.min(ask, Math.round(gv * rand(...p.min))));
  const patience = randInt(...p.patience);
  return {
    id: uid(), name: makeName(), personality, intent: 'sell', look: makeLook(personality),
    patience, maxPatience: patience, item, ask, minAccept, willingness: 0, savvy: 0,
  };
}

export function generateBuyer(reputation: number, item: Item, priceMult = 1): Customer {
  const gv = genuineValue(item);
  const patience = randInt(3, 5);
  return {
    id: uid(), name: makeName(), personality: 'honest', intent: 'buy', look: makeLook('honest'),
    patience, maxPatience: patience, item, ask: 0, minAccept: 0,
    willingness: Math.max(2, Math.round(gv * rand(1.05, 1.35) * (0.9 + reputation / 500) * priceMult)),
    savvy: rand(0.25, 0.7),
  };
}

/** A random customer's look (for wanted posters and the like). */
export function makeLookPublic(): Look {
  return makeLook('honest');
}

/** Someone drifting along the shelves without a word: a browser, or a pickpocket. */
export function generateLingerer(thief: boolean, sample: Item): Customer {
  const look = makeLook(thief ? 'conartist' : 'honest');
  if (thief && chance(0.6)) look.hat = 'hood';
  return {
    id: uid(), name: makeName(), personality: thief ? 'conartist' : 'honest', intent: 'browse', look,
    patience: 3, maxPatience: 3, item: sample, ask: 0, minAccept: 0, willingness: 0, savvy: 0, thief,
  };
}

/** A well-dressed auction-house collector: frock coats, top hats and monocles. */
export function generateBidderLook(): Look {
  const look = makeLook('honest');
  if (look.outfit === 'apron') look.outfit = 'frock';
  if (chance(0.5)) look.hat = 'top';
  look.monocle = chance(0.35);
  look.shifty = false;
  return look;
}
