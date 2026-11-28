import Phaser from 'phaser';
import { RES } from '../art/canvas';
import { createItemView } from '../art/itemArt';
import { PANEL_PAD, parchmentPanel } from '../art/uiArt';
import { generateBuyer, generateSeller, type Customer } from '../game/customers';
import { TIPS, say } from '../game/dialogue';
import { buyerRespond, sellerRespond, type HaggleResult } from '../game/haggle';
import { CHECKS, checkResult, estimateValue, isSuspect, type CheckId, type Item } from '../game/items';
import { chance, pick } from '../game/rng';
import { changeRep, load, newGame, save, type GameState } from '../game/state';
import { INK, INK_FAINT, INK_SOFT, RARITY } from '../theme';
import { DialogBox } from '../ui/DialogBox';
import { Hud } from '../ui/Hud';
import { Ledger } from '../ui/Ledger';
import { fitWidth, floatText, head, txt } from '../ui/text';
import { world } from '../world';
import { buyerBonus, buyerChanceBonus, customersPerDay, extraPatience, hasApprentice, shelfCapacity, upgradeLevel } from '../game/upgrades';
import { setupCamera } from './camera';
import type { InspectData } from './InspectScene';

// The appraisal card (a close-up of the item on the counter), bottom-left.
const CARD_X = 110, CARD_Y = 452, CARD_W = 220, CARD_H = 250;
const FLOAT_X = 440, FLOAT_Y = 360;

export class ShopScene extends Phaser.Scene {
  private state!: GameState;
  private hud!: Hud;
  private dialog!: DialogBox;
  private ledger!: Ledger;
  private card!: Phaser.GameObjects.Container;
  private cardItem?: Phaser.GameObjects.Container;
  private customer?: Customer;
  private tooltip?: Phaser.GameObjects.Container;
  private busy = false;

  constructor() {
    super('Shop');
  }

