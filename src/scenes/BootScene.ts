import Phaser from 'phaser';
import { load, newGame } from '../game/state';
import { startMode } from '../modes';

/** Opens the title screen, or (in development) a preview: #gallery, #people or #raid. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    // Keyboard and controller navigation, above every other scene.
    this.scene.launch('Focus');
    const hash = import.meta.env.DEV ? location.hash : '';
    if (hash === '#summary') {
      this.registry.set('state', load() ?? newGame());
      this.scene.start('Summary');
    } else if (hash === '#auction') {
      this.registry.set('state', load() ?? newGame());
      void startMode(this, 'Auction');
    } else if (hash === '#delve') {
      this.registry.set('state', load() ?? newGame());
      void startMode(this, 'Expedition');
    } else if (hash === '#raid') {
      this.registry.set('state', load() ?? newGame());
      void startMode(this, 'Raid');
    } else if (hash === '#gallery' || hash === '#people') {
      this.scene.start('Gallery');
    } else {
      this.scene.start('Title');
    }
  }
}
