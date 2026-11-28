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

export const RARITY = [
  { name: 'Common', glow: 0xd9cfb8, ink: '#5a4a35' },
  { name: 'Uncommon', glow: 0x6fdc7f, ink: '#2f6a32' },
  { name: 'Rare', glow: 0x5ab4ff, ink: '#21508f' },
  { name: 'Legendary', glow: 0xffb347, ink: '#9a4f00' },
] as const;

export const hex = (n: number): string => '#' + n.toString(16).padStart(6, '0');
