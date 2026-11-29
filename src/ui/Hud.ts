import Phaser from 'phaser';
import { RES } from '../art/canvas';
import { coinTexture, gaugeTexture, hudTexture } from '../art/uiArt';
import type { GameState } from '../game/state';
import { nextInstalment } from '../game/story';
import { levelProgress, shopLevel } from '../game/progression';
import { eventLabel } from '../game/events';
import { shelfCapacity } from '../game/upgrades';
import { FONT_TITLE, GOLD_TEXT } from '../theme';
import { floatText, readable, txt } from './text';

const GAUGE_X = 1186;
const GAUGE_Y = 28;

export class Hud {
  private dayText: Phaser.GameObjects.Text;
  private customerText: Phaser.GameObjects.Text;
  private goldText: Phaser.GameObjects.Text;
  private repText: Phaser.GameObjects.Text;
  private debtText: Phaser.GameObjects.Text;
  private needle: Phaser.GameObjects.Graphics;
  private shownGold: number | null = null;
  private shownRep: number | null = null;

  constructor(private scene: Phaser.Scene) {
    const d = 30;
    scene.add.image(0, 0, hudTexture(scene)).setOrigin(0).setScale(1 / RES).setDepth(d);
    this.dayText = txt(scene, 28, 28, '', 25, GOLD_TEXT, { fontStyle: '600' }).setOrigin(0, 0.5).setDepth(d + 1);
    this.customerText = txt(scene, 122, 29, '', readable(18), '#d8c49a', { fontStyle: 'italic' }).setOrigin(0, 0.5).setDepth(d + 1);

    const title = txt(scene, 640, 33, 'The Gilded Gear', 24, GOLD_TEXT, {
      fontFamily: FONT_TITLE, fontStyle: '700',
      shadow: { offsetX: 0, offsetY: 2, color: '#000', blur: 4, fill: true },
    }).setOrigin(0.5).setDepth(d + 1);
    const grad = title.context.createLinearGradient(0, 0, 0, title.height);
    grad.addColorStop(0.2, '#fff2c0');
    grad.addColorStop(0.55, '#e0b050');
    grad.addColorStop(1, '#9a6a1e');
    title.setFill(grad);

    scene.add.image(906, 28, coinTexture(scene)).setScale(1 / RES).setDepth(d + 1);
    this.goldText = txt(scene, 926, 28, '', 25, GOLD_TEXT, { fontStyle: '600' }).setOrigin(0, 0.5).setDepth(d + 1);
    txt(scene, 1150, 29, 'Reputation', 17, '#d8c49a', { fontStyle: 'italic' }).setOrigin(1, 0.5).setDepth(d + 1);
    scene.add.image(GAUGE_X, GAUGE_Y, gaugeTexture(scene)).setScale(1 / RES).setDepth(d + 1);
    this.needle = scene.add.graphics({ x: GAUGE_X, y: GAUGE_Y }).setDepth(d + 2);
    this.needle.lineStyle(1.8, 0x8a1a10, 1);
    this.needle.lineBetween(0, 0, 0, -12);
    this.needle.fillStyle(0x3a2a1a, 1);
    this.needle.fillCircle(0, 0, 2.2);
    this.repText = txt(scene, 1218, 28, '', 22, GOLD_TEXT, { fontStyle: '600' }).setOrigin(0, 0.5).setDepth(d + 1);
    this.debtText = txt(scene, 22, 80, '', readable(16), '#f0d58a', {
      fontStyle: 'italic', stroke: '#1a0e06', strokeThickness: 4,
    }).setOrigin(0, 0.5).setDepth(d + 1);
  }

  set(s: GameState, goldDelta = 0): void {
    this.dayText.setText(`Day ${s.day}`);
    const n = nextInstalment(s);
    const left = n ? n.day - s.day : 0;
    const lp = levelProgress(s);
    const lvl = `Shop level ${shopLevel(s)}${lp.need ? ` (${lp.into}/${lp.need})` : ''}`;
    const ev = eventLabel(s);
    const debt = n ? `  ·  Debt: ${n.amount}g due ${left <= 0 ? 'tonight' : left === 1 ? 'tomorrow night' : `on day ${n.day}`}` : '';
    this.debtText.setText(`${lvl}${debt}${ev ? `  ·  ${ev}` : ''}`);
    this.debtText.setColor(n && left <= 1 ? '#ffb08a' : '#f0d58a');
    this.customerText.setText(`Customer ${s.customerIndex} of ${s.customersPerDay}  ·  Stock ${s.inventory.length}/${shelfCapacity(s)}`);

    if (this.shownGold === null) {
      this.shownGold = s.gold;
      this.goldText.setText(String(s.gold));
    } else if (this.shownGold !== s.gold) {
      const from = this.shownGold;
      this.shownGold = s.gold;
      this.scene.tweens.addCounter({
        from, to: s.gold, duration: 700,
        onUpdate: (tw) => this.goldText.setText(String(Math.round(tw.getValue() ?? s.gold))),
      });
    }
    if (goldDelta !== 0) {
      floatText(this.scene, 960, 84, `${goldDelta > 0 ? '+' : ''}${goldDelta}g`, goldDelta > 0 ? '#b8f08a' : '#ffa08a', 24);
    }

    const angle = -135 + (s.reputation / 100) * 270;
    if (this.shownRep === null) this.needle.angle = angle;
    else if (this.shownRep !== s.reputation) {
      this.scene.tweens.add({ targets: this.needle, angle, duration: 800, ease: 'Back.easeOut' });
    }
    this.shownRep = s.reputation;
    this.repText.setText(String(s.reputation));
  }
}
