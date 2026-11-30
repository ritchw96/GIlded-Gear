import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { RES } from '../art/canvas';
import { buttonTexture, type ButtonState, type ButtonVariant } from '../art/uiArt';
import { head } from './text';

/** A phone or tablet (coarse pointer): buttons get bigger tap targets. */
export const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

export interface ButtonOpts {
  w: number;
  h: number;
  label: string;
  onClick: () => void;
  variant?: ButtonVariant;
  size?: number;
}

/** A brass (or enamel) push-button. Add it to a container, or call scene.add.existing. */
export class Button extends Phaser.GameObjects.Container {
  private img: Phaser.GameObjects.Image;
  private label: Phaser.GameObjects.Text;
  private keys: Record<ButtonState, string>;
  private enabled = true;
  private hovering = false;

  constructor(scene: Phaser.Scene, x: number, y: number, private opts: ButtonOpts) {
    super(scene, x, y);
    const v = opts.variant ?? 'brass';
    this.keys = {
      idle: buttonTexture(scene, v, opts.w, opts.h, 'idle'),
      hover: buttonTexture(scene, v, opts.w, opts.h, 'hover'),
      down: buttonTexture(scene, v, opts.w, opts.h, 'down'),
    };
    this.img = scene.add.image(0, 0, this.keys.idle).setScale(1 / RES);
    const brass = v === 'brass';
    this.label = head(scene, 0, 0, opts.label, opts.size ?? 18, brass ? '#2b1708' : '#f8ecd2', {
      align: 'center',
      shadow: brass
        ? { offsetX: 0, offsetY: 1, color: 'rgba(255,240,200,0.6)', blur: 0, fill: true }
        : { offsetX: 0, offsetY: 1.5, color: 'rgba(0,0,0,0.6)', blur: 1, fill: true },
    }).setOrigin(0.5);
    this.add([this.img, this.label]);
    this.fitLabel();
    this.setSize(opts.w, opts.h);
    // On touch screens the game is scaled down, so give fingers a taller target than the button draws.
    const px = TOUCH ? 4 : 0, py = TOUCH ? Math.max(4, (52 - opts.h) / 2 + 3) : 0;
    this.setInteractive({
      hitArea: new Phaser.Geom.Rectangle(-px, -py, opts.w + px * 2, opts.h + py * 2),
      hitAreaCallback: Phaser.Geom.Rectangle.Contains,
      useHandCursor: true,
    });
    this.on('pointerover', () => { this.hovering = true; this.show(this.enabled ? 'hover' : 'idle'); });
    this.on('pointerout', () => { this.hovering = false; this.show('idle'); });
    this.on('pointerdown', () => { if (this.enabled) this.show('down'); });
    this.on('pointerup', () => {
      if (!this.enabled) return;
      this.show(this.hovering ? 'hover' : 'idle');
      sfx('click');
      opts.onClick();
    });
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  get text(): string {
    return this.label.text;
  }

  get variant(): ButtonVariant {
    return this.opts.variant ?? 'brass';
  }

  setLabel(s: string): this {
    this.label.setText(s);
    this.fitLabel();
    return this;
  }

  setEnabled(on: boolean): this {
    this.enabled = on;
    this.setAlpha(on ? 1 : 0.45);
    this.show('idle');
    return this;
  }

  private fitLabel(): void {
    this.label.setScale(1);
    const max = this.opts.w - 20;
    if (this.label.width > max) this.label.setScale(max / this.label.width);
  }

  private show(state: ButtonState): void {
    this.img.setTexture(this.keys[state]);
    this.label.y = state === 'down' ? 1.5 : 0;
  }
}
