import Phaser from 'phaser';
import { RES } from '../art/canvas';
import { DIALOG_H, DIALOG_W, PANEL_PAD, dialogTexture, nameplateTexture } from '../art/uiArt';
import { CREAM } from '../theme';
import { head, readable, txt } from './text';

/** Dark wood dialogue plate along the counter, with a brass nameplate and typewriter text. */
export class DialogBox extends Phaser.GameObjects.Container {
  private nameplate: Phaser.GameObjects.Image;
  private nameText: Phaser.GameObjects.Text;
  private bodyText: Phaser.GameObjects.Text;
  private typing?: Phaser.Time.TimerEvent;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y);
    const bg = scene.add.image(-PANEL_PAD, -PANEL_PAD, dialogTexture(scene)).setOrigin(0).setScale(1 / RES);
    this.nameplate = scene.add.image(18, -18, nameplateTexture(scene)).setOrigin(0).setScale(1 / RES);
    this.nameText = head(scene, 18 + 120, -1, '', 15, '#2b1708', {
      shadow: { offsetX: 0, offsetY: 1, color: 'rgba(255,240,200,0.6)', blur: 0, fill: true },
    }).setOrigin(0.5);
    this.bodyText = txt(scene, 24, 26, '', readable(22), CREAM, {
      wordWrap: { width: DIALOG_W - 48 },
      lineSpacing: 2,
      shadow: { offsetX: 0, offsetY: 1.5, color: 'rgba(0,0,0,0.7)', blur: 2, fill: true },
    });
    this.add([bg, this.nameplate, this.nameText, this.bodyText]);
    this.setSize(DIALOG_W, DIALOG_H).setDepth(20).setAlpha(0);
    this.setInteractive().setData('nonav', true);
    this.on('pointerup', () => this.finishTyping());
    scene.add.existing(this);
  }

  say(name: string, text: string): void {
    this.nameText.setText(name);
    const fitScale = Math.min(1, 200 / Math.max(1, this.nameText.width));
    this.nameText.setScale(fitScale);
    this.nameplate.setVisible(name !== '');
    this.nameText.setVisible(name !== '');
    this.typing?.remove();
    let shown = 0;
    this.bodyText.setText('');
    this.typing = this.scene.time.addEvent({
      delay: 16,
      repeat: text.length - 1,
      callback: () => {
        shown++;
        this.bodyText.setText(text.slice(0, shown));
      },
    });
    this.bodyText.setData('full', text);
    this.scene.tweens.killTweensOf(this);
    this.scene.tweens.add({ targets: this, alpha: 1, duration: 200 });
  }

  finishTyping(): void {
    this.typing?.remove();
    const full = this.bodyText.getData('full') as string | undefined;
    if (full) this.bodyText.setText(full);
  }

  hide(): void {
    this.typing?.remove();
    this.scene.tweens.killTweensOf(this);
    this.scene.tweens.add({ targets: this, alpha: 0, duration: 250 });
  }
}
