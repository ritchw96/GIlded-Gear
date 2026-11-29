import Phaser from 'phaser';
import { audioPrefs, toggleAll } from '../audio/engine';
import { txt } from './text';

/** A small "Sound on / off" text toggle (the M key does the same on PC). */
export function soundToggle(scene: Phaser.Scene, x: number, y: number, color = '#d8c49a'): Phaser.GameObjects.Text {
  const label = () => (audioPrefs().music || audioPrefs().sfx ? '♪ Sound on' : '♪ Sound off');
  const t = txt(scene, x, y, label(), 16, color, { fontStyle: 'italic' }).setOrigin(1, 0.5).setDepth(50);
  t.setInteractive({ useHandCursor: true }).on('pointerup', () => {
    toggleAll();
    t.setText(label());
  });
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'm' || e.key === 'M') scene.time.delayedCall(0, () => t.active && t.setText(label()));
  };
  window.addEventListener('keydown', onKey);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.removeEventListener('keydown', onKey));
  return t;
}
