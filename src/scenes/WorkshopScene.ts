import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { playMusic } from '../audio/music';
import { RES } from '../art/canvas';
import { createItemView } from '../art/itemArt';
import { PANEL_PAD, parchmentPanel } from '../art/uiArt';
import { forgeItem, type Item } from '../game/items';
import { MATERIALS, MATERIAL_ORDER, type MaterialId } from '../game/materials';
import { load, newGame, save, type GameState } from '../game/state';
import { shelfCapacity } from '../game/upgrades';
import { KIT } from '../game/expedition';
import { GEAR, RECIPES, WORKSHOP_MAKER, canAfford, craft, craftBlock, upgradeIn, type Cost } from '../game/workshop';
import { GOLD_TEXT, HEIGHT, INK, INK_FAINT, INK_SOFT, RARITY, rarityTag, WIDTH } from '../theme';
import { Button } from '../ui/Button';
import { floatText, head, txt } from '../ui/text';
import { setupCamera } from './camera';

type Tab = 'craft' | 'gear' | 'kit';

interface Track {
  id: string;
  name: string;
  max: number;
  effect: (l: number) => string;
  cost: (n: number) => Cost;
}

const PX = 70, PY = 84, PW = 1140, PH = 600;
const ROW_Y = PY + 168;
const ROW_H = 68;
/** One stable preview item per recipe, so its painted texture is made once. */
const PREVIEWS = new Map<string, Item>();

/** Craft raid materials into rare stock, or into permanent raid gear. */
export class WorkshopScene extends Phaser.Scene {
  private state!: GameState;
  private tab: Tab = 'craft';
  private body!: Phaser.GameObjects.Container;
  private matTexts = new Map<MaterialId | 'gold', Phaser.GameObjects.Text>();
  private tabButtons = new Map<Tab, Button>();
  private tabMarker!: Phaser.GameObjects.Graphics;

  constructor() {
    super('Workshop');
  }

  create(): void {
    playMusic('shop');
    this.state = (this.registry.get('state') as GameState | undefined) ?? load() ?? newGame();
    this.registry.set('state', this.state);
    this.tab = 'craft';
    this.matTexts.clear();
    this.tabButtons.clear();
    setupCamera(this);
    this.add.rectangle(0, 0, WIDTH, HEIGHT, 0x0a0604, 0.6).setOrigin(0);
    this.add.image(PX - PANEL_PAD, PY - PANEL_PAD, parchmentPanel(this, PW, PH)).setOrigin(0).setScale(1 / RES);

    head(this, WIDTH / 2, 44, 'The Workshop', 32, GOLD_TEXT, {
      stroke: '#1a0e06', strokeThickness: 6, shadow: { offsetX: 0, offsetY: 2, color: '#000', blur: 6, fill: true },
    }).setOrigin(0.5);

    // Tabs
    this.tabMarker = this.add.graphics();
    for (const [id, label, x] of [['craft', 'Craft Stock', PX + 110], ['gear', 'Raid Gear', PX + 285], ['kit', 'Expedition Kit', PX + 460]] as const) {
      const b = new Button(this, x, PY + 48, { w: 165, h: 44, label, size: 17, onClick: () => this.setTab(id) });
      this.add.existing(b);
      this.tabButtons.set(id, b);
    }

    // Material and gold counts
    const items: (MaterialId | 'gold')[] = ['gold', ...MATERIAL_ORDER];
    items.forEach((id, i) => {
      const x = PX + 600 + i * 90, y = PY + 48;
      const g = this.add.graphics({ x, y });
      if (id === 'gold') g.fillStyle(0xe8c25a, 1).fillCircle(0, 0, 9).fillStyle(0xb8922a, 1).fillCircle(0, 0, 6);
      else g.fillStyle(MATERIALS[id].color, 1).fillTriangle(0, -9, 7, 0, 0, 9).fillTriangle(0, -9, -7, 0, 0, 9).lineStyle(1, 0x3a2410, 0.8).strokeTriangle(0, -9, 7, 0, 0, 9);
      this.matTexts.set(id, txt(this, x + 14, y, '', 19, INK, { fontStyle: '600' }).setOrigin(0, 0.5));
      const tipName = id === 'gold' ? 'Gold' : MATERIALS[id].name;
      txt(this, x, y + 22, tipName, 11, INK_FAINT, { fontStyle: 'italic' }).setOrigin(0.5, 0);
    });

    this.body = this.add.container(0, 0);
    this.add.existing(new Button(this, WIDTH / 2, HEIGHT - 30, { w: 260, h: 46, label: 'Back to the Ledger', size: 16, onClick: () => this.leave() }));
    this.setTab('craft');
    this.cameras.main.fadeIn(400, 0, 0, 0);
  }

