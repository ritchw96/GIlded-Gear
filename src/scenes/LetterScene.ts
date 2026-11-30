import Phaser from 'phaser';
import { RES, ensureTexture, radial } from '../art/canvas';
import { PANEL_PAD, parchmentPanel } from '../art/uiArt';
import { clearSave, load, newGame, save, type GameState } from '../game/state';
import { letterText, type LetterKind } from '../game/story';
import { sfx } from '../audio/sfx';
import { playMusic } from '../audio/music';
import { HEIGHT, INK, INK_SOFT, WIDTH } from '../theme';
import { Button } from '../ui/Button';
import { head, txt } from '../ui/text';
import { world } from '../world';
import { setupCamera } from './camera';

export interface LetterData {
  kind: LetterKind;
}

/** Full-screen story letters: the inheritance, paying off the debt, and foreclosure. */
export class LetterScene extends Phaser.Scene {
  private kind: LetterKind = 'intro';

  constructor() {
    super('Letter');
  }

  init(data: LetterData): void {
    this.kind = data?.kind ?? 'intro';
  }

  create(): void {
    const s = (this.registry.get('state') as GameState | undefined) ?? load() ?? newGame();
    this.registry.set('state', s);
    setupCamera(this);
    playMusic(this.kind === 'foreclosed' ? null : 'title');
    world().setKeeper(s.player.look);
    world().clearCounterItem();
    this.add.rectangle(0, 0, WIDTH, HEIGHT, 0x000000, this.kind === 'foreclosed' ? 0.78 : 0.62).setOrigin(0);

    const { title, body, sign } = letterText(s, this.kind);
    const w = 760, h = 640, x = (WIDTH - w) / 2, y = (HEIGHT - h) / 2;
    const sheet = this.add.container(0, 30).setAlpha(0);
    sheet.add(this.add.image(x - PANEL_PAD, y - PANEL_PAD, parchmentPanel(this, w, h)).setOrigin(0).setScale(1 / RES));
    sheet.add(head(this, WIDTH / 2, y + 50, title, 28, this.kind === 'foreclosed' ? '#7a1a10' : '#5a3610').setOrigin(0.5));
    sheet.add(txt(this, x + 56, y + 92, body, this.kind === 'intro' ? 18 : 20, INK, {
      wordWrap: { width: w - 112 }, lineSpacing: 3, fontStyle: 'italic',
    }));
    sheet.add(txt(this, x + w - 56, y + h - 120, sign, 18, INK_SOFT, { fontStyle: 'italic' }).setOrigin(1, 0.5));

    // A wax seal in the corner
    const seal = ensureTexture(this, `seal-${this.kind}`, 120, 120, (c) => {
      const col = this.kind === 'foreclosed' ? 0x5a1a1a : this.kind === 'cleared' ? 0x2f6a32 : this.kind === 'charter' || this.kind === 'grand' ? 0x8a6a10 : 0x9a2a18;
      c.fillStyle = radial(c, 52, 50, 50, [[0, '#' + (col + 0x303030).toString(16)], [1, '#' + col.toString(16).padStart(6, '0')]]);
      c.beginPath();
      for (let i = 0; i <= 24; i++) {
        const a = (i / 24) * Math.PI * 2, r = 46 + (i % 2 ? 4 : 0);
        c.lineTo(60 + Math.cos(a) * r, 60 + Math.sin(a) * r);
      }
      c.fill();
      c.strokeStyle = 'rgba(255,230,200,0.35)';
      c.lineWidth = 3;
      c.beginPath();
      c.arc(60, 60, 30, 0, Math.PI * 2);
      c.stroke();
      c.font = 'bold 34px Cinzel, serif';
      c.fillStyle = 'rgba(255,230,200,0.55)';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(this.kind === 'foreclosed' ? 'CL' : 'GG', 60, 62);
    });
    sheet.add(this.add.image(x + 90, y + h - 104, seal).setScale(1 / RES).setAngle(-12));

    const done = (to: 'Shop' | 'Creator' | 'Title' | 'Ending', data?: object) => {
      this.cameras.main.fadeOut(500, 0, 0, 0);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start(to, data));
    };
    const by = y + h - 50;
    if (this.kind === 'foreclosed') {
      clearSave();
      sheet.add(new Button(this, WIDTH / 2 - 150, by, { w: 270, h: 54, label: 'Begin Again', size: 18, onClick: () => done('Creator', { mode: 'new' }) }));
      sheet.add(new Button(this, WIDTH / 2 + 150, by, { w: 270, h: 54, label: 'Title Screen', size: 18, variant: 'red', onClick: () => done('Title') }));
      sfx('doom');
    } else {
      sheet.add(new Button(this, WIDTH / 2, by, {
        w: 320, h: 56, size: 19, variant: this.kind === 'cleared' || this.kind === 'charter' || this.kind === 'grand' ? 'green' : undefined,
        label: this.kind === 'intro' ? 'Open the Shop' : this.kind === 'grand' ? 'Look Back' : 'Back to Business',
        onClick: () => {
          if (this.kind === 'intro') s.story.introSeen = true;
          s.story.event = undefined;
          save(s);
          done(this.kind === 'grand' ? 'Ending' : 'Shop');
        },
      }));
      sfx(this.kind === 'cleared' || this.kind === 'charter' || this.kind === 'grand' ? 'fanfare' : 'paper');
    }

    this.tweens.add({ targets: sheet, alpha: 1, y: 0, duration: 700, ease: 'Cubic.easeOut' });
    this.cameras.main.fadeIn(600, 0, 0, 0);
  }
}
