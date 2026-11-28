import Phaser from 'phaser';
import { FONT, FONT_HEAD, INK } from '../theme';

type Style = Phaser.Types.GameObjects.Text.TextStyle;

/** Body text (EB Garamond). */
export function txt(scene: Phaser.Scene, x: number, y: number, s: string, size = 20, color = INK, style: Style = {}): Phaser.GameObjects.Text {
  return scene.add.text(x, y, s, { fontFamily: FONT, fontSize: `${size}px`, color, ...style }).setResolution(2);
}

/** Heading text (Cinzel). */
export function head(scene: Phaser.Scene, x: number, y: number, s: string, size = 20, color = INK, style: Style = {}): Phaser.GameObjects.Text {
  return txt(scene, x, y, s, size, color, { fontFamily: FONT_HEAD, fontStyle: '700', ...style });
}

/** Shrinks a text object so it fits within maxWidth. */
export function fitWidth(t: Phaser.GameObjects.Text, maxWidth: number): Phaser.GameObjects.Text {
  t.setScale(1);
  if (t.width > maxWidth) t.setScale(maxWidth / t.width);
  return t;
}

export function floatText(scene: Phaser.Scene, x: number, y: number, s: string, color: string, size = 26): void {
  const t = head(scene, x, y, s, size, color, { stroke: '#1a0e06', strokeThickness: 6 })
    .setOrigin(0.5)
    .setDepth(90);
  scene.tweens.add({ targets: t, y: y - 60, alpha: 0, duration: 1800, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
}
