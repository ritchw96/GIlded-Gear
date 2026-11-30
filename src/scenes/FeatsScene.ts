import Phaser from 'phaser';
import { playMusic } from '../audio/music';
import { RES } from '../art/canvas';
import { PANEL_PAD, parchmentPanel, trophyTexture } from '../art/uiArt';
import { earnedFeats, FEAT_TIERS, FEATS } from '../game/feats';
import { load, type GameState } from '../game/state';
import { GOLD_TEXT, HEIGHT, INK, INK_FAINT, INK_SOFT, WIDTH } from '../theme';
import { Button } from '../ui/Button';
import { fitWidth, head, txt } from '../ui/text';
import { setupCamera } from './camera';

const PX = 50, PY = 80, PW = 1180, PH = 580;
const COLS = 4;

/** The trophy cabinet: every achievement, earned or not. Opens from the title or closing time. */
export class FeatsScene extends Phaser.Scene {
  private from: 'Title' | 'Summary' = 'Title';

  constructor() {
    super('Feats');
  }

  init(data: { from?: 'Title' | 'Summary' }): void {
    this.from = data?.from ?? 'Title';
  }

  create(): void {
    playMusic(this.from === 'Title' ? 'title' : 'shop');
    const s = (this.registry.get('state') as GameState | undefined) ?? load();
    const had = earnedFeats(s);
    setupCamera(this);
    this.add.rectangle(0, 0, WIDTH, HEIGHT, 0x0a0604, 0.6).setOrigin(0);
    this.add.image(PX - PANEL_PAD, PY - PANEL_PAD, parchmentPanel(this, PW, PH)).setOrigin(0).setScale(1 / RES);
    head(this, WIDTH / 2, 42, 'Trophies', 32, GOLD_TEXT, {
      stroke: '#1a0e06', strokeThickness: 6, shadow: { offsetX: 0, offsetY: 2, color: '#000', blur: 6, fill: true },
    }).setOrigin(0.5);
    const n = FEATS.filter((f) => had.has(f.id)).length;
    txt(this, WIDTH / 2, PY + 30, `${n} of ${FEATS.length} earned. The finest stand on the shop window sill.`, 17, INK_SOFT, { fontStyle: 'italic' }).setOrigin(0.5);

    const cw = (PW - 60) / COLS, rh = 72;
    FEATS.forEach((f, i) => {
      const x = PX + 34 + (i % COLS) * cw, y = PY + 54 + Math.floor(i / COLS) * rh;
      const got = had.has(f.id);
      this.add.image(x + 22, y + 26, trophyTexture(this, got ? f.tier : 0)).setScale(1 / RES);
      const tw = cw - 66;
      fitWidth(head(this, x + 50, y + 4, f.name, 15, got ? '#7a4a10' : INK_FAINT), tw);
      txt(this, x + 50, y + 25, f.desc, 14, got ? INK : INK_FAINT, { wordWrap: { width: tw }, lineSpacing: -2 });
      if (got) txt(this, x + 22, y + 52, FEAT_TIERS[f.tier], 12, INK_SOFT, { fontStyle: 'italic' }).setOrigin(0.5, 0);
    });

    this.add.existing(new Button(this, WIDTH / 2, HEIGHT - 30, {
      w: 260, h: 46, label: this.from === 'Title' ? 'Back to the Title' : 'Back to the Ledger', size: 16,
      onClick: () => {
        this.cameras.main.fadeOut(300, 0, 0, 0);
        this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start(this.from));
      },
    }));
    this.cameras.main.fadeIn(400, 0, 0, 0);
  }
}
