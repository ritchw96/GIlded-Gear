import Phaser from 'phaser';
import { HEIGHT, WIDTH, ZOOM } from '../theme';

/** Zooms the UI camera so the 1280x720 layout fills the high-res canvas. */
export function setupCamera(scene: Phaser.Scene): Phaser.Cameras.Scene2D.Camera {
  const cam = scene.cameras.main;
  cam.setZoom(ZOOM);
  cam.centerOn(WIDTH / 2, HEIGHT / 2);
  return cam;
}
