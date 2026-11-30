import Phaser from 'phaser';
import { playMusic } from '../audio/music';
import { RES } from '../art/canvas';
import { PANEL_PAD, parchmentPanel } from '../art/uiArt';
import { earnedFeats, FEATS } from '../game/feats';
import { rankTitle } from '../game/legacy';
import { shopLevel } from '../game/progression';
import { load, newGame, type GameState } from '../game/state';
import { HEIGHT, INK, INK_SOFT, WIDTH } from '../theme';
import { Button } from '../ui/Button';
import { confirmPlus } from '../ui/plus';
import { head, txt } from '../ui/text';
import { world } from '../world';
import { setupCamera } from './camera';

/** The end of the story: the shop's whole history on one page, then carry on or start over. */
export class EndingScene extends Phaser.Scene {
  constructor() {
    super('Ending');
  }

  create(): void {
    const s = (this.registry.get('state') as GameState | undefined) ?? load() ?? newGame();
    setupCamera(this);
    playMusic('title');
    world().setKeeper(s.player.look);
    this.add.rectangle(0, 0, WIDTH, HEIGHT, 0x000000, 0.6).setOrigin(0);
    const w = 720, h = 640, x = (WIDTH - w) / 2, y = (HEIGHT - h) / 2;
    this.add.image(x - PANEL_PAD, y - PANEL_PAD, parchmentPanel(this, w, h)).setOrigin(0).setScale(1 / RES);
    head(this, WIDTH / 2, y + 48, 'The Story of The Gilded Gear', 28, '#5a3610').setOrigin(0.5);
    txt(this, WIDTH / 2, y + 84, `${s.player.name}, ${rankTitle(s)}${s.plus ? `  ·  New Game+ ${s.plus}` : ''}`, 20, INK_SOFT, { fontStyle: 'italic' }).setOrigin(0.5);

    const gold = (n: number) => `${n.toLocaleString('en-GB')}g`;
    const had = earnedFeats(s);
    const rows: [string, string][] = [
      ['Days behind the counter', `${s.day}`],
      ['Shop level', `${shopLevel(s)}`],
      ['Sold, all told', `${s.stats.sold} pieces for ${gold(s.stats.earned)}`],
      ['Finest sale', gold(s.stats.bestSale)],
      ['Paid to the Lending House', gold(s.story.totalPaid)],
      ['Forgeries turned away', `${s.stats.fakesTurned}`],
      ['Commissions completed', `${s.stats.commissions}`],
      ['Wanted thieves caught', `${s.stats.wanted}`],
      ['Delves and raids', `${s.expeditions.delves} and ${s.raids.fought}`],
      ['Trophies', `${FEATS.filter((f) => had.has(f.id)).length} of ${FEATS.length}`],
    ];
    rows.forEach(([a, b], i) => {
      const ry = y + 122 + i * 38;
      const objs = [
        txt(this, x + 70, ry, a, 20, INK_SOFT),
        txt(this, x + w - 70, ry, b, 20, INK, { fontStyle: '600' }).setOrigin(1, 0),
        this.add.graphics().lineStyle(1, 0x8a6a40, 0.25).lineBetween(x + 70, ry + 31, x + w - 70, ry + 31),
      ];
      objs.forEach((o) => o.setAlpha(0));
      this.tweens.add({ targets: objs, alpha: 1, duration: 400, delay: 400 + i * 220 });
    });
    txt(this, WIDTH / 2, y + h - 104, 'Thank you for keeping the shop.', 20, '#7a4a10', { fontStyle: 'italic' }).setOrigin(0.5);

    const leave = (to: string, data?: object) => {
      this.cameras.main.fadeOut(400, 0, 0, 0);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start(to, data));
    };
    this.add.existing(new Button(this, WIDTH / 2 - 150, y + h - 52, { w: 280, h: 54, size: 18, label: 'Keep the Shop', variant: 'green', onClick: () => leave('Shop') }));
    this.add.existing(new Button(this, WIDTH / 2 + 150, y + h - 52, { w: 280, h: 54, size: 18, label: 'New Game+', onClick: () => confirmPlus(this, s) }));
    this.cameras.main.fadeIn(600, 0, 0, 0);
  }
}
