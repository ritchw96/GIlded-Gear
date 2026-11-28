import Phaser from 'phaser';

/** Opens the title screen (or a dev preview when the URL has #gallery or #people). */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    const dev = import.meta.env.DEV && (location.hash === '#gallery' || location.hash === '#people');
    this.scene.start(dev ? 'Gallery' : 'Title');
  }
}
