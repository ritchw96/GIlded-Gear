import Phaser from 'phaser';
import { setSettings, settings } from '../game/settings';
import { save, type GameState } from '../game/state';
import type { CoachNote, CoachScene } from '../scenes/CoachScene';

/**
 * First-time tips: a note from Hesper's shop manual the first time each newer system turns up, so the game
 * explains itself as it opens up (the day-one tutorial only covers the basics). Each shows once per save;
 * "Turn off tips" (or Settings) silences them all.
 */
export type HintId =
  | 'watch' | 'browse' | 'request' | 'stolen' | 'constable' | 'wanted' | 'tiers' | 'fair' | 'event' | 'workshop' | 'notice';

export const HINTS: Record<HintId, string> = {
  watch: "A failed test means a forgery, and you needn't just send the forger away. Call the Watch and they pay a finder's fee, and your standing with the Watch rises. Be sure, though: accuse an honest seller and it backfires.",
  browse: 'Someone is lingering by your shelves. Most are just browsing, but hoods, shifty eyes and fidgeting hands can mean a pickpocket. Keep an eye on them to be safe, or call the Watch if you are sure.',
  request: "A regular wants you to find something. Accept, and when a piece of that kind and rarity (or better) is on your shelves, they'll come back and pay well over the odds. Miss the deadline and they'll be disappointed.",
  stolen: 'This piece matches a Watch notice: it was stolen. Buy it and a constable may come to take it back. Calling the Watch on the seller earns a reward instead.',
  constable: "The City Watch keeps an eye on what's sold in this city. Stolen goods on your shelves (or sold on) can be traced back to you, which costs reputation and Watch standing.",
  wanted: "The Watch now shares its Wanted board with you (the Notice Board, at closing time). Study the posters: master thieves come in disguised as ordinary sellers. Call the Watch on one to claim the bounty.",
  tiers: 'You can now choose how dangerous a night out is. Perilous and Deadly nights have tougher foes, but bring back far more materials, coin and rarer relics.',
  fair: "It's the night of the Grand Aether Fair. Collectors there pay far more than shop customers for rare, fine pieces. Choose up to three lots, set a reserve, and talk them up if you dare.",
  event: 'Something is happening in the city. Events like this change what sells and who comes through the door for a few days. Check the Notice Board to see what is on.',
  workshop: 'Materials from the Foundry raids can be crafted into guaranteed-genuine stock in the Workshop. Your expedition kit and raid gear are upgraded there too.',
  notice: 'The Notice Board (at closing time) shows your standing with the City Watch, any commissions you have accepted, and later the Wanted board.',
};

export function hintSeen(s: GameState, id: HintId): boolean {
  return s.hints.includes(id);
}

/**
 * Shows a tip over the given scene if it hasn't been seen (and tips are on, and the tutorial is over).
 * Returns true if one was shown, and then `then` runs when it's dismissed. Returns false (and doesn't call
 * `then`) if nothing was shown, so callers carry on themselves.
 */
export function hint(scene: Phaser.Scene, s: GameState, id: HintId, at: Pick<CoachNote, 'x' | 'y' | 'point'>, then?: () => void): boolean {
  if (!settings().tips || !s.tutorialDone || s.hints.includes(id)) return false;
  s.hints.push(id);
  save(s);
  // Never leave a tip floating over the next screen.
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { if (scene.scene.isActive('Coach')) scene.scene.stop('Coach'); });
  const show = () => {
    const coach = scene.scene.get('Coach') as CoachScene;
    coach.show({
      ...at, text: HINTS[id], ok: 'Got it',
      onOk: () => {
        scene.scene.stop('Coach');
        then?.();
      },
    });
  };
  if (scene.scene.isActive('Coach')) show();
  else {
    scene.scene.launch('Coach', { onSkip: () => { setSettings({ tips: false }); scene.scene.stop('Coach'); then?.(); }, skipLabel: 'Turn off tips' });
    scene.scene.get('Coach').events.once(Phaser.Scenes.Events.CREATE, show);
  }
  return true;
}
