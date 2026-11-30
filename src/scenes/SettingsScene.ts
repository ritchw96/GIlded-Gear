import Phaser from 'phaser';
import { RES } from '../art/canvas';
import { PANEL_PAD, parchmentPanel } from '../art/uiArt';
import { audioPrefs, setPrefs } from '../audio/engine';
import { sfx } from '../audio/sfx';
import { setSettings, settings } from '../game/settings';
import { clearSave, load, save, type GameState } from '../game/state';
import { HEIGHT, INK, INK_FAINT, INK_SOFT, WIDTH } from '../theme';
import { Button } from '../ui/Button';
import { showExport, showImport } from '../ui/saveTransfer';
import { head, txt } from '../ui/text';
import { setupCamera } from './camera';

export interface SettingsData {
  /** The paused scene underneath (resumed on close, stopped if the save is erased). */
  from: string;
}

const W = 640, H = 690;

/** Volume, screen shake, fullscreen, replaying the tutorial and erasing the save. Opens over any scene. */
export class SettingsScene extends Phaser.Scene {
  private from = 'Title';
  private body!: Phaser.GameObjects.Container;
  private eraseArmed = false;

  constructor() {
    super('Settings');
  }

  init(data: SettingsData): void {
    this.from = data?.from ?? 'Title';
    this.eraseArmed = false;
  }

  create(): void {
    setupCamera(this);
    // Swallow clicks so the scene underneath can't be used while settings are open.
    this.add.rectangle(0, 0, WIDTH, HEIGHT, 0x000000, 0.6).setOrigin(0).setInteractive();
    const x = (WIDTH - W) / 2, y = (HEIGHT - H) / 2;
    this.add.image(x - PANEL_PAD, y - PANEL_PAD, parchmentPanel(this, W, H)).setOrigin(0).setScale(1 / RES);
    head(this, WIDTH / 2, y + 46, 'Settings', 30, '#5a3610').setOrigin(0.5);
    this.body = this.add.container(0, 0);
    this.add.existing(new Button(this, WIDTH / 2, y + H - 36, { w: 220, h: 44, label: 'Close', size: 18, variant: 'green', onClick: () => this.close() }));
    this.input.keyboard?.on('keydown-ESC', () => this.close());
    this.render();
  }

  private render(): void {
    this.body.removeAll(true);
    const b = this.body;
    const x = (WIDTH - W) / 2, y = (HEIGHT - H) / 2;
    const lx = x + 50, rx = x + W - 50;
    let ry = y + 100;
    const row = (label: string, hint?: string) => {
      b.add(txt(this, lx, hint ? ry - 8 : ry, label, 20, INK, { fontStyle: '600' }).setOrigin(0, 0.5));
      if (hint) b.add(txt(this, lx, ry + 14, hint, 14, INK_FAINT, { fontStyle: 'italic' }).setOrigin(0, 0.5));
      b.add(this.add.graphics().lineStyle(1, 0x8a6a40, 0.2).lineBetween(lx, ry + 26, rx, ry + 26));
      const at = ry;
      ry += 49;
      return at;
    };

    const volume = (label: string, key: 'music' | 'sfx') => {
      const at = row(label);
      const v = audioPrefs()[key];
      const bx = rx - 270;
      const bar = this.add.graphics();
      for (let i = 0; i < 10; i++) {
        const on = i < Math.round(v * 10);
        bar.fillStyle(on ? 0xc9a14a : 0xd8c8a0, 1).fillRoundedRect(bx + 36 + i * 15, at - 9, 11, 18, 3);
        bar.lineStyle(1, 0x6a4a18, on ? 0.9 : 0.35).strokeRoundedRect(bx + 36 + i * 15, at - 9, 11, 18, 3);
      }
      b.add(bar);
      b.add(txt(this, rx - 50, at, `${Math.round(v * 100)}%`, 18, INK_SOFT).setOrigin(1, 0.5));
      const step = (d: number) => {
        const next = Math.max(0, Math.min(1, Math.round((audioPrefs()[key] + d) * 10) / 10));
        setPrefs({ [key]: next, muted: false });
        if (key === 'sfx') sfx('coin');
        this.render();
      };
      b.add(new Button(this, bx + 10, at, { w: 40, h: 36, label: '−', size: 18, onClick: () => step(-0.1) }));
      b.add(new Button(this, rx - 20, at, { w: 40, h: 36, label: '+', size: 18, onClick: () => step(0.1) }));
    };
    volume('Music volume', 'music');
    volume('Sound effects', 'sfx');

    const toggle = (label: string, hint: string, on: boolean, flip: () => void, onText = 'On', offText = 'Off') => {
      const at = row(label, hint);
      b.add(new Button(this, rx - 70, at, {
        w: 140, h: 40, size: 16, label: on ? onText : offText, variant: on ? 'green' : undefined,
        onClick: () => {
          flip();
          this.render();
        },
      }));
    };
    toggle('Mute everything', 'The M key does this too', audioPrefs().muted, () => setPrefs({ muted: !audioPrefs().muted }), 'Muted', 'Sound on');
    toggle('Screen shake', 'On hits, traps and scandals', settings().shake, () => setSettings({ shake: !settings().shake }));
    toggle('Larger text', 'For phones; applies from the next screen', settings().largeText, () => setSettings({ largeText: !settings().largeText }));
    toggle('Colour-blind colours', 'Blues and ambers, not greens and reds; from the next screen', settings().colourSafe, () => setSettings({ colourSafe: !settings().colourSafe }));
    toggle('Shop manual tips', 'A note the first time something new turns up', settings().tips, () => setSettings({ tips: !settings().tips }));
    if (this.sys.game.device.fullscreen.available) {
      toggle('Fullscreen', 'Fills the whole screen', this.scale.isFullscreen, () => this.scale.toggleFullscreen());
    }

    const s = (this.registry.get('state') as GameState | undefined) ?? load();

    // Moving the game to another device (phone, browser, desktop).
    const atX = row('Move your save', 'Copy it to another device, or bring one here');
    if (s) b.add(new Button(this, rx - 190, atX, { w: 110, h: 40, size: 15, label: 'Export', onClick: () => showExport(s) }));
    b.add(new Button(this, rx - 60, atX, {
      w: 120, h: 40, size: 15, label: 'Import', onClick: () => showImport((loaded) => {
        save(loaded);
        this.registry.set('state', loaded);
        this.scene.stop(this.from);
        this.scene.start('Title');
      }),
    }));
    if (!s) return;
    const at = row('Replay the tutorial', s.tutorialDone ? 'And show every tip again' : 'Queued for when the next day opens');
    const replay = new Button(this, rx - 70, at, {
      w: 140, h: 40, size: 16, label: s.tutorialDone ? 'Replay' : 'Queued',
      onClick: () => {
        s.tutorialDone = false;
        s.hints = [];
        setSettings({ tips: true });
        save(s);
        this.render();
      },
    });
    replay.setEnabled(s.tutorialDone);
    b.add(replay);

    const at2 = row('Erase saved game', 'Deletes your shop for good');
    b.add(new Button(this, rx - 70, at2, {
      w: 140, h: 40, size: this.eraseArmed ? 14 : 16, label: this.eraseArmed ? 'Tap to confirm' : 'Erase', variant: 'red',
      onClick: () => {
        if (!this.eraseArmed) {
          this.eraseArmed = true;
          this.render();
          return;
        }
        clearSave();
        this.registry.remove('state');
        this.scene.stop(this.from);
        this.scene.start('Title');
      },
    }));
  }

  private close(): void {
    this.scene.resume(this.from);
    this.scene.stop();
  }
}