  private setTab(t: Tab): void {
    this.tab = t;
    const b = this.tabButtons.get(t)!;
    this.tabMarker.clear().fillStyle(0xffc870, 0.4).fillRoundedRect(b.x - 91, b.y - 28, 182, 56, 14);
    this.render();
  }

  private render(): void {
    this.body.removeAll(true);
    this.refreshCounts();
    if (this.tab === 'craft') this.renderCraft();
    else if (this.tab === 'gear') this.renderTracks(GEAR, this.state.gear as Record<string, number>, 'Bonuses apply to every raid.');
    else this.renderTracks(KIT, this.state.kit as Record<string, number>, 'Your kit for delving the Undercroft.');
  }

  private refreshCounts(): void {
    const s = this.state;
    this.matTexts.get('gold')!.setText(String(s.gold));
    for (const id of MATERIAL_ORDER) this.matTexts.get(id)!.setText(String(s.materials[id] ?? 0));
  }

  private header(cols: [string, number][]): void {
    for (const [label, x] of cols) this.body.add(head(this, x, ROW_Y - 40, label, 12, '#8a5a14', { letterSpacing: 2 } as Phaser.Types.GameObjects.Text.TextStyle));
    const g = this.add.graphics();
    g.lineStyle(1, 0x8a6a40, 0.5).lineBetween(PX + 40, ROW_Y - 18, PX + PW - 40, ROW_Y - 18);
    this.body.add(g);
  }

  /** Material cost pills; anything you can't afford shows in red. */
  private costs(x: number, y: number, c: Cost): void {
    const s = this.state;
    let cx = x;
    const pill = (draw: (g: Phaser.GameObjects.Graphics) => void, n: number, have: number) => {
      const g = this.add.graphics({ x: cx, y });
      draw(g);
      this.body.add(g);
      this.body.add(txt(this, cx + 12, y, `${n}`, 18, have >= n ? INK : '#a8301f', { fontStyle: '600' }).setOrigin(0, 0.5));
      cx += 30 + String(n).length * 10;
    };
    if (c.gold) pill((g) => g.fillStyle(0xe8c25a, 1).fillCircle(0, 0, 8).fillStyle(0xb8922a, 1).fillCircle(0, 0, 5), c.gold, s.gold);
    for (const id of MATERIAL_ORDER) {
      const n = c.mats[id];
      if (!n) continue;
      pill((g) => g.fillStyle(MATERIALS[id].color, 1).fillTriangle(0, -8, 6, 0, 0, 8).fillTriangle(0, -8, -6, 0, 0, 8).lineStyle(1, 0x3a2410, 0.8).strokeTriangle(0, -8, 6, 0, 0, 8), n, s.materials[id] ?? 0);
    }
  }

