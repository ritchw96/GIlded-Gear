import Phaser from 'phaser';
import { settings } from '../game/settings';
import { HEIGHT, WIDTH, ZOOM } from '../theme';

/** Zooms the UI camera so the 1280x720 layout fills the high-res canvas, and honours the screen-shake setting. */
export function setupCamera(scene: Phaser.Scene): Phaser.Cameras.Scene2D.Camera {
  const cam = scene.cameras.main;
  cam.setZoom(ZOOM);
  cam.centerOn(WIDTH / 2, HEIGHT / 2);
  const shake = cam.shake.bind(cam);
  cam.shake = ((...args: Parameters<typeof cam.shake>) => (settings().shake ? shake(...args) : cam)) as typeof cam.shake;
  return cam;
}
