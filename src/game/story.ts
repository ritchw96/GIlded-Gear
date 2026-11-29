import { clamp } from './rng';
import type { Look } from './customers';
import type { GameState } from './state';

const changeRep = (s: GameState, d: number) => { s.reputation = clamp(Math.round(s.reputation + d), 0, 100); };

/**
 * The story hook: you inherited The Gilded Gear from your great-aunt Hesper, along with her debt to the
 * Cogwright Lending House. Their collector, Mr. Silas Vane, calls on fixed evenings for each instalment.
 * Miss one and it rolls into the next with interest; miss two (or the last) and the bank takes the shop.
 * Clear the debt and the deed is yours: the game carries on, debt-free.
 */

export const LENDER = 'The Cogwright Lending House';
export const COLLECTOR = 'Mr. Silas Vane';
export const BENEFACTOR = 'Great-Aunt Hesper';
/** A missed instalment is added to the next one with this much interest. */
export const LATE_INTEREST = 0.25;

export const DEBT_SCHEDULE: { day: number; amount: number }[] = [
  { day: 7, amount: 300 },
  { day: 14, amount: 1200 },
  { day: 21, amount: 2400 },
  { day: 28, amount: 4000 },
  { day: 35, amount: 6000 },
];

export const TOTAL_DEBT = DEBT_SCHEDULE.reduce((a, d) => a + d.amount, 0);

export type StoryEventKind = 'paid' | 'missed' | 'cleared' | 'foreclosed' | 'charter';

export interface StoryEvent {
  kind: StoryEventKind;
  amount: number;
  day: number;
}

export interface StoryState {
  /** How many instalments have fallen due so far (paid or missed). */
  stage: number;
  missed: number;
  /** Missed money (with interest) carried into the next instalment. */
  carried: number;
  totalPaid: number;
  cleared: boolean;
  foreclosed: boolean;
  introSeen: boolean;
  /** Set when an instalment fell due overnight; the shop shows it next morning and clears it. */
  event?: StoryEvent;
}

export function freshStory(): StoryState {
  return { stage: 0, missed: 0, carried: 0, totalPaid: 0, cleared: false, foreclosed: false, introSeen: false };
}

/** The next instalment (day and amount including any carried arrears), or null once the debt is settled. */
export function nextInstalment(s: GameState): { day: number; amount: number; final: boolean } | null {
  const st = s.story;
  if (st.cleared || st.foreclosed) return null;
  const d = DEBT_SCHEDULE[st.stage];
  if (!d) return null;
  return { day: d.day, amount: d.amount + st.carried, final: st.stage === DEBT_SCHEDULE.length - 1 };
}

/** Gold due tonight (0 if no instalment is due on this day). */
export function debtDue(s: GameState): number {
  const n = nextInstalment(s);
  return n && n.day <= s.day ? n.amount : 0;
}

export function remainingDebt(s: GameState): number {
  if (s.story.cleared) return 0;
  return DEBT_SCHEDULE.slice(s.story.stage).reduce((a, d) => a + d.amount, 0) + s.story.carried;
}

/** Collects tonight's instalment if one is due. Called when the night ends, after upkeep. */
export function collectDebt(s: GameState): StoryEvent | undefined {
  const n = nextInstalment(s);
  if (!n || n.day > s.day) return undefined;
  const st = s.story;
  let ev: StoryEvent;
  if (s.gold >= n.amount) {
    s.gold -= n.amount;
    st.totalPaid += n.amount;
    st.carried = 0;
    st.stage++;
    if (st.stage >= DEBT_SCHEDULE.length) {
      st.cleared = true;
      changeRep(s, 10);
      ev = { kind: 'cleared', amount: n.amount, day: s.day };
    } else {
      ev = { kind: 'paid', amount: n.amount, day: s.day };
    }
  } else if (n.final || st.missed >= 1) {
    st.foreclosed = true;
    ev = { kind: 'foreclosed', amount: n.amount, day: s.day };
  } else {
    // Whatever gold there is goes towards it; the rest rolls over with interest.
    const part = s.gold;
    s.gold = 0;
    st.totalPaid += part;
    st.carried = Math.round((n.amount - part) * (1 + LATE_INTEREST));
    st.missed++;
    st.stage++;
    changeRep(s, -8);
    ev = { kind: 'missed', amount: n.amount - part, day: s.day };
  }
  st.event = ev;
  return ev;
}

/** Mr. Vane's appearance: a tall, grey-whiskered collector in a black frock coat and top hat. */
export const VANE_LOOK: Look = {
  species: 'human', outfit: 'frock', skin: 0xdcc4ac, coat: 0x1e1c24, trim: 0x8a8a96, hair: 0x9a9a9a, eyes: 0x3a2a1a,
  hairStyle: 0, hat: 'top', mustache: true, beard: false, monocle: true, shifty: false, build: 1.08,
};

