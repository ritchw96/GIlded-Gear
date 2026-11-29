import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { playMusic } from '../audio/music';
import { RES } from '../art/canvas';
import { PANEL_PAD, parchmentPanel } from '../art/uiArt';
import { load, newGame, save, type GameState } from '../game/state';
import { SHOP_UPGRADES, buyUpgrade, upgradeLevel, upkeep } from '../game/upgrades';
import { UPGRADE_LEVEL, upgradeUnlocked } from '../game/progression';
import { GOLD_TEXT, HEIGHT, INK, INK_FAINT, INK_SOFT, WIDTH } from '../theme';
import { Button } from '../ui/Button';
import { floatText, head, txt } from '../ui/text';
import { setupCamera } from './camera';

const PX = 90, PY = 84, PW = 1100, PH = 580;
const ROW_Y = PY + 118;
const ROW_H = 56;

/** Shop & business upgrades: shelves, lighting, signage, staff. */
export class UpgradesScene extends Phaser.Scene {
  private state!: GameState;
  private body!: Phaser.GameObjects.Container;
  private goldText!: Phaser.GameObjects.Text;

  constructor() {
    super('Upgrades');
  }

  create(): void {
    playMusic('shop');
    this.state = (this.registry.get('state') as GameState | undefined) ?? load() ?? newGame();
    this.registry.set('state', this.state);
    setupCamera(this);
    this.add.rectangle(0, 0, WIDTH, HEIGHT, 0x0a0604, 0.6).setOrigin(0);
    this.add.image(PX - PANEL_PAD, PY - PANEL_PAD, parchmentPanel(this, PW, PH)).setOrigin(0).setScale(1 / RES);
    head(this, WIDTH / 2, 44, 'Shop Improvements', 32, GOLD_TEXT, {
      stroke: '#1a0e06', strokeThickness: 6, shadow: { offsetX: 0, offsetY: 2, color: '#000', blur: 6, fill: true },
    }).setOrigin(0.5);

    const g = this.add.graphics({ x: PX + 60, y: PY + 46 });
    g.fillStyle(0xe8c25a, 1).fillCircle(0, 0, 11).fillStyle(0xb8922a, 1).fillCircle(0, 0, 7);
    this.goldText = txt(this, PX + 80, PY + 46, '', 24, INK, { fontStyle: '600' }).setOrigin(0, 0.5);
    this.body = this.add.container(0, 0);
    this.add.existing(new Button(this, WIDTH / 2, HEIGHT - 30, { w: 260, h: 46, label: 'Back to the Ledger', size: 16, onClick: () => this.leave() }));
    this.render();
    this.cameras.main.fadeIn(400, 0, 0, 0);
  }

  private render(): void {
    const s = this.state;
    this.body.removeAll(true);
    this.goldText.setText(`${s.gold}`);
    const b = this.body;
    b.add(txt(this, PX + PW - 60, PY + 34, `Nightly upkeep: ${upkeep(s)}g  (rises with each improvement)`, 16, INK_SOFT, { fontStyle: 'italic' }).setOrigin(1, 0));
    for (const [label, x] of [['IMPROVEMENT', PX + 60], ['LEVEL', PX + 560], ['COST', PX + 760]] as const) {
      b.add(head(this, x, ROW_Y - 40, label, 12, '#8a5a14', { letterSpacing: 2 } as Phaser.Types.GameObjects.Text.TextStyle));
    }
    const line = this.add.graphics();
    line.lineStyle(1, 0x8a6a40, 0.5).lineBetween(PX + 40, ROW_Y - 18, PX + PW - 40, ROW_Y - 18);
    b.add(line);

    SHOP_UPGRADES.forEach((u, i) => {
      const y = ROW_Y + 12 + i * ROW_H;
      const lv = upgradeLevel(s, u.id);
      const maxed = lv >= u.max;
      b.add(head(this, PX + 60, y - 22, u.name, 18, INK));
      const now = lv ? `Now: ${u.effect(lv)}` : u.blurb;
      b.add(txt(this, PX + 60, y + 2, now, 15, lv ? '#2f5e24' : INK_SOFT, { fontStyle: lv ? '600' : 'italic' }));
      if (!maxed) b.add(txt(this, PX + 300, y + 2, `Next: ${u.effect(lv + 1)}`, 15, INK_SOFT));
      const pips = this.add.graphics();
      for (let k = 0; k < u.max; k++) {
        pips.fillStyle(k < lv ? 0xd8a845 : 0xc8b490, 1).fillCircle(PX + 570 + k * 22, y, 7);
        pips.lineStyle(1.5, 0x6a4a18, 1).strokeCircle(PX + 570 + k * 22, y, 7);
      }
      b.add(pips);
      if (maxed) b.add(txt(this, PX + 760, y, 'Fully improved', 17, '#2f5e24', { fontStyle: 'italic' }).setOrigin(0, 0.5));
      else {
        const cost = u.cost(lv + 1);
        b.add(txt(this, PX + 760, y, `${cost}g`, 20, cost <= s.gold ? INK : '#a8301f', { fontStyle: '600' }).setOrigin(0, 0.5));
      }
      const open = upgradeUnlocked(s, u.id);
      const ok = open && !maxed && s.gold >= u.cost(lv + 1);
      const btn = new Button(this, PX + PW - 120, y, {
        w: 150, h: 40, label: !open ? `Shop Lv ${UPGRADE_LEVEL[u.id]}` : maxed ? 'Done' : lv ? 'Improve' : 'Buy', size: open ? 17 : 15, variant: ok ? 'green' : undefined,
        onClick: () => this.buy(i),
      });
      btn.setEnabled(ok);
      b.add(btn);
      if (i < SHOP_UPGRADES.length - 1) {
        const l = this.add.graphics();
        l.lineStyle(1, 0x8a6a40, 0.2).lineBetween(PX + 40, y + 28, PX + PW - 40, y + 28);
        b.add(l);
      }
    });
  }

  private buy(i: number): void {
    const u = SHOP_UPGRADES[i];
    if (!buyUpgrade(this.state, u)) return;
    save(this.state);
    floatText(this, WIDTH / 2, 300, `${u.name}: ${u.effect(upgradeLevel(this.state, u.id))}`, '#b8f08a', 24);
    this.cameras.main.flash(250, 255, 220, 150);
    sfx('upgrade');
    this.render();
  }

  private leave(): void {
    this.cameras.main.fadeOut(300, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('Summary'));
  }
}
