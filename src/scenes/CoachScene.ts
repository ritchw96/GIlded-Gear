import Phaser from 'phaser';
import { RES } from '../art/canvas';
import { PANEL_PAD, parchmentPanel } from '../art/uiArt';
import { sfx } from '../audio/sfx';
import { INK, INK_FAINT } from '../theme';
import { Button } from '../ui/Button';
import { head, readable, txt } from '../ui/text';
import { setupCamera } from './camera';

export interface CoachNote {
  text: string;
  /** Top-left of the note. */
  x: number;
  y: number;
  /** Optional point the brass arrow should indicate. */
  point?: { x: number; y: number };
  /** Shows a button that dismisses the note (and runs onOk). */
  ok?: string;
  onOk?: () => void;
}

const NOTE_W = 350;

/**
 * Tutorial overlay: a note from Great-Aunt Hesper's shop manual, with a bobbing arrow at the thing to tap.
 * Runs above every other scene (including the 3D inspection) and never blocks input outside the note.
 */
export class CoachScene extends Phaser.Scene {
  private note?: Phaser.GameObjects.Container;
  private arrow?: Phaser.GameObjects.Container;
  private onSkip?: () => void;
  private skipLabel = 'Skip tutorial';

  constructor() {
    super('Coach');
  }

  init(data: { onSkip?: () => void; skipLabel?: string }): void {
    this.onSkip = data?.onSkip;
    this.skipLabel = data?.skipLabel ?? 'Skip tutorial';
    this.note = this.arrow = undefined;
  }

  create(): void {
    setupCamera(this);
  }

  show(n: CoachNote): void {
    this.hide();
    this.scene.bringToTop();
    const lines = txt(this, 0, 0, n.text, readable(17), INK, { wordWrap: { width: NOTE_W - 56 }, lineSpacing: 2 });
    const h = Math.max(120, lines.height + 92 + (n.ok ? 52 : 0));
    const c = this.add.container(n.x, n.y).setDepth(10);
    c.add(this.add.image(-PANEL_PAD, -PANEL_PAD, parchmentPanel(this, NOTE_W, h)).setOrigin(0).setScale(1 / RES));
    c.add(head(this, NOTE_W / 2, 26, "Hesper's Shop Manual", 13, '#7a4a18').setOrigin(0.5));
    lines.setPosition(28, 48);
    c.add(lines);
    const skip = txt(this, NOTE_W - 30, h - (n.ok ? 66 : 14), this.skipLabel, 13, INK_FAINT, { fontStyle: 'italic' }).setOrigin(1, 1);
    skip.setInteractive({ useHandCursor: true }).on('pointerup', () => {
      this.hide();
      this.onSkip?.();
    });
    c.add(skip);
    if (n.ok) {
      c.add(new Button(this, NOTE_W / 2, h - 34, {
        w: 180, h: 42, size: 16, label: n.ok, variant: 'green',
        onClick: () => {
          this.hide();
          n.onOk?.();
        },
      }));
    }
    c.setAlpha(0).setScale(0.95);
    this.tweens.add({ targets: c, alpha: 1, scale: 1, duration: 260, ease: 'Back.easeOut' });
    this.note = c;
    sfx('paper');

    if (n.point) {
      // A brass arrow from the nearest edge of the note towards the target, bobbing along its length.
      const cx = n.x + NOTE_W / 2, cy = n.y + h / 2;
      const ang = Math.atan2(n.point.y - cy, n.point.x - cx);
      const a = this.add.container(n.point.x, n.point.y).setDepth(11).setRotation(ang);
      const g = this.add.graphics();
      g.fillStyle(0x1a0e06, 0.6).fillTriangle(-4, 2, -34, -14, -34, 18).fillRect(-74, -4, 42, 12);
      g.fillStyle(0xf0c860, 1).fillTriangle(-6, 0, -36, -16, -36, 16).fillRect(-76, -6, 42, 12);
      g.lineStyle(2, 0x6a4010, 1).strokeTriangle(-6, 0, -36, -16, -36, 16);
      a.add(g);
      this.tweens.add({ targets: g, x: -14, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.arrow = a;
    }
  }

  hide(): void {
    this.note?.destroy();
    this.arrow?.destroy();
    this.note = this.arrow = undefined;
  }
}