/** What Mr. Vane says when he calls in the morning after an instalment fell due. */
export function vaneLines(s: GameState, ev: StoryEvent): string[] {
  const n = nextInstalment(s);
  const next = n ? `The next instalment is ${n.amount}g, due on the evening of day ${n.day}.` : '';
  if (ev.kind === 'paid') {
    return [
      `${ev.amount}g, counted and correct. The Cogwright Lending House thanks you for your punctuality.`,
      `${next} Good day.`,
    ];
  }
  return [
    `Your strongbox came up ${ev.amount}g short last night. I took what was there.`,
    `The shortfall rolls into the next instalment with ${Math.round(LATE_INTEREST * 100)}% interest. ${next}`,
    'Miss another and the Lending House takes the deed. I do hope we understand each other.',
  ];
}

export type LetterKind = 'intro' | 'cleared' | 'foreclosed' | 'charter';

export function letterText(s: GameState, kind: LetterKind): { title: string; body: string; sign: string } {
  const name = s.player.name;
  if (kind === 'intro') {
    const sched = DEBT_SCHEDULE.map((d) => `day ${d.day}: ${d.amount}g`).join(' · ');
    return {
      title: 'A Letter, Sealed in Brass Wax',
      body:
        `Dearest ${name},\n\n` +
        `If you are reading this, I have finally wound down, and The Gilded Gear is yours: the shelves, the scales, ` +
        `the loupe, and the little bell over the door.\n\n` +
        `I am sorry to say it comes with my debt to ${LENDER}. Their man, ${COLLECTOR}, will call on these evenings ` +
        `to collect:\n${sched}\n\n` +
        `Buy low, sell dear, and trust nothing until you have weighed it. The Undercroft below the city is full ` +
        `of lost things, and the Grand Aether Fair pays handsomely for rare ones. Miss one payment and Vane will ` +
        `grumble; miss two and the bank takes the shop.\n\nYou can do this. I always thought you could.`,
      sign: `Your loving ${BENEFACTOR}`,
    };
  }
  if (kind === 'cleared') {
    return {
      title: 'Paid in Full',
      body:
        `${COLLECTOR} folds the last receipt into his ledger and, for the first time, almost smiles.\n\n` +
        `"${TOTAL_DEBT}g, settled in full. ${LENDER} hereby releases all claim on the premises known as The Gilded Gear. ` +
        `The deed is yours, ${name}."\n\n` +
        `He tips his hat on the way out. The little bell over the door rings, and the shop is, at last, entirely ` +
        `your own.\n\nUnder the door that evening: a second envelope, sealed with a brass cog. The Brasswrights' Guild ` +
        `has heard of you. Earn seven Guild Seals, proving yourself at the counter, in the Undercroft and at the Fair, ` +
        `and they will grant The Gilded Gear a Guild Charter. (See the Guild Charter in the evening ledger.)`,
      sign: `Settled on day ${s.day}  ·  Reputation ${s.reputation}`,
    };
  }
  if (kind === 'charter') {
    return {
      title: 'The Guild Charter',
      body:
        `The whole Brasswrights' Guild seems to have squeezed into the shop: aprons, goggles, and one very old dwarf ` +
        `holding a scroll tied with copper wire.\n\n` +
        `"By the vote of the Guild, The Gilded Gear is granted its Charter, and ${name} the title of Guildmaster. ` +
        `Your mark shall be honoured in every market from the docks to the Aether Spire."\n\n` +
        `They hang the charter behind the counter, next to an old portrait of ${BENEFACTOR}. You could swear she's smiling. ` +
        `The bell over the door rings: another customer, another curio. The shop is open as long as you like.`,
      sign: `Granted on day ${s.day}  ·  Reputation ${s.reputation}  ·  ${s.gold}g in the strongbox`,
    };
  }
  return {
    title: 'Notice of Foreclosure',
    body:
      `${COLLECTOR} doesn't sit down. He lays a single sheet on the counter.\n\n` +
      `"By order of ${LENDER}, the premises known as The Gilded Gear, with all stock and fittings, are forfeit ` +
      `against the unpaid debt of the late ${BENEFACTOR}. You have until noon."\n\n` +
      `The bell over the door rings one last time as you step out into the smoke and lamplight. ` +
      `Somewhere, there is always another shop with a dusty "To Let" sign...`,
    sign: `Paid ${s.story.totalPaid}g of ${TOTAL_DEBT}g  ·  Lasted ${s.day} days`,
  };
}
