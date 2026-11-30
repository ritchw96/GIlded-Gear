import { OBJECTIVES } from './charter';
import { newGame, type GameState } from './state';

/**
 * The third act. After the Charter, the Brasswrights' Guild keeps a ladder of ranks that measures the shop's whole
 * history; the last one, Grand Master Pawnbroker, is the game's ending. New Game+ starts over with a heavier
 * debt, keeping what people know of you: your shop level, the Guild seals and the manual's lessons.
 */

export interface RankGoal {
  label: string;
  progress(s: GameState): [number, number];
}

export interface Rank {
  id: string;
  name: string;
  stipend: number;
  goals: RankGoal[];
}

const takings = (n: number): RankGoal => ({ label: `Take ${n.toLocaleString('en-GB')}g in sales, all told`, progress: (s) => [s.stats.earned, n] });
const upgradeLevels = (s: GameState) => Object.values(s.upgrades).reduce((a, b) => a + (b ?? 0), 0);

export const RANKS: Rank[] = [
  {
    id: 'dealer', name: 'Master Dealer', stipend: 500,
    goals: [takings(30000), { label: 'Complete 3 commissions', progress: (s) => [s.stats.commissions, 3] }],
  },
  {
    id: 'warden', name: 'Warden of the Market', stipend: 1000,
    goals: [
      takings(45000),
      { label: 'Catch 3 thieves from the Wanted board', progress: (s) => [s.stats.wanted, 3] },
      { label: 'Own 16 levels of shop improvements', progress: (s) => [upgradeLevels(s), 16] },
    ],
  },
  {
    id: 'grand', name: 'Grand Master Pawnbroker', stipend: 2000,
    goals: [
      takings(60000),
      { label: 'Win a Perilous or Deadly raid or delve', progress: (s) => [s.stats.tierWins, 1] },
      { label: 'Reach 100 reputation', progress: (s) => [s.reputation, 100] },
    ],
  },
];

export interface LegacyState {
  /** How many ranks have been earned. */
  rank: number;
}

export function rankMet(s: GameState, r: Rank): boolean {
  return r.goals.every((g) => {
    const [cur, need] = g.progress(s);
    return cur >= need;
  });
}

/** The rank being worked towards, or undefined at the top (or before the Charter). */
export function nextRank(s: GameState): Rank | undefined {
  return s.charter.granted && s.story.cleared ? RANKS[s.legacy.rank] : undefined;
}

/** At closing time: awards the next rank if its goals are met (one an evening). The last one queues the ending. */
export function awardRank(s: GameState): Rank | undefined {
  const r = nextRank(s);
  // Wait for any other letter (the Charter's) to be read first.
  if (!r || s.story.event || !rankMet(s, r)) return undefined;
  s.legacy.rank++;
  s.gold += r.stipend;
  if (s.legacy.rank >= RANKS.length) s.story.event = { kind: 'grand', amount: 0, day: s.day };
  return r;
}

export function rankTitle(s: GameState): string {
  if (s.legacy.rank > 0) return RANKS[s.legacy.rank - 1].name;
  return s.charter.granted ? 'Guildmaster' : 'Shopkeeper';
}

/** New Game+ opens once the debt is cleared. */
export function canPlus(s: GameState): boolean {
  return s.story.cleared;
}

/** A new shop, a heavier debt: keeps the shopkeeper, shop level, Guild seals and everything the manual has taught. */
export function newGamePlus(prev: GameState): GameState {
  const s = newGame();
  s.plus = prev.plus + 1;
  s.player = structuredClone(prev.player);
  s.tutorialDone = true;
  s.hints = [...prev.hints];
  s.feats = [...prev.feats];
  s.progress = { ...prev.progress };
  s.charter = { seals: [...prev.charter.seals], granted: prev.charter.granted || prev.charter.seals.length >= OBJECTIVES.length };
  return s;
}
