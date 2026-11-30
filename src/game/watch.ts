import type { Customer, Look } from './customers';
import { generateBidderLook, makeLookPublic } from './customers';
import { estimateValue, genuineValue, isSuspect, ITEM_TYPES, type Item, type ItemTypeId, type Rarity } from './items';
import { chance, clamp, pick, randInt, uid } from './rng';
import { shopLevel } from './progression';
import type { GameState } from './state';

/**
 * The City Watch, and the shop's other comings and goings:
 *  - Call the Watch on a seller: forgers, fences of stolen goods and wanted thieves pay a reward; accusing an
 *    honest customer costs reputation and standing.
 *  - Watch standing (0-100): at 25 the ledger flags items on Watch notices as stolen; at 50 (with shop level 6)
 *    the Wanted board opens.
 *  - Lingerers: browsers who may be pickpockets.
 *  - Stolen goods bought over the counter may be traced and confiscated by a constable.
 *  - Regulars ask you to find particular pieces by a deadline.
 */

export const NOTICE_STANDING = 25;
export const WANTED_STANDING = 50;
export const WANTED_LEVEL = 6;

export interface WatchState {
  standing: number;
  reports: number;
  /** Stolen pieces sold on that the Watch hasn't traced yet. */
  fenced: number;
}

export interface WantedThief {
  id: string;
  name: string;
  alias: string;
  look: Look;
  /** Plain-language tells printed on the poster. */
  tells: string;
  bounty: number;
  caught: boolean;
}

export interface Request {
  id: string;
  name: string;
  look: Look;
  typeId: ItemTypeId;
  minRarity: Rarity;
  due: number;
  /** Price multiplier over the estimate when fulfilled. */
  premium: number;
}

/** A constable's (or a regular's) morning visit, queued overnight. */
export interface Visit {
  kind: 'confiscate' | 'fenced' | 'expired';
  text: string[];
}

export interface Extras {
  watch: WatchState;
  wanted: { thieves: WantedThief[]; wave: number };
  requests: Request[];
  visits: Visit[];
}

export function freshExtras(): Extras {
  return { watch: { standing: 10, reports: 0, fenced: 0 }, wanted: { thieves: [], wave: 0 }, requests: [], visits: [] };
}

export function changeStanding(s: GameState, d: number): void {
  s.watch.standing = clamp(Math.round(s.watch.standing + d), 0, 100);
}

export function noticesOn(s: GameState): boolean {
  return s.watch.standing >= NOTICE_STANDING;
}

export function wantedOpen(s: GameState): boolean {
  return s.watch.standing >= WANTED_STANDING && shopLevel(s) >= WANTED_LEVEL;
}

export const CONSTABLE = 'Constable Hobb';
export const CONSTABLE_LOOK: Look = {
  species: 'dwarf', outfit: 'aviator', skin: 0xd09474, coat: 0x24365e, trim: 0xc9a14a, hair: 0x5a3a1e, eyes: 0x3a2a1a,
  hairStyle: 0, hat: 'bowler', mustache: true, beard: true, monocle: false, shifty: false, build: 1.15,
};

// ------------------------------------------------------------------ calling the Watch

export interface WatchResult {
  kind: 'forger' | 'fence' | 'wanted' | 'pickpocket' | 'innocent';
  reward: number;
  standing: number;
  rep: number;
  line: string;
}

