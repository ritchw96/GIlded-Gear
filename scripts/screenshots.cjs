// Store screenshots: drives the running dev server (npm run dev) in an Electron window (1280x720 at 2x, so the
// images are 2560x1440, exactly 16:9) and saves JPEGs of the key scenes to docs/store/screenshots/.
// Run: npm run dev   (in one terminal), then: npm run screenshots
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

// Render at 2x so the captures are sharp without needing a window bigger than the screen.
app.commandLine.appendSwitch('force-device-scale-factor', '2');

const URL = process.env.GG_URL ?? 'http://localhost:5173/';
const OUT = path.join(__dirname, '..', 'docs', 'store', 'screenshots');

// Each scene: JavaScript run in the page (with the dev modules available), then a wait before the capture.
const SETUP = `
  window.__st = await import('/src/game/state.ts');
  window.__items = await import('/src/game/items.ts');
  window.__modes = await import('/src/modes/index.ts');
  window.__watch = await import('/src/game/watch.ts');
  window.__cust = await import('/src/game/customers.ts');
  window.__go = (key, data) => { const g = window.game; g.scene.getScenes(true).forEach((x) => g.scene.stop(x.scene.key)); g.scene.start(key, data); };
  window.__fresh = (tweak) => {
    const s = window.__st.newGame();
    s.story.introSeen = true; s.tutorialDone = true; s.day = 9; s.gold = 1840; s.reputation = 62; s.progress.xp = 700; s.progress.seenLevel = 5;
    s.upgrades = { cases: 1, lamps: 2, sign: 1 };
    for (let i = 0; i < 12; i++) { const it = window.__items.generateItem(70); it.paid = 40; it.rarity = i % 4; s.inventory.push(it); }
    tweak?.(s);
    window.__st.save(s);
    window.game.registry.set('state', s);
    return s;
  };
`;

const SHOTS = [
  { name: '1-title', wait: 3500, js: `window.__go('Title');` },
  { name: '2-shop', wait: 9000, js: `window.__fresh(); window.__go('Shop');` },
  {
    name: '3-inspect', wait: 9000, js: `window.__fresh(); window.__go('Shop');
      const sh = window.game.scene.getScene('Shop');
      const wait = setInterval(() => {
        if (!sh.customer || sh.busy) return;
        clearInterval(wait);
        const c = window.__cust.generateSeller(60, { personality: 'honest', fake: false });
        c.item.rarity = 2; c.item.typeId = 'watch'; c.item.name = 'Royal Chronometer';
        sh.customer = c; sh.greet(c); sh.openInspect();
        setTimeout(() => { const ins = window.game.scene.getScene('Inspect'); ins.setTool('loupe'); window.world.inspector.focus('hallmark'); setTimeout(() => ins.showHallmark(), 1200); }, 1000);
      }, 200);`,
  },
  { name: '4-undercroft', wait: 7000, js: `window.__fresh(); await window.__modes.ensureMode(window.game, 'Expedition'); window.__go('Expedition', { tier: 0 });
      setTimeout(() => { const ex = window.game.scene.getScene('Expedition'); ex.closeModal?.(); ex.enterRoom?.(null); }, 1500);` },
  { name: '5-raid', wait: 60000, js: `window.__fresh(); await window.__modes.ensureMode(window.game, 'Raid'); window.__go('Raid', { tier: 0 });
      // Circle the arena (collecting XP) and take the first upgrade at each level, so the shot shows a busy fight.
      const raid = window.world.raid; raid.setInput = () => {}; let t = 0;
      const mover = setInterval(() => { t += 0.05; raid.input.set(Math.cos(t * 0.6), Math.sin(t * 0.6));
        const R = window.game.scene.getScene('Raid'); if (R.modal && R.choices?.length) R.pick(0); if (R.over) clearInterval(mover); }, 50);
      setTimeout(() => clearInterval(mover), 59000);` },
  { name: '6-notice-board', wait: 2500, js: `window.__fresh((s) => { s.watch.standing = 58; s.progress.xp = 1000; s.progress.seenLevel = 6; window.__watch.postWanted(s); s.wanted.thieves[1].caught = true; s.requests.push(window.__watch.makeRequest(s)); }); window.__go('Notices');` },
  { name: '7-closing-time', wait: 2500, js: `window.__fresh((s) => { s.log.bought = 3; s.log.sold = 4; s.log.earned = 612; s.log.spent = 240; s.log.startGold = 1468; }); window.__go('Summary');` },
];

app.whenReady().then(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const win = new BrowserWindow({
    width: 1280, height: 720, useContentSize: true, show: true, backgroundColor: '#0d0906',
    webPreferences: { contextIsolation: true, sandbox: true, backgroundThrottling: false },
  });
  await win.loadURL(URL);
  await new Promise((r) => setTimeout(r, 5000));
  await win.webContents.executeJavaScript(`(async () => { ${SETUP} })()`);
  for (const shot of SHOTS) {
    await win.webContents.executeJavaScript(`(async () => { ${shot.js} })()`);
    await new Promise((r) => setTimeout(r, shot.wait));
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(OUT, `${shot.name}.jpg`), img.toJPEG(90));
    console.log('saved', shot.name);
  }
  app.quit();
});
