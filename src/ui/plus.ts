import Phaser from 'phaser';
import { RES } from '../art/canvas';
import { PANEL_PAD, parchmentPanel } from '../art/uiArt';
import { newGamePlus } from '../game/legacy';
import { save, type GameState } from '../game/state';
import { totalDebt } from '../game/story';
import { HEIGHT, INK, INK_SOFT, WIDTH } from '../theme';
import { Button } from './Button';
import { head, txt } from './text';

/** Asks before starting New Game+ (it replaces the current shop), then opens the new letter. */
export function confirmPlus(scene: Phaser.Scene, s: GameState): void {
  const next = newGamePlus(s);
  const c = scene.add.container(0, 0).setDepth(80);
  c.add(scene.add.rectangle(0, 0, WIDTH, HEIGHT, 0x000000, 0.6).setOrigin(0).setInteractive());
  const w = 620, h = 400, x = (WIDTH - w) / 2, y = (HEIGHT - h) / 2;
  c.add(scene.add.image(x - PANEL_PAD, y - PANEL_PAD, parchmentPanel(scene, w, h)).setOrigin(0).setScale(1 / RES));
  c.add(head(scene, WIDTH / 2, y + 46, `New Game+ ${next.plus}`, 28, '#5a3610').setOrigin(0.5));
  c.add(txt(scene, x + 60, y + 88,
    `The debt this time: ${totalDebt(next).toLocaleString('en-GB')}g.\n\n` +
    'You keep: your shopkeeper, shop level, Guild seals and Charter, and your trophies.\n\n' +
    'You lose: gold, stock, improvements, Workshop gear, reputation and Watch standing. This shop is replaced for good.',
    19, INK, { wordWrap: { width: w - 120 }, lineSpacing: 2 }));
  c.add(txt(scene, WIDTH / 2, y + h - 98, 'To keep a copy, export your save in Settings first.', 15, INK_SOFT, { fontStyle: 'italic' }).setOrigin(0.5));
  c.add(new Button(scene, WIDTH / 2 - 140, y + h - 52, { w: 250, h: 50, size: 17, label: 'Not Yet', onClick: () => c.destroy() }));
  c.add(new Button(scene, WIDTH / 2 + 140, y + h - 52, {
    w: 250, h: 50, size: 17, label: 'Start Over', variant: 'red',
    onClick: () => {
      save(next);
      scene.registry.set('state', next);
      scene.cameras.main.fadeOut(500, 0, 0, 0);
      scene.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => scene.scene.start('Letter', { kind: 'intro' }));
    },
  }));
}
