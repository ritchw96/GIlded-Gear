import Phaser from 'phaser';
// Latin subsets only: all the game's text is English, and the other alphabets would ship dozens of unused files.
import '@fontsource/cinzel/latin-600.css';
import '@fontsource/cinzel/latin-700.css';
import '@fontsource/cinzel-decorative/latin-700.css';
import '@fontsource/eb-garamond/latin-400.css';
import '@fontsource/eb-garamond/latin-400-italic.css';
import '@fontsource/eb-garamond/latin-600.css';
import { BootScene } from './scenes/BootScene';
import { CreatorScene } from './scenes/CreatorScene';
import { GalleryScene } from './scenes/GalleryScene';
import { InspectScene } from './scenes/InspectScene';
import { ShopScene } from './scenes/ShopScene';
import { SummaryScene } from './scenes/SummaryScene';
import { TitleScene } from './scenes/TitleScene';
import { WorkshopScene } from './scenes/WorkshopScene';
import { UpgradesScene } from './scenes/UpgradesScene';
import { LetterScene } from './scenes/LetterScene';
import { CoachScene } from './scenes/CoachScene';
import { SettingsScene } from './scenes/SettingsScene';
import { CharterScene } from './scenes/CharterScene';
import { NoticeScene } from './scenes/NoticeScene';
import { FeatsScene } from './scenes/FeatsScene';
import { EndingScene } from './scenes/EndingScene';
import { FocusScene } from './scenes/FocusScene';
import { HEIGHT, WIDTH, ZOOM } from './theme';
import { setWorld } from './world';
import { initAudio } from './audio/engine';
import { prefetchModes } from './modes';
import { World } from './world/World';

async function loadFonts(): Promise<void> {
  const faces = ['600 20px Cinzel', '700 20px Cinzel', '700 20px "Cinzel Decorative"', '400 20px "EB Garamond"', 'italic 400 20px "EB Garamond"', '600 20px "EB Garamond"'];
  try {
    await Promise.all(faces.map((f) => document.fonts.load(f)));
  } catch {
    // Fall back to system serif fonts.
  }
}

initAudio();

loadFonts().then(() => {
  // The HD-2D world renders on its own canvas underneath the transparent Phaser UI.
  const world = new World(document.getElementById('world')!);
  setWorld(world);

  const game = new Phaser.Game({
    type: Phaser.WEBGL,
    parent: 'game',
    transparent: true,
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: WIDTH * ZOOM,
      height: HEIGHT * ZOOM,
      // Fullscreen must take the 3D world canvas along with the UI.
      fullscreenTarget: document.documentElement,
    },
    input: { activePointers: 2 },
    scene: [BootScene, TitleScene, CreatorScene, ShopScene, InspectScene, SummaryScene, WorkshopScene, UpgradesScene, LetterScene, GalleryScene, CoachScene, SettingsScene, CharterScene, NoticeScene, FeatsScene, EndingScene, FocusScene],
  });

  const sync = () => world.setRect(game.canvas.getBoundingClientRect());
  game.events.once(Phaser.Core.Events.READY, sync);
  game.events.once(Phaser.Core.Events.READY, () => prefetchModes(game));
  game.scale.on(Phaser.Scale.Events.RESIZE, () => requestAnimationFrame(sync));
  window.addEventListener('resize', () => setTimeout(sync, 60));
  let stepDelta = 16;
  game.events.on(Phaser.Core.Events.STEP, (_time: number, delta: number) => { stepDelta = delta; });
  game.events.on(Phaser.Core.Events.POST_RENDER, () => world.frame(stepDelta));

  // Handy for debugging in the browser console.
  Object.assign(window as object, { game, world });
  if (import.meta.env.DEV) void import('./dev/castPreview');
});

// Installable web app: cache the game for offline play (not in dev, and not inside the desktop/mobile shells).
if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('./sw.js').catch(() => undefined));
}
