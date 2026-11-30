import Phaser from 'phaser';
import { playMusic } from '../audio/music';
import { RES, drawGear, ensureTexture, glow } from '../art/canvas';
import { trophies } from '../game/feats';
import { world } from '../world';
import { TROPHY_SLOTS } from '../world/World';
import { load, newGame, save } from '../game/state';
import { FONT_TITLE, HEIGHT, WIDTH } from '../theme';
import { Button } from '../ui/Button';
import { txt } from '../ui/text';
import { setupCamera } from './camera';
import { settingsLink, soundToggle } from '../ui/soundToggle';

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  create(): void {
    playMusic('title');
    setupCamera(this);
    const saved = load();
    world().setKeeper((saved ?? newGame()).player.look);
    world().setStock(saved?.inventory ?? []);
    world().setTrophies(saved ? trophies(saved, TROPHY_SLOTS) : []);
    world().clearCounterItem();
    this.add.rectangle(0, 0, WIDTH, HEIGHT, 0x0a0604, 0.35).setOrigin(0);

    ensureTexture(this, 'title-gear', 320, 320, (c) => {
      glow(c, 160, 160, 160, 0xffa040, 0.35);
      drawGear(c, 160, 160, 120, 24, 'brass', 6);
    });
    const gear = this.add.image(WIDTH / 2, 206, 'title-gear').setScale(1 / RES).setAlpha(0.55);
    this.tweens.add({ targets: gear, angle: 360, duration: 40000, repeat: -1 });

    const title = txt(this, WIDTH / 2, 196, 'The Gilded Gear', 80, '#f0d58a', {
      fontFamily: FONT_TITLE, fontStyle: '700', stroke: '#1a0e06', strokeThickness: 10,
      shadow: { offsetX: 0, offsetY: 8, color: '#000', blur: 16, fill: true, stroke: true },
    }).setOrigin(0.5);
    const grad = title.context.createLinearGradient(0, 0, 0, title.height);
    grad.addColorStop(0.15, '#fff6d0');
    grad.addColorStop(0.5, '#e8b850');
    grad.addColorStop(0.85, '#9a6418');
    title.setFill(grad);

    txt(this, WIDTH / 2, 280, 'A Steampunk Fantasy Pawn Shop', 30, '#ecdcb4', {
      fontStyle: 'italic', shadow: { offsetX: 0, offsetY: 2, color: '#000', blur: 6, fill: true },
    }).setOrigin(0.5);
    txt(this, WIDTH / 2, 330, 'Inspect their wares. Spot the forgeries. Haggle hard. Sell for profit.', 21, '#d8c49a', {
      shadow: { offsetX: 0, offsetY: 2, color: '#000', blur: 6, fill: true },
    }).setOrigin(0.5);

    const existing = load();
    const go = (scene: 'Shop' | 'Creator', data?: object) => {
      this.cameras.main.fadeOut(500, 0, 0, 0);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start(scene, data));
    };
    const start = (fresh: boolean) => {
      // A new game begins by designing the shopkeeper.
      if (fresh || !existing) {
        go('Creator', { mode: 'new' });
        return;
      }
      save(existing);
      this.registry.set('state', existing);
      go('Shop');
    };

    if (existing) {
      this.add.existing(new Button(this, WIDTH / 2, 410, {
        w: 340, h: 62, size: 22, label: 'Continue', onClick: () => start(false),
      }));
      this.add.existing(new Button(this, WIDTH / 2, 478, {
        w: 300, h: 50, size: 17, label: 'Your Shopkeeper', onClick: () => go('Creator', { mode: 'edit' }),
      }));
      let armed = false;
      const fresh: Button = new Button(this, WIDTH / 2, 540, {
        w: 300, h: 50, size: 17, label: 'New Game', variant: 'red',
        onClick: () => {
          if (armed) start(true);
          else {
            armed = true;
            fresh.setLabel('Tap again to erase save');
          }
        },
      });
      this.add.existing(fresh);
    } else {
      this.add.existing(new Button(this, WIDTH / 2, 450, {
        w: 340, h: 66, size: 24, label: 'Open the Shop', onClick: () => start(true),
      }));
    }

    txt(this, WIDTH / 2, HEIGHT - 26, 'Prototype v0.11', 15, '#8a7458').setOrigin(0.5);
    const feats = txt(this, 190, HEIGHT - 26, '★ Trophies', 16, '#d8c49a', { fontStyle: 'italic' }).setOrigin(0, 0.5);
    feats.setInteractive({ useHandCursor: true }).on('pointerup', () => {
      if (existing) this.registry.set('state', existing);
      this.scene.start('Feats', { from: 'Title' });
    });
    soundToggle(this, WIDTH - 30, HEIGHT - 26);
    settingsLink(this, 30, HEIGHT - 26);
    this.cameras.main.fadeIn(600, 0, 0, 0);
  }
}
