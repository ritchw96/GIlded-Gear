import Phaser from 'phaser';
import { RES } from '../art/canvas';
import { trophyTexture } from '../art/uiArt';
import { sfx } from '../audio/sfx';
import { checkFeats, FEAT_TIERS, type Feat } from '../game/feats';
import type { GameState } from '../game/state';
import { WIDTH } from '../theme';
import { head, txt } from './text';

const W = 380, H = 76;

/** Checks for newly earned achievements and shows a brass plaque for each. Returns what was earned. */
export function celebrate(scene: Phaser.Scene, s: GameState): Feat[] {
  const fresh = checkFeats(s);
  // An old save can earn a great many at once: show a few, the rest are in the Trophies screen.
  fresh.slice(0, 3).forEach((f, i) => scene.time.delayedCall(300 + i * 2600, () => plaque(scene, f)));
  return fresh;
}

function plaque(scene: Phaser.Scene, f: Feat): void {
  const c = scene.add.container(WIDTH / 2, -H).setDepth(95);
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.45).fillRoundedRect(-W / 2 + 3, -H / 2 + 5, W, H, 10);
  g.fillStyle(0x2a1a0e, 0.96).fillRoundedRect(-W / 2, -H / 2, W, H, 10);
  g.lineStyle(3, 0xc9a14a, 1).strokeRoundedRect(-W / 2, -H / 2, W, H, 10);
  c.add(g);
  c.add(scene.add.image(-W / 2 + 40, 0, trophyTexture(scene, f.tier)).setScale(1.2 / RES));
  c.add(head(scene, -W / 2 + 76, -20, f.name, 18, '#f0d58a').setOrigin(0, 0.5));
  c.add(txt(scene, -W / 2 + 76, 4, f.desc, 15, '#ecdcb4').setOrigin(0, 0.5));
  c.add(txt(scene, -W / 2 + 76, 24, `${FEAT_TIERS[f.tier]} trophy`, 13, '#b89a68', { fontStyle: 'italic' }).setOrigin(0, 0.5));
  sfx('good');
  scene.tweens.chain({
    targets: c,
    tweens: [
      { y: 106, duration: 400, ease: 'Back.easeOut' },
      { y: -H, duration: 350, delay: 1700, ease: 'Quad.easeIn' },
    ],
    onComplete: () => c.destroy(),
  });
}
