import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { recordSale } from '../game/charter';
import { gainXp, XP } from '../game/progression';
import { playMusic } from '../audio/music';
import { RES } from '../art/canvas';
import { createItemView } from '../art/itemArt';
import { PANEL_PAD, parchmentPanel } from '../art/uiArt';
import { CHECKS, conditionLabel, estimateValue, isSuspect, type Item } from '../game/items';
import {
  COMMISSION, FAIR_NAME, MAX_LOTS, RESERVES, bidStep, makeBidders, openingBid, valueLot, type Bidder,
} from '../game/market';
import { chance, pick } from '../game/rng';
import { changeRep, load, newGame, save, startNextDay, type GameState } from '../game/state';
import { GOLD_TEXT, HEIGHT, INK, INK_FAINT, INK_SOFT, RARITY, rarityTag, WIDTH } from '../theme';
import { Button } from '../ui/Button';
import { fitWidth, floatText, head, txt } from '../ui/text';
import { world } from '../world';
import { setupCamera } from './camera';

const SHADOW = { offsetX: 0, offsetY: 2, color: '#000', blur: 4, fill: true };
const TICK = 900;

interface LotResult {
  item: Item;
  outcome: 'sold' | 'unsold' | 'exposed';
  price: number;
  buyer?: string;
}

/** Market Events: the Grand Aether Fair auction. Choose lots, set reserves, and work the room. */
export class AuctionScene extends Phaser.Scene {
  private state!: GameState;
  private bidders: Bidder[] = [];
  private lots: Item[] = [];
  private lotIndex = 0;
  private results: LotResult[] = [];
  private modal?: Phaser.GameObjects.Container;
  private panel?: Phaser.GameObjects.Container;
  private priceText!: Phaser.GameObjects.Text;
  private leaderText!: Phaser.GameObjects.Text;
  private callText!: Phaser.GameObjects.Text;
  private price = 0;
  private reserve = 0;
  private leader = -1;
  private going = 0;
  private pitched = false;
  private timer?: Phaser.Time.TimerEvent;
  private selected = new Set<string>();

  constructor() {
    super('Auction');
  }

  create(): void {
    playMusic('fair');
    this.state = (this.registry.get('state') as GameState | undefined) ?? load() ?? newGame();
    this.registry.set('state', this.state);
    this.bidders = makeBidders(6);
    this.lots = [];
    this.results = [];
    this.lotIndex = 0;
    this.selected.clear();
    this.modal = this.panel = this.timer = undefined;
    setupCamera(this);
    world().auction.start(this.state.player.look, this.bidders.map((b) => b.look));
    world().auction.showLot(null);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => world().auction.stop());

