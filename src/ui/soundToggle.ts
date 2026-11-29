import Phaser from 'phaser';
import { audioPrefs, toggleAll, typingIn } from '../audio/engine';
import { txt } from './text';

/** A small "Sound on / off" text toggle (the M key does the same on PC). */
export function soundToggle(scene: Phaser.Scene, x: number, y: number, color = '#d8c49a'): Phaser.GameObjects.Text {
  const label = () => (audioPrefs().muted ? '♪ Sound off' : '♪ Sound on');
  const t = txt(scene, x, y, label(), 16, color, { fontStyle: 'italic' }).setOrigin(1, 0.5).setDepth(50);
  t.setInteractive({ useHandCursor: true }).on('pointerup', () => {
    toggleAll();
    t.setText(label());
  });
  const onKey = (e: KeyboardEvent) => {
    if (typingIn(e)) return;
    if (e.key === 'm' || e.key === 'M') scene.time.delayedCall(0, () => t.active && t.setText(label()));
  };
  window.addEventListener('keydown', onKey);
  // Re-read the label when coming back from the settings screen.
  scene.events.on(Phaser.Scenes.Events.RESUME, () => t.active && t.setText(label()));
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.removeEventListener('keydown', onKey));
  return t;
}

/** A small "Settings" link that opens the settings screen over the current scene. */
export function settingsLink(scene: Phaser.Scene, x: number, y: number, color = '#d8c49a'): Phaser.GameObjects.Text {
  const t = txt(scene, x, y, '⚙ Settings', 16, color, { fontStyle: 'italic' }).setOrigin(0, 0.5).setDepth(50);
  t.setInteractive({ useHandCursor: true }).on('pointerup', () => {
    scene.scene.pause();
    scene.scene.launch('Settings', { from: scene.scene.key });
  });
  return t;
}
