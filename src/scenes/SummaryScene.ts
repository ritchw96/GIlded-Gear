import Phaser from 'phaser';
import { RES } from '../art/canvas';
import { PANEL_PAD, parchmentPanel } from '../art/uiArt';
import { estimateValue } from '../game/items';
import { countMaterials } from '../game/materials';
import { save, startNextDay, type GameState } from '../game/state';
import { HEIGHT, INK, INK_SOFT, WIDTH } from '../theme';
import { Button } from '../ui/Button';
import { head, txt } from '../ui/text';
import { setupCamera } from './camera';

export class SummaryScene extends Phaser.Scene {
  constructor() {
    super('Summary');
  }

  create(): void {
    const s = this.registry.get('state') as GameState;
    const L = s.log;
    setupCamera(this);
    this.add.rectangle(0, 0, WIDTH, HEIGHT, 0x000000, 0.6).setOrigin(0);

    const w = 600, h = 640, x = (WIDTH - w) / 2, y = (HEIGHT - h) / 2;
    this.add.image(x - PANEL_PAD, y - PANEL_PAD, parchmentPanel(this, w, h)).setOrigin(0).setScale(1 / RES);

    head(this, WIDTH / 2, y + 56, 'Closing Time', 34, '#5a3610').setOrigin(0.5);
    txt(this, WIDTH / 2, y + 92, `The ledger for day ${s.day}`, 19, INK_SOFT, { fontStyle: 'italic' }).setOrigin(0.5);

    const goldDelta = s.gold - L.startGold;
    const repDelta = s.reputation - L.startRep;
    const stockValue = s.inventory.reduce((sum, i) => sum + estimateValue(i), 0);
    const sign = (n: number) => (n > 0 ? `+${n}` : `${n}`);
    const rows: [string, string, string?][] = [
      ['Items bought', `${L.bought}  (spent ${L.spent}g)`],
      ['Items sold', `${L.sold}  (earned ${L.earned}g)`],
      ['Gold', `${L.startGold}g → ${s.gold}g  (${sign(goldDelta)})`, goldDelta >= 0 ? '#2f5e24' : '#9a2a18'],
      ['Reputation', `${L.startRep} → ${s.reputation}  (${sign(repDelta)})`, repDelta >= 0 ? '#2f5e24' : '#9a2a18'],
      ['Stock on shelves', `${s.inventory.length} items, est. ${stockValue}g`],
      ['Forgeries turned away', `${L.fakesSpotted}`],
      ['Raid materials in store', `${countMaterials(s.materials)}`],
    ];
    rows.forEach(([label, value, color], i) => {
      const ry = y + 130 + i * 42;
      txt(this, x + 56, ry, label, 21, INK_SOFT);
      txt(this, x + w - 56, ry, value, 21, color ?? INK, { fontStyle: '600' }).setOrigin(1, 0);
      const g = this.add.graphics();
      g.lineStyle(1, 0x8a6a40, 0.25);
      g.lineBetween(x + 56, ry + 34, x + w - 56, ry + 34);
    });

    const note = L.fakesBought > 0
      ? `Appraiser's note: ${L.fakesBought} of today's purchases ${L.fakesBought === 1 ? 'was a forgery' : 'were forgeries'}.`
      : L.bought > 0 ? "Appraiser's note: every purchase today was genuine. Well done!" : '';
    txt(this, WIDTH / 2, y + 428, note, 19, L.fakesBought > 0 ? '#9a2a18' : '#2f5e24', {
      fontStyle: 'italic', align: 'center', wordWrap: { width: w - 120 },
    }).setOrigin(0.5, 0);

    const go = (scene: 'Shop' | 'Raid' | 'Workshop') => {
      this.cameras.main.fadeOut(400, 0, 0, 0);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start(scene));
    };
    // Visit the Workshop, raid overnight (you return the next morning), or rest and open tomorrow.
    this.add.existing(new Button(this, WIDTH / 2, y + h - 132, {
      w: 300, h: 50, label: 'Visit the Workshop', size: 18,
      onClick: () => {
        save(s);
        go('Workshop');
      },
    }));
    this.add.existing(new Button(this, WIDTH / 2 - 150, y + h - 62, {
      w: 270, h: 58, label: 'Raid Tonight', size: 20, variant: 'red',
      onClick: () => {
        save(s);
        go('Raid');
      },
    }));
    this.add.existing(new Button(this, WIDTH / 2 + 150, y + h - 62, {
      w: 270, h: 58, label: `Rest & Open Day ${s.day + 1}`, size: 18,
      onClick: () => {
        startNextDay(s);
        save(s);
        go('Shop');
      },
    }));
    this.cameras.main.fadeIn(500, 0, 0, 0);
  }
}