  create(): void {
    this.state = (this.registry.get('state') as GameState | undefined) ?? load() ?? newGame();
    this.registry.set('state', this.state);
    this.customer = this.tooltip = this.cardItem = undefined;
    this.busy = false;

    setupCamera(this);
    const w = world();
    this.state.customersPerDay = customersPerDay(this.state);
    w.setShelfCapacity(shelfCapacity(this.state));
    w.setLampLevel(upgradeLevel(this.state, 'lamps'));
    w.setKeeper(this.state.player.look);
    w.setStock(this.state.inventory);
    w.clearCounterItem();

    this.card = this.add.container(CARD_X, CARD_Y).setAlpha(0);
    this.card.add(this.add.image(-PANEL_PAD, -PANEL_PAD, parchmentPanel(this, CARD_W, CARD_H)).setOrigin(0).setScale(1 / RES));
    this.card.add(head(this, CARD_W / 2, 32, 'On the Counter', 13, '#7a4a18').setOrigin(0.5));
    this.card.add(txt(this, CARD_W / 2, CARD_H - 34, 'Tap to inspect', 14, INK_FAINT, { fontStyle: 'italic' }).setOrigin(0.5));
    const hit = this.add.zone(CARD_W / 2, CARD_H / 2, CARD_W, CARD_H).setInteractive({ useHandCursor: true });
    hit.on('pointerup', () => this.openInspect());
    this.card.add(hit);
    this.dialog = new DialogBox(this, 346, 590);
    this.ledger = new Ledger(this, 880, 72);
    this.ledger.idle(pick(TIPS));
    this.hud = new Hud(this);
    this.hud.set(this.state);

    // Taps on empty space go to the 3D shop (stock on the shelves).
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length > 0 || this.tooltip) return;
      const ev = p.event as PointerEvent | MouseEvent | TouchEvent;
      const pt = 'changedTouches' in ev ? ev.changedTouches[0] : (ev as MouseEvent);
      const id = world().itemAt(pt.clientX, pt.clientY);
      const item = id ? this.state.inventory.find((i) => i.id === id) : undefined;
      if (item) this.showTooltip(item, p.worldX, p.worldY);
    });

    this.cameras.main.fadeIn(500, 0, 0, 0);
    this.time.delayedCall(700, () => this.nextCustomer());
  }

  // ----- customer flow -----

  private nextCustomer(): void {
    const s = this.state;
    if (s.customerIndex >= s.customersPerDay) {
      this.endDay();
      return;
    }
    s.customerIndex++;
    this.hud.set(s);

    const full = s.inventory.length >= shelfCapacity(s);
    const wantsBuy = s.inventory.length > 0 && (full || chance(0.38 + s.reputation / 400 + buyerChanceBonus(s)));
    const c = wantsBuy ? generateBuyer(s.reputation, pick(s.inventory), buyerBonus(s)) : generateSeller(s.reputation);
    const tea = extraPatience(s);
    c.patience += tea;
    c.maxPatience += tea;
    this.customer = c;
    world().spawnCustomer(c.look, () => {
      if (this.customer === c && this.scene.isActive()) this.greet(c);
    });
  }

  private greet(c: Customer): void {
    this.busy = false;
    world().showCounterItem(c.item);
    this.showCard(c.item);

    if (c.intent === 'sell') {
      this.dialog.say(c.name, say(`greet.${c.personality}`, { item: c.item.name, maker: c.item.maker }));
      this.ledger.showSeller(c, this.state.gold, {
        onInspect: () => this.openInspect(),
        onOffer: (amount) => this.onOffer(amount),
        onPayAsk: () => this.buyItem(c.ask),
        onDecline: () => this.onDecline(),
      });
      // The apprentice reads the hallmark while you chat (free: costs no patience).
      if (hasApprentice(this.state) && c.item.known.mark === undefined) {
        this.time.delayedCall(900, () => {
          if (this.customer !== c || this.busy) return;
          const res = checkResult(c.item, 'mark');
          c.item.known.mark = res.ok;
          this.ledger.showCheckResult('mark', res);
          this.flashCard(res.ok);
          floatText(this, FLOAT_X, FLOAT_Y, 'Apprentice: hallmark read', res.ok ? '#b8f08a' : '#ffa08a', 20);
        });
      }
    } else {
      world().setStockDimmed(c.item.id, true);
      this.dialog.say(c.name, say('buyer.greet', { item: c.item.name }));
      this.ledger.showBuyer(c, {
        onQuote: (amount) => this.onQuote(amount),
        onAcceptCounter: () => this.sellItem(c.lastCounter ?? 0),
        onRefuse: () => this.onRefuse(),
      });
    }
  }

  private showCard(item: Item): void {
    this.cardItem?.destroy();
    const v = createItemView(this, item, 1);
    v.setPosition(CARD_W / 2, 140);
    this.card.add(v);
    this.cardItem = v;
    this.tweens.killTweensOf(this.card);
    this.card.setY(CARD_Y + 20);
    this.tweens.add({ targets: this.card, alpha: 1, y: CARD_Y, duration: 350, ease: 'Quad.easeOut' });
  }

  private hideCard(): void {
    this.tweens.killTweensOf(this.card);
    this.tweens.add({ targets: this.card, alpha: 0, duration: 300 });
  }

  // ----- selling to you -----

  /** Opens the 3D appraisal minigame over the shop. */
  private openInspect(): void {
    const c = this.customer;
    if (!c || this.busy || c.intent !== 'sell' || this.scene.isActive('Inspect')) return;
    this.input.enabled = false;
    this.hideCard();
    const data: InspectData = {
      item: c.item,
      isDone: (id) => c.item.known[id] !== undefined,
      onCheck: (id) => {
        this.onCheck(id);
        return this.customer === c && !this.busy;
      },
      onClose: () => {
        this.input.enabled = true;
        if (this.customer === c && !this.busy) this.showCard(c.item);
      },
    };
    this.scene.launch('Inspect', data);
  }

  private closeInspect(): void {
    if (!this.scene.isActive('Inspect')) return;
    this.scene.stop('Inspect');
    world().inspector.close();
    this.input.enabled = true;
  }

  private onCheck(check: CheckId): void {
    const c = this.customer;
    if (!c || this.busy) return;
    const res = checkResult(c.item, check);
    c.item.known[check] = res.ok;
    this.ledger.showCheckResult(check, res);
    this.flashCard(res.ok);

    if (c.personality === 'conartist' || c.personality === 'shrewd') {
      c.patience -= 1;
      this.ledger.setPatience(c.patience);
      if (c.patience <= 0) {
        this.dialog.say(c.name, say('leave.angry'));
        changeRep(this.state, -1);
        this.leave();
        return;
      }
      this.dialog.say(c.name, say(c.personality === 'conartist' ? 'nervous' : 'impatient'));
    }
  }

  private onOffer(amount: number): void {
    const c = this.customer;
    if (!c || this.busy) return;
    const r = sellerRespond(c, amount);
    this.ledger.setPatience(Math.max(0, c.patience));
    this.handleResult(r, 'seller', (price) => this.buyItem(price), (price) => this.ledger.setAsk(price));
  }

  private onDecline(): void {
    const c = this.customer;
    if (!c || this.busy) return;
    const exposed = c.item.isFake && isSuspect(c.item);
    if (exposed) {
      this.dialog.say(c.name, say(c.personality === 'conartist' ? 'caught' : 'shocked'));
      this.state.log.fakesSpotted++;
      floatText(this, FLOAT_X, FLOAT_Y, 'Forgery avoided!', '#b8f08a');
    } else {
      this.dialog.say(c.name, say('leave.polite'));
    }
    this.leave();
  }

  private buyItem(price: number): void {
    const c = this.customer;
    const s = this.state;
    if (!c || this.busy || price > s.gold) return;
    this.busy = true;
    this.ledger.lock();
    this.dialog.say(c.name, say('seller.accept'));

    s.gold -= price;
    c.item.paid = price;
    s.inventory.push(c.item);
    s.log.bought++;
    s.log.spent += price;
    if (c.item.isFake) s.log.fakesBought++;
    this.hud.set(s, -price);
    this.hideCard();
    world().stowCounterItem(s.inventory.length - 1, () => world().setStock(s.inventory));
    this.leave();
  }

  // ----- buying from you -----

  private onQuote(amount: number): void {
    const c = this.customer;
    if (!c || this.busy) return;
    const r = buyerRespond(c, amount);
    this.ledger.setPatience(Math.max(0, c.patience));
    this.handleResult(r, 'buyer', (price) => this.sellItem(price), (price) => this.ledger.setCounter(price), amount);
  }

  private onRefuse(): void {
    const c = this.customer;
    if (!c || this.busy) return;
    this.dialog.say(c.name, say('leave.polite'));
    this.leave();
  }

  private sellItem(price: number): void {
    const c = this.customer;
    const s = this.state;
    if (!c || this.busy || price <= 0) return;
    this.busy = true;
    this.ledger.lock();
    const item = c.item;

    if (item.isFake && chance(c.savvy)) {
      this.dialog.say(c.name, say('buyer.spotted'));
      changeRep(s, -8);
      this.hud.set(s);
      floatText(this, FLOAT_X, FLOAT_Y, 'Forgery spotted!  −8 rep', '#ffa08a');
      this.cameras.main.shake(250, 0.004);
      world().customerBounce();
      this.leave();
      return;
    }

    this.dialog.say(c.name, say('buyer.accept'));
    s.gold += price;
    s.inventory = s.inventory.filter((i) => i.id !== item.id);
    s.log.sold++;
    s.log.earned += price;
    changeRep(s, item.isFake ? -2 : 1);
    this.hud.set(s, price);
    const profit = price - (item.paid ?? 0);
    floatText(this, FLOAT_X, FLOAT_Y, `Profit ${profit >= 0 ? '+' : ''}${profit}g`, profit >= 0 ? '#b8f08a' : '#ffa08a');
    world().setStock(s.inventory);
    this.leave();
  }

  // ----- shared -----

  private handleResult(
    r: HaggleResult,
    role: 'seller' | 'buyer',
    onAccept: (price: number) => void,
    onCounter: (price: number) => void,
    quoted?: number,
  ): void {
    const c = this.customer!;
    switch (r.kind) {
      case 'accept':
        onAccept(r.price);
        break;
      case 'counter':
        this.dialog.say(c.name, say(`${role}.counter`, { price: `${r.price}g` }));
        onCounter(r.price);
        break;
      case 'insulted':
        this.dialog.say(c.name, say(role === 'seller' ? 'insulted' : 'buyer.insulted', { price: `${quoted ?? ''}g` }));
        world().customerBounce();
        break;
      case 'leave':
        this.dialog.say(c.name, say('leave.angry'));
        changeRep(this.state, -1);
        this.hud.set(this.state);
        world().customerBounce();
        this.leave();
        break;
    }
  }

  /** Clears the counter and walks the customer out. */
  private leave(): void {
    this.busy = true;
    this.ledger.lock();
    const c = this.customer;
    this.time.delayedCall(1700, () => {
      this.closeInspect();
      if (c?.intent === 'buy') world().setStockDimmed(c.item.id, false);
      world().clearCounterItem();
      this.hideCard();
      this.dialog.hide();
      this.ledger.idle(pick(TIPS));
      this.hud.set(this.state);
      save(this.state);
      world().customerLeave(() => {
        if (!this.scene.isActive()) return;
        this.customer = undefined;
        this.time.delayedCall(500, () => this.nextCustomer());
      });
    });
  }

  private endDay(): void {
    save(this.state);
    this.cameras.main.fadeOut(600, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('Summary'));
  }

  private flashCard(ok: boolean): void {
    const ring = this.add.graphics({ x: CARD_X + CARD_W / 2, y: CARD_Y + 140 });
    ring.lineStyle(3, ok ? 0xb8f08a : 0xff6a4a, 1);
    ring.strokeCircle(0, 0, 70);
    ring.setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: ring, scale: 1.3, alpha: 0, duration: 550, onComplete: () => ring.destroy() });
  }

  private showTooltip(item: Item, x: number, y: number): void {
    this.tooltip?.destroy();
    const w = 300, h = 172;
    const tx = Math.min(Math.max(16, x - w / 2), 860 - w), ty = Math.min(Math.max(70, y - h - 20), 720 - h - 16);
    const c = this.add.container(tx, ty).setDepth(100);
    c.add(this.add.image(-PANEL_PAD, -PANEL_PAD, parchmentPanel(this, w, h)).setOrigin(0).setScale(1 / RES));
    c.add(fitWidth(head(this, 28, 26, item.name, 17, RARITY[item.rarity].ink), w - 56));
    c.add(txt(this, 28, 52, `${RARITY[item.rarity].name} · ${Math.round(item.condition * 100)}% condition`, 16, INK_SOFT, { fontStyle: 'italic' }));
    c.add(txt(this, 28, 76, `Paid ${item.paid ?? '?'}g  ·  Est. value ~${estimateValue(item)}g`, 16, INK));
    const notes = CHECKS.map((ch) => {
      const k = item.known[ch.id];
      return `${ch.label} ${k === undefined ? '–' : k ? '✔' : '✘'}`;
    }).join('    ');
    c.add(txt(this, 28, 102, notes, 15, isSuspect(item) ? '#9a2a18' : INK_SOFT));
    c.add(txt(this, 28, 130, 'Tap anywhere to close', 14, INK_FAINT, { fontStyle: 'italic' }));
    c.setAlpha(0);
    this.tweens.add({ targets: c, alpha: 1, duration: 150 });
    this.tooltip = c;
    this.time.delayedCall(50, () => {
      this.input.once('pointerdown', () => {
        if (this.tooltip === c) this.tooltip = undefined;
        c.destroy();
      });
    });
  }
}
