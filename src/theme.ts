/** World (layout) size. Everything is positioned in these units. */
export const WIDTH = 1280;
export const HEIGHT = 720;
/** The canvas renders at 1.5x the layout size so art stays crisp on modern screens. */
export const ZOOM = 1.5;

export const FONT = '"EB Garamond", Georgia, serif';
export const FONT_HEAD = 'Cinzel, "EB Garamond", Georgia, serif';
export const FONT_TITLE = '"Cinzel Decorative", Cinzel, Georgia, serif';

export const C = {
  ink: 0x1a120b,
  wall: 0x2b2118,
  wood: 0x4a2f1c,
  woodDark: 0x2e1d11,
  woodLight: 0x6b4429,
  brass: 0xc9a14a,
  brassDark: 0x7a5a22,
  brassLight: 0xf0d58a,
  copper: 0xb8734a,
  steel: 0x9aa3ad,
  paper: 0xf1e4c4,
  paperDark: 0xd8c497,
  red: 0xd98a6a,
  green: 0x9cc46e,
};

/** Text colours on parchment and on dark wood. */
export const INK = '#2b1a0e';
export const INK_SOFT = '#5a4230';
export const INK_FAINT = '#8a7458';
export const CREAM = '#f3e6c8';
export const GOLD_TEXT = '#f0d58a';

/** Rarities. Each has its own mark as well as a colour, so it never takes colour vision to tell them apart. */
export const RARITY: { name: string; mark: string; glow: number; ink: string }[] = [
  { name: 'Common', mark: '●', glow: 0xd9cfb8, ink: '#5a4a35' },
  { name: 'Uncommon', mark: '▲', glow: 0x6fdc7f, ink: '#2f6a32' },
  { name: 'Rare', mark: '◆', glow: 0x5ab4ff, ink: '#21508f' },
  { name: 'Legendary', mark: '★', glow: 0xffb347, ink: '#9a4f00' },
];

/** "◆ Rare" */
export const rarityTag = (r: number): string => `${RARITY[r].mark} ${RARITY[r].name}`;

const STANDARD = RARITY.map((r) => ({ glow: r.glow, ink: r.ink }));
// Pale, sky blue, deep blue and amber differ in lightness as well as hue.
const SAFE = [
  { glow: 0xd9cfb8, ink: '#5a4a35' }, { glow: 0x7fd4ff, ink: '#1f6f9a' }, { glow: 0x4a6aff, ink: '#1c2f8a' }, { glow: 0xffb000, ink: '#8a4a00' },
];
/** Greens and reds that mean good and bad, as blues and ambers. */
const SWAP: Record<string, string> = {
  '#2f5e24': '#174f8f', '#b8f08a': '#8fd0ff',
  '#9a2a18': '#8f4a00', '#8a2a18': '#8f4a00', '#a8301f': '#8f4a00', '#ffa08a': '#ffc24a', '#ff8a6a': '#ffc24a', '#ff9a7a': '#ffc24a',
};
let safe = false;

/** Colour-blind palette: swaps the rarity colours and every good/bad green and red for blues and ambers. */
export function setColourSafe(on: boolean): void {
  safe = on;
  RARITY.forEach((r, i) => Object.assign(r, (on ? SAFE : STANDARD)[i]));
}

export const colourSafe = (): boolean => safe;

/** A text colour, adjusted for the colour-blind palette. */
export const tint = (c: string): string => (safe ? SWAP[c] ?? c : c);

export const hex = (n: number): string => '#' + n.toString(16).padStart(6, '0');
