import { pick } from './rng';

const LINES: Record<string, string[]> = {
  'greet.honest': [
    "Good day! I found this {item} in my late uncle's attic. Would you make me an offer?",
    "Afternoon. I'm clearing out the workshop. What would you give for this {item}?",
  ],
  'greet.desperate': [
    'Please... the rent is due. Will you buy my {item}?',
    "I hate to part with it, but I need coin. It's a {item}.",
  ],
  'greet.shrewd': [
    "A {item}, by {maker}. I know exactly what it's worth, so let's not waste time.",
    "I've had three offers on this {item} already. Impress me.",
  ],
  'greet.conartist': [
    'Psst! Genuine {maker}, this {item}. Fell off an airship, if you follow. Quick sale?',
    "Rare {item}, friend! Real as rain. But I'm in a hurry, so no fussing, eh?",
  ],
  'greet.clueless': [
    'Found this {item} at a market stall. Is it worth anything?',
    'My aunt says this {item} is valuable. I have no idea, honestly.',
  ],
  'buyer.greet': [
    "That {item} on your shelf. What are you asking for it?",
    "I've been hunting for a {item} like that one. How much?",
    'Ooh, is that {item} for sale?',
  ],
  nervous: [
    'Careful! No need to look so closely...',
    "It's real, it's real! Are we done?",
    'Why all the poking about, eh?',
  ],
  impatient: [
    "It's genuine. Are we finished?",
    "I haven't got all day, shopkeeper.",
    'Must you?',
  ],
  'seller.accept': ['Deal! Pleasure doing business.', 'Done. Take good care of it.', "Fair enough. It's yours."],
  'seller.counter': ['Hmm. I could go down to {price}.', 'Not quite. Make it {price}?', 'Meet me at {price} and we have a deal.'],
  insulted: ["Is that a joke? Don't insult me.", "For that? I'd rather melt it down!"],
  'leave.angry': ["Forget it. I'll try the shop across the canal.", "You've wasted my afternoon. Good day!"],
  'leave.polite': ['Very well. Good day.', 'Ah well. Perhaps another time.'],
  caught: ["Tch. Can't fool you, eh? Worth a try.", "Fine, fine. I'll find a less observant shop."],
  shocked: ['A fake?! Oh no... I was told it was real.', 'Forged? Blast. I paid good coin for that.'],
  'buyer.accept': ["Wonderful! I'll take it.", 'Sold! Wrap it up, please.'],
  'buyer.counter': ['Too rich for me. How about {price}?', 'I could do {price}, no more.'],
  'buyer.insulted': ['{price}?! Are you mad?', 'Ha! Not even close.'],
  'buyer.spotted': ['Wait... this is a forgery! How dare you!', "This is a fake! I'll be telling everyone about this shop."],
};

export function say(key: string, vars: Record<string, string | number> = {}): string {
  const options = LINES[key] ?? [key];
  const line = pick(options).replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`));
  // "a Everyday Glyphblade" -> "an Everyday Glyphblade"
  return line.replace(/\b([Aa]) ([AEIOUaeiou])/g, '$1n $2');
}

export const TIPS = [
  'Tip: con artists get nervous when you inspect their goods.',
  'Tip: a fake can pass one check and fail another. Rare forgeries hide better.',
  "Tip: shrewd sellers hate dawdling. Each check tests their patience.",
  'Tip: lowball too hard and a customer may storm out.',
  'Tip: selling a forgery to a sharp-eyed buyer will hurt your reputation.',
  'Tip: higher reputation brings rarer items and richer buyers.',
  'Tip: caught a forger? Call the Watch for a reward. Accuse an honest seller and it backfires.',
  'Tip: hoods, shifty eyes and lingering by the shelves: watch out for pickpockets.',
  'Tip: a bargain with no questions asked may be stolen. The Watch can trace it back to you.',
  'Tip: regulars pay handsomely when you find the pieces they ask for.',
];

/** "a lantern" / "an aether lantern". */
export function aOrAn(word: string): string {
  if (/goggles$/i.test(word)) return `a pair of ${word}`;
  return `${/^[aeiou]/i.test(word) ? 'an' : 'a'} ${word}`;
}