/** The outcome of calling the Watch on the customer at the counter. */
export function callWatch(s: GameState, c: Customer): WatchResult {
  const wanted = c.wantedId ? s.wanted.thieves.find((t) => t.id === c.wantedId) : undefined;
  if (wanted && !wanted.caught) {
    wanted.caught = true;
    s.stats.wanted++;
    return { kind: 'wanted', reward: wanted.bounty, standing: 10, rep: 4, line: `It's ${wanted.alias}! The Watch drags them off in irons. Bounty: ${wanted.bounty}g.` };
  }
  if (c.intent === 'browse') {
    if (c.thief) return { kind: 'pickpocket', reward: 25, standing: 3, rep: 1, line: 'The constable finds three pocket watches up their sleeves. A small reward for your vigilance.' };
    return { kind: 'innocent', reward: 0, standing: -5, rep: -4, line: 'They were only browsing. The constable apologises to them, not to you.' };
  }
  if (c.item.isFake) {
    const proven = isSuspect(c.item);
    const reward = Math.round(20 + genuineValue(c.item) * 0.12);
    const line = c.personality === 'conartist'
      ? 'The forger is marched out in cuffs. The Watch pays a finder\'s fee.'
      : 'The seller was duped too; the Watch takes the forgery and the name of whoever sold it to them.';
    return { kind: 'forger', reward, standing: proven ? 2 : 1, rep: 1, line };
  }
  if (c.item.stolen) {
    return { kind: 'fence', reward: Math.round(30 + genuineValue(c.item) * 0.15), standing: 5, rep: 2, line: 'The piece matches a burglary report. The Watch returns it to its owner and thanks you.' };
  }
  return { kind: 'innocent', reward: 0, standing: -5, rep: -4, line: 'The constable finds nothing amiss. Your customer storms out, and word gets around.' };
}

export function applyWatch(s: GameState, r: WatchResult): void {
  s.gold += r.reward;
  changeStanding(s, r.standing);
  s.reputation = clamp(Math.round(s.reputation + r.rep), 0, 100);
  if (r.kind !== 'innocent') s.watch.reports++;
}

// ------------------------------------------------------------------ lingerers (pickpockets)

/** Chance a lingerer is really a thief: lower once the Watch knows the shop. */
export function thiefChance(s: GameState): number {
  return 0.65 - s.watch.standing / 250;
}

/** A pickpocket takes something small off the shelves (never a Legendary). Returns what was taken. */
export function pickpocket(s: GameState): Item | undefined {
  const pool = s.inventory.filter((i) => i.rarity <= 2);
  if (!pool.length) return undefined;
  pool.sort((a, b) => estimateValue(a) - estimateValue(b));
  const it = pool[Math.floor(Math.random() * Math.min(pool.length, 4))];
  s.inventory = s.inventory.filter((i) => i !== it);
  return it;
}

// ------------------------------------------------------------------ stolen goods

/** Overnight: the Watch may trace stolen goods on your shelves, or ones you sold on. Queues the visit. */
export function traceStolen(s: GameState): void {
  const hot = s.inventory.filter((i) => i.stolen);
  for (const it of hot) {
    if (!chance(0.3)) continue;
    s.inventory = s.inventory.filter((i) => i !== it);
    changeStanding(s, -4);
    s.reputation = clamp(s.reputation - 3, 0, 100);
    s.visits.push({
      kind: 'confiscate',
      text: [
        `Morning. The ${it.name} on your shelf was stolen from a house in the Copperworks last week.`,
        "I'm taking it back to its owner. Mind who you buy from, shopkeeper.",
      ],
    });
  }
  if (s.watch.fenced > 0 && chance(0.25)) {
    s.watch.fenced--;
    changeStanding(s, -6);
    s.reputation = clamp(s.reputation - 6, 0, 100);
    s.visits.push({
      kind: 'fenced',
      text: [
        'We traced a stolen piece to a buyer who says they had it from your shop.',
        "I'll be writing that down. Fencing hot goods won't do your name any good.",
      ],
    });
  }
}

// ------------------------------------------------------------------ the Wanted board

const ALIASES = ['the Velvet Glove', 'Quicksilver', 'the Clockwork Ghost', 'Lady Lockpick', 'the Brass Magpie', 'Smoke Jack',
  'the Gilt Shadow', 'Twelve-Fingers', 'the Night Tinker', 'Old Copperpocket'];
const FIRST = ['Ezra', 'Morwenna', 'Tobias', 'Isolde', 'Corvin', 'Hepzibah', 'Ludo', 'Seraphine', 'Fitz', 'Odessa'];
const LAST = ['Vantablack', 'Grimsby', 'Thatchwell', 'Rookwood', 'Sallow', 'Pinchbeck', 'Crane', 'Wrexley'];