    head(this, WIDTH / 2, 30, FAIR_NAME, 26, GOLD_TEXT, { shadow: SHADOW, stroke: '#1a0e06', strokeThickness: 5 }).setOrigin(0.5);
    this.priceText = head(this, WIDTH / 2, 74, '', 34, '#fff0d0', { shadow: SHADOW, stroke: '#1a0e06', strokeThickness: 6 }).setOrigin(0.5);
    this.leaderText = txt(this, WIDTH / 2, 106, '', 17, '#e8d0a8', { fontStyle: 'italic', shadow: SHADOW }).setOrigin(0.5);
    this.callText = head(this, 0, 0, '', 20, '#ffd890', { stroke: '#1a0e06', strokeThickness: 5 }).setOrigin(0.5).setDepth(10);
    this.pickLots();
    this.cameras.main.fadeIn(600, 0, 0, 0);
  }

  // ------------------------------------------------------------------ choosing lots

  private pickLots(): void {
    const inv = [...this.state.inventory].sort((a, b) => estimateValue(b) - estimateValue(a));
    this.openModal((c) => {
      const w = 1000, h = 600, x = (WIDTH - w) / 2, y = (HEIGHT - h) / 2 + 10;
      c.add(this.add.image(x - PANEL_PAD, y - PANEL_PAD, parchmentPanel(this, w, h)).setOrigin(0).setScale(1 / RES));
      c.add(head(this, WIDTH / 2, y + 40, 'Choose Your Lots', 28, '#5a3610').setOrigin(0.5));
      c.add(txt(this, WIDTH / 2, y + 72, `Bring up to ${MAX_LOTS} pieces. Collectors pay far above shop prices for rare, fine items. The house takes ${COMMISSION * 100}%.`, 15, INK_SOFT, {
        fontStyle: 'italic', align: 'center', wordWrap: { width: w - 80 },
      }).setOrigin(0.5, 0));
      const cols = 4, cw = 228, ch = 102;
      const grid = this.add.container(0, 0);
      c.add(grid);
      const draw = () => {
        grid.removeAll(true);
        inv.slice(0, 16).forEach((it, i) => {
          const cx = x + 30 + (i % cols) * (cw + 8), cy = y + 112 + Math.floor(i / cols) * (ch + 6);
          const on = this.selected.has(it.id);
          const g = this.add.graphics();
          g.fillStyle(on ? 0xffe0a0 : 0xffffff, on ? 0.6 : 0.25).fillRoundedRect(cx, cy, cw, ch, 8);
          g.lineStyle(on ? 3 : 1, on ? 0x8a5a14 : 0x8a6a40, on ? 1 : 0.4).strokeRoundedRect(cx, cy, cw, ch, 8);
          grid.add(g);
          const v = createItemView(this, it, 0.36);
          v.setPosition(cx + 40, cy + ch / 2);
          grid.add(v);
          grid.add(fitWidth(txt(this, cx + 80, cy + 10, it.name, 15, RARITY[it.rarity].ink, { fontStyle: '600' }), cw - 88));
          grid.add(txt(this, cx + 80, cy + 32, `${rarityTag(it.rarity)} · ${conditionLabel(it.condition)}`, 13, INK_SOFT, { fontStyle: 'italic' }));
          grid.add(txt(this, cx + 80, cy + 52, `Est. ~${estimateValue(it)}g`, 14, INK));
          const notes = CHECKS.map((k) => (it.known[k.id] === undefined ? '–' : it.known[k.id] ? '✔' : '✘')).join(' ');
          grid.add(txt(this, cx + 80, cy + 72, `Checks ${notes}`, 13, isSuspect(it) ? '#9a2a18' : INK_FAINT));
          const z = this.add.zone(cx + cw / 2, cy + ch / 2, cw, ch).setInteractive({ useHandCursor: true });
          z.on('pointerup', () => {
            if (on) this.selected.delete(it.id);
            else if (this.selected.size < MAX_LOTS) this.selected.add(it.id);
            draw();
            go.setEnabled(this.selected.size > 0);
          });
          grid.add(z);
        });
      };
      const go = new Button(this, WIDTH / 2 + 140, y + h - 40, { w: 260, h: 50, label: 'Start the Auction', size: 18, variant: 'green', onClick: () => {
        this.lots = inv.filter((i) => this.selected.has(i.id));
        this.closeModal();
        this.nextLot();
      } });
      go.setEnabled(false);
      c.add(go);
      c.add(new Button(this, WIDTH / 2 - 140, y + h - 40, { w: 220, h: 46, label: 'Leave the Fair', size: 16, onClick: () => this.leave(false) }));
      draw();
    });
  }

  // ------------------------------------------------------------------ a lot

  private nextLot(): void {
    if (this.lotIndex >= this.lots.length) return this.showResults();
    const it = this.lots[this.lotIndex];
    world().auction.showLot(it);
    valueLot(this.bidders, it, this.state.reputation);
    this.price = 0;
    this.leader = -1;
    this.going = 0;
    this.pitched = false;
    this.priceText.setText('');
    this.leaderText.setText(`Lot ${this.lotIndex + 1} of ${this.lots.length}: ${it.name}`);
    const est = estimateValue(it);
    this.showPanel(`Lot ${this.lotIndex + 1}: ${it.name}`, `${rarityTag(it.rarity)}, ${conditionLabel(it.condition).toLowerCase()} (${Math.round(it.condition * 100)}%). Estimate ~${est}g. Set a reserve: if bidding stops below it, the piece comes home unsold.`,
      RESERVES.map((r) => ({ label: r.frac ? `${Math.round(est * r.frac)}g` : r.label, onClick: () => this.startBidding(Math.round(est * r.frac)) })));
  }

  private startBidding(reserve: number): void {
    const it = this.lots[this.lotIndex];
    this.reserve = reserve;
    this.price = openingBid(it);
    this.priceText.setText(`${this.price}g`);
    this.leaderText.setText(reserve ? `Opening bid · reserve ${reserve}g` : 'Opening bid · no reserve');
    this.say('podium', 'Who will start me?');
    this.biddingPanel();
    this.timer = this.time.addEvent({ delay: TICK, loop: true, callback: () => this.tick() });
  }

  private biddingPanel(): void {
    const it = this.lots[this.lotIndex];
    this.showPanel(it.name, this.pitched ? 'The room is murmuring. Let the bids come in, or bring down the gavel.' : 'Bids are coming in. Talk it up once to stir the room (risky if the piece is a fake), or take the current bid now.', [
      { label: 'Talk It Up', enabled: !this.pitched, onClick: () => this.pitch() },
      { label: 'Take the Bid', variant: 'green', enabled: this.leader >= 0, onClick: () => this.hammer() },
    ]);
  }

  private tick(): void {
    const it = this.lots[this.lotIndex];
    const next = this.leader < 0 ? this.price : this.price + bidStep(it);
    const keen = this.bidders.map((b, i) => ({ b, i })).filter(({ b, i }) => !b.out && i !== this.leader && b.limit >= next);
    for (const b of this.bidders) if (b.limit < next) b.out = true;
    if (keen.length) {
      // Keener bidders (higher limits) jump in more often.
      const first = this.leader < 0;
      const { i } = keen.length > 1 && chance(0.6) ? keen.reduce((a, c) => (c.b.limit > a.b.limit ? c : a)) : pick(keen);
      this.leader = i;
      this.price = next;
      this.going = 0;
      world().auction.bid(i);
      sfx('bid');
      this.say(i, `${next}g!`);
      this.priceText.setText(`${next}g`);
      this.leaderText.setText(`${this.bidders[i].name}, ${this.bidders[i].title}${this.price < this.reserve ? ' · below reserve' : ''}`);
      if (first) this.biddingPanel();
      return;
    }
    this.going++;
    if (this.going === 1) this.say('podium', 'Going once…');
    else if (this.going === 2) this.say('podium', 'Going twice…');
    else this.hammer();
  }

  /** Talk up the lot: stirs the bidders, unless someone spots a forgery. */
  private pitch(): void {
    const it = this.lots[this.lotIndex];
    this.pitched = true;
    if (it.isFake) {
      const spotter = this.bidders.find((b) => chance(b.savvy * 1.6));
      if (spotter) return this.expose(spotter);
    }
    for (const b of this.bidders) {
      b.limit = Math.round(b.limit * (1.08 + 0.04 * it.rarity));
      if (b.out && b.limit >= this.price + bidStep(it)) b.out = false;
    }
    this.going = 0;
    this.say('podium', it.rarity >= 2 ? 'A museum piece, ladies and gentlemen!' : 'Fine work, and a bargain at this price!');
    this.biddingPanel();
  }

  private expose(b: Bidder): void {
    this.timer?.remove();
    const it = this.lots[this.lotIndex];
    const s = this.state;
    s.inventory = s.inventory.filter((i) => i.id !== it.id);
    changeRep(s, -12);
    this.results.push({ item: it, outcome: 'exposed', price: 0 });
    this.say(this.bidders.indexOf(b), 'A forgery!');
    this.cameras.main.shake(300, 0.006);
    sfx('error');
    world().auction.showLot(null);
    floatText(this, WIDTH / 2, 220, 'Forgery exposed!  −12 rep', '#ffa08a', 30);
    this.showPanel('Scandal!', `${b.name} examines the ${it.name} and declares it a fake. The house confiscates it, and the gossip will cost you reputation.`, [
      { label: 'Next Lot', variant: 'green', onClick: () => this.advance() },
    ]);
  }

  private hammer(): void {
    this.timer?.remove();
    this.timer = undefined;
    const it = this.lots[this.lotIndex];
    const s = this.state;
    world().auction.gavel();
    sfx('gavel');
    this.cameras.main.flash(150, 255, 230, 180);
    if (this.leader < 0 || this.price < this.reserve) {
      this.say('podium', 'No sale.');
      this.results.push({ item: it, outcome: 'unsold', price: this.price });
      this.showPanel('Bought In', this.leader < 0 ? 'Nobody bid. The piece goes back to your shelves.' : `Bidding stopped at ${this.price}g, below your ${this.reserve}g reserve. The piece goes back to your shelves.`, [
        { label: 'Next Lot', variant: 'green', onClick: () => this.advance() },
      ]);
      return;
    }
    const buyer = this.bidders[this.leader];
    const net = Math.round(this.price * (1 - COMMISSION));
    s.gold += net;
    s.inventory = s.inventory.filter((i) => i.id !== it.id);
    s.fairs.best = Math.max(s.fairs.best, this.price);
    recordSale(s, this.price);
    gainXp(s, XP.lot(this.price));
    changeRep(s, it.isFake ? -4 : it.rarity >= 2 ? 2 + it.rarity : 1);
    this.results.push({ item: it, outcome: 'sold', price: this.price, buyer: buyer.name });
    sfx('sell');
    this.say('podium', `Sold, ${this.price}g!`);
    world().auction.showLot(null);
    const profit = net - (it.paid ?? 0);
    floatText(this, WIDTH / 2, 200, `+${net}g`, '#b8f08a', 34);
    this.showPanel(`Sold to ${buyer.name}!`, `${this.price}g, less the house's ${COMMISSION * 100}%: you receive ${net}g (${profit >= 0 ? 'profit' : 'loss'} of ${Math.abs(profit)}g on what you paid).`, [
      { label: this.lotIndex + 1 < this.lots.length ? 'Next Lot' : 'Finish', variant: 'green', onClick: () => this.advance() },
    ]);
  }

  private advance(): void {
    this.lotIndex++;
    for (const b of this.bidders) b.out = false;
    this.nextLot();
  }

  // ------------------------------------------------------------------ results

  private showResults(): void {
    const s = this.state;
    s.fairs.attended++;
    s.fairs.lastDay = s.day;
    save(s);
    world().auction.showLot(null);
    this.panel?.destroy();
    this.priceText.setText('');
    this.leaderText.setText('');
    this.openModal((c) => {
      const w = 640, h = 470, x = (WIDTH - w) / 2, y = (HEIGHT - h) / 2;
      c.add(this.add.image(x - PANEL_PAD, y - PANEL_PAD, parchmentPanel(this, w, h)).setOrigin(0).setScale(1 / RES));
      c.add(head(this, WIDTH / 2, y + 46, 'The Fair Is Over', 28, '#5a3610').setOrigin(0.5));
      let total = 0;
      this.results.forEach((r, i) => {
        const ry = y + 110 + i * 70;
        const v = createItemView(this, r.item, 0.3);
        v.setPosition(x + 76, ry + 14);
        c.add(v);
        c.add(fitWidth(txt(this, x + 116, ry, r.item.name, 18, RARITY[r.item.rarity].ink, { fontStyle: '600' }), 300));
        const label = r.outcome === 'sold' ? `Sold to ${r.buyer}` : r.outcome === 'exposed' ? 'Exposed as a forgery' : 'Unsold, back on the shelves';
        c.add(txt(this, x + 116, ry + 24, label, 15, r.outcome === 'exposed' ? '#9a2a18' : INK_SOFT, { fontStyle: 'italic' }));
        if (r.outcome === 'sold') {
          const net = Math.round(r.price * (1 - COMMISSION));
          total += net;
          c.add(txt(this, x + w - 50, ry + 8, `+${net}g`, 20, '#2f5e24', { fontStyle: '600' }).setOrigin(1, 0));
        }
      });
      c.add(txt(this, WIDTH / 2, y + h - 110, `Takings tonight: ${total}g`, 22, INK, { fontStyle: '600' }).setOrigin(0.5));
      c.add(new Button(this, WIDTH / 2, y + h - 48, { w: 280, h: 52, label: 'Home to the Shop', size: 18, variant: 'green', onClick: () => this.leave(true) }));
    });
  }

  // ------------------------------------------------------------------ helpers

  private say(who: number | 'podium', s: string): void {
    const p = world().auction.anchor(who);
    const t = head(this, p.x * WIDTH, p.y * HEIGHT, s, who === 'podium' ? 20 : 18, who === 'podium' ? '#ffd890' : '#fff0d0', {
      stroke: '#1a0e06', strokeThickness: 5,
    }).setOrigin(0.5).setDepth(12);
    this.tweens.add({ targets: t, y: t.y - 30, alpha: 0, delay: 600, duration: 900, onComplete: () => t.destroy() });
  }

  private showPanel(title: string, body: string, choices: { label: string; onClick: () => void; variant?: 'green' | 'red'; enabled?: boolean }[]): void {
    this.panel?.destroy();
    const x = 250, y = 548, w = 780, h = 150;
    const c = this.add.container(0, 0).setDepth(20);
    c.add(this.add.image(x - PANEL_PAD, y - PANEL_PAD, parchmentPanel(this, w, h)).setOrigin(0).setScale(1 / RES));
    c.add(fitWidth(head(this, x + 40, y + 18, title, 20, '#5a3610'), w - 80));
    c.add(txt(this, x + 40, y + 46, body, 16, INK_SOFT, { wordWrap: { width: w - 80 } }));
    const bw = Math.min(220, (w - 40) / choices.length - 10);
    choices.forEach((ch, i) => {
      const b = new Button(this, x + w / 2 + (i - (choices.length - 1) / 2) * (bw + 10), y + h - 30, { w: bw, h: 42, label: ch.label, size: 15, variant: ch.variant, onClick: ch.onClick });
      b.setEnabled(ch.enabled ?? true);
      c.add(b);
    });
    this.panel = c;
  }

  private openModal(build: (c: Phaser.GameObjects.Container) => void): void {
    this.closeModal();
    const c = this.add.container(0, 0).setDepth(50);
    c.add(this.add.rectangle(0, 0, WIDTH, HEIGHT, 0x000000, 0.5).setOrigin(0).setInteractive());
    build(c);
    this.modal = c;
  }

  private closeModal(): void {
    this.modal?.destroy();
    this.modal = undefined;
  }

  private leave(nextDay: boolean): void {
    const s = this.state;
    if (nextDay) startNextDay(s);
    save(s);
    this.timer?.remove();
    this.cameras.main.fadeOut(500, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start(nextDay ? 'Shop' : 'Summary'));
  }
}