  private renderCraft(): void {
    this.header([['PIECE', PX + 130], ['MATERIALS', PX + 640], ['', 0]]);
    this.body.add(txt(this, PX + PW - 60, ROW_Y - 44, `Shelves: ${this.state.inventory.length}/${shelfCapacity(this.state)}`, 15, INK_SOFT, { fontStyle: 'italic' }).setOrigin(1, 0));
    RECIPES.forEach((r, i) => {
      const y = ROW_Y + 16 + i * ROW_H;
      const preview = PREVIEWS.get(r.id) ?? PREVIEWS.set(r.id, forgeItem(r.typeId, r.rarity, r.name, WORKSHOP_MAKER)).get(r.id)!;
      const icon = createItemView(this, preview, 0.42);
      icon.setPosition(PX + 80, y + 4);
      this.body.add(icon);
      this.body.add(head(this, PX + 130, y - 22, r.name, 18, RARITY[r.rarity].ink));
      this.body.add(txt(this, PX + 130, y + 2, `${rarityTag(r.rarity)} · ${r.blurb}`, 15, INK_SOFT, { fontStyle: 'italic', wordWrap: { width: 480 } }));
      this.costs(PX + 650, y, r.cost);
      const block = craftBlock(this.state, r);
      const b = new Button(this, PX + PW - 120, y, {
        w: 150, h: 44, label: block === 'shelves' ? 'Shelves Full' : 'Craft', size: 17, variant: block ? undefined : 'green',
        onClick: () => this.doCraft(i),
      });
      b.setEnabled(!block);
      this.body.add(b);
      if (i < RECIPES.length - 1) {
        const g = this.add.graphics();
        g.lineStyle(1, 0x8a6a40, 0.2).lineBetween(PX + 40, y + 34, PX + PW - 40, y + 34);
        this.body.add(g);
      }
    });
  }

  private renderTracks(defs: Track[], levels: Record<string, number>, note: string): void {
    this.header([['GEAR', PX + 60], ['LEVEL', PX + 470], ['NEXT UPGRADE COSTS', PX + 640]]);
    this.body.add(txt(this, PX + PW - 60, ROW_Y - 44, note, 15, INK_SOFT, { fontStyle: 'italic' }).setOrigin(1, 0));
    const step = defs.length > 5 ? 66 : ROW_H + 8;
    defs.forEach((g, i) => {
      const y = ROW_Y + 22 + i * step;
      const lv = levels[g.id] ?? 0;
      const maxed = lv >= g.max;
      this.body.add(head(this, PX + 60, y - 22, g.name, 19, INK));
      this.body.add(txt(this, PX + 60, y + 4, lv ? `Now: ${g.effect(lv)}` : 'Not yet owned', 16, lv ? '#2f5e24' : INK_FAINT, { fontStyle: lv ? '600' : 'italic' }));
      if (!maxed) this.body.add(txt(this, PX + 290, y + 4, `Next: ${g.effect(lv + 1)}`, 16, INK_SOFT));
      const pips = this.add.graphics();
      for (let k = 0; k < g.max; k++) {
        pips.fillStyle(k < lv ? 0xd8a845 : 0xc8b490, 1).fillCircle(PX + 480 + k * 22, y, 7);
        pips.lineStyle(1.5, 0x6a4a18, 1).strokeCircle(PX + 480 + k * 22, y, 7);
      }
      this.body.add(pips);
      if (maxed) this.body.add(txt(this, PX + 650, y, 'Fully upgraded', 17, '#2f5e24', { fontStyle: 'italic' }).setOrigin(0, 0.5));
      else this.costs(PX + 650, y, g.cost(lv + 1));
      const ok = !maxed && canAfford(this.state, g.cost(lv + 1));
      const b = new Button(this, PX + PW - 120, y, {
        w: 150, h: 44, label: maxed ? 'Maxed' : lv ? 'Upgrade' : 'Buy', size: 17, variant: ok ? 'green' : undefined,
        onClick: () => this.doUpgrade(g, levels),
      });
      b.setEnabled(ok);
      this.body.add(b);
    });
  }

  private doCraft(i: number): void {
    const item = craft(this.state, RECIPES[i]);
    if (!item) return;
    save(this.state);
    floatText(this, WIDTH / 2, 300, `${item.name} added to your shelves!`, '#b8f08a', 26);
    sfx('craft');
    this.cameras.main.flash(250, 255, 220, 150);
    this.render();
  }

  private doUpgrade(g: Track, levels: Record<string, number>): void {
    if (!upgradeIn(this.state, levels, g)) return;
    save(this.state);
    floatText(this, WIDTH / 2, 300, `${g.name}: ${g.effect(levels[g.id] ?? 0)}`, '#b8f08a', 24);
    sfx('upgrade');
    this.cameras.main.flash(250, 255, 220, 150);
    this.render();
  }

  private leave(): void {
    this.cameras.main.fadeOut(300, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('Summary'));
  }
}