const HAT_NAME: Record<string, string> = { top: 'a top hat', bowler: 'a bowler', goggles: 'flying goggles', hood: 'a deep hood', cap: 'a flat cap', none: 'no hat' };
const SPECIES_NAME: Record<string, string> = { human: 'Human', elf: 'Elf', dwarf: 'Dwarf', goblin: 'Goblin', automaton: 'Automaton' };
const OUTFIT_NAME: Record<string, string> = { frock: 'frock coat', aviator: 'aviator jacket', robe: 'robe', apron: "tinker's apron" };
const COLOUR_NAME: [number, string][] = [
  [0x6a2a2a, 'oxblood'], [0x2a3c5e, 'navy'], [0x3a4a2c, 'moss-green'], [0x4a3460, 'plum'], [0x6a4a24, 'tan'],
  [0x2e2c30, 'charcoal'], [0x7a3a1a, 'rust'], [0x24504a, 'teal'],
];
const colourName = (c: number) => COLOUR_NAME.find(([v]) => v === c)?.[1] ?? 'dark';

/** Posts a new wave of three wanted thieves, each a little richer than the last. */
export function postWanted(s: GameState): void {
  s.wanted.wave++;
  const used = new Set(s.wanted.thieves.map((t) => t.alias));
  const fresh: WantedThief[] = [];
  for (let i = 0; i < 3; i++) {
    const look = makeLookPublic();
    // Colours read true on frock coats, robes and aprons (aviator leather tints them).
    if (look.outfit === 'aviator') look.outfit = 'frock';
    look.coat = pick(COLOUR_NAME)[0];
    look.monocle = chance(0.5);
    look.shifty = false;
    const alias = pick(ALIASES.filter((a) => !used.has(a))) ?? `the Unknown ${i}`;
    used.add(alias);
    const tells = `${SPECIES_NAME[look.species]}, ${colourName(look.coat)} ${OUTFIT_NAME[look.outfit]}, ${HAT_NAME[look.hat]}` +
      `${look.monocle ? ', a monocle' : ''}${look.mustache ? ', a moustache' : ''}${look.beard ? ', a beard' : ''}.`;
    fresh.push({
      id: uid(), name: `${pick(FIRST)} ${pick(LAST)}`, alias, look, tells, caught: false,
      bounty: (300 + randInt(0, 4) * 50) * s.wanted.wave,
    });
  }
  s.wanted.thieves = fresh;
}

export function atLarge(s: GameState): WantedThief[] {
  return wantedOpen(s) ? s.wanted.thieves.filter((t) => !t.caught) : [];
}

// ------------------------------------------------------------------ regulars' requests

const REGULAR_NAMES = ['Mrs. Pettigrew', 'Professor Ashdown', 'Captain Ilse Marrow', 'Brother Tamsin', 'Lord Fitzwarren', 'Nana Okonkwo-Bell'];

export function canOfferRequest(s: GameState): boolean {
  return s.day >= 3 && s.requests.length < 2;
}

/** A regular asks for a particular kind of piece, at least so rare, within a few days. */
export function makeRequest(s: GameState): Request {
  const typeId = pick(Object.keys(ITEM_TYPES) as ItemTypeId[]);
  const minRarity = (shopLevel(s) >= 5 && chance(0.4) ? 2 : 1) as Rarity;
  return {
    id: uid(), name: pick(REGULAR_NAMES), look: generateBidderLook(), typeId, minRarity,
    due: s.day + randInt(3, 5), premium: minRarity === 2 ? 1.9 : 1.7,
  };
}

export function matchingItem(s: GameState, r: Request): Item | undefined {
  return s.inventory.find((i) => i.typeId === r.typeId && i.rarity >= r.minRarity && !i.stolen && !isSuspect(i));
}

/** Overnight: requests past their due date lapse (with a small loss of face). */
export function expireRequests(s: GameState): void {
  const gone = s.requests.filter((r) => r.due < s.day);
  if (!gone.length) return;
  s.requests = s.requests.filter((r) => r.due >= s.day);
  s.reputation = clamp(s.reputation - 2 * gone.length, 0, 100);
}
