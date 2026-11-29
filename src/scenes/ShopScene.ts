import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { playMusic } from '../audio/music';
import { RES } from '../art/canvas';
import { createItemView } from '../art/itemArt';
import { PANEL_PAD, parchmentPanel } from '../art/uiArt';
import { generateBuyer, generateSeller, type Customer } from '../game/customers';
import { TIPS, say } from '../game/dialogue';
import { buyerRespond, sellerRespond, type HaggleResult } from '../game/haggle';
import { CHECKS, checkResult, checksFor, estimateValue, isSuspect, type CheckId, type Item } from '../game/items';
import { chance, pick } from '../game/rng';
import { changeRep, LATE_START_PENALTY, load, newGame, save, type GameState } from '../game/state';
import { INK, INK_FAINT, INK_SOFT, RARITY } from '../theme';
import { DialogBox } from '../ui/DialogBox';
import { Hud } from '../ui/Hud';
import { Ledger } from '../ui/Ledger';
import { fitWidth, floatText, head, txt } from '../ui/text';
import { world } from '../world';
import { buyerBonus, buyerChanceBonus, customersPerDay, extraPatience, hasApprentice, shelfCapacity, tools, upgradeLevel } from '../game/upgrades';
import { setupCamera } from './camera';
import { recordSale } from '../game/charter';
import { FEATURE_LEVEL, gainXp, XP } from '../game/progression';
import { COLLECTOR, LENDER, nextInstalment, VANE_LOOK, vaneLines, type StoryEvent } from '../game/story';
import type { CoachNote, CoachScene } from './CoachScene';
import { Button } from '../ui/Button';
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
  private tutorial = false;

  constructor() {
    super('Shop');
  }

  create(): void {
    playMusic('shop');
    this.state = (this.registry.get('state') as GameState | undefined) ?? load() ?? newGame();
    this.registry.set('state', this.state);
    this.customer = this.tooltip = this.cardItem = undefined;

    // Story beats that take over the whole screen: the inheritance letter, paying off the debt, foreclosure.
    const story = this.state.story;
    const ev = story.event;
    if (!story.introSeen || ev?.kind === 'cleared' || ev?.kind === 'foreclosed' || ev?.kind === 'charter') {
      this.scene.start('Letter', { kind: !story.introSeen ? 'intro' : ev!.kind });
      return;
    }
    this.busy = false;

    setupCamera(this);
    const w = world();
    this.state.customersPerDay = customersPerDay(this.state) - (this.state.lateStart ? LATE_START_PENALTY : 0);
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

    // The guided first day.
    // It starts with the first customer of a day (day 1, or any later day after Replay in Settings).
    if (!this.state.tutorialDone && this.state.customerIndex > 0) this.state.tutorialDone = true;
    this.tutorial = !this.state.tutorialDone;
    if (this.tutorial) this.scene.launch('Coach', { onSkip: () => this.endTutorial() });
    else if (this.scene.isActive('Coach')) this.scene.stop('Coach');

    this.cameras.main.fadeIn(500, 0, 0, 0);
    this.time.delayedCall(700, () => (ev ? this.vaneVisit(ev) : this.nextCustomer()));
  }

  // ----- tutorial -----

  private coach(n: CoachNote): void {
    if (!this.tutorial) return;
    (this.scene.get('Coach') as CoachScene).show(n);
  }

  private coachHide(): void {
    if (this.tutorial) (this.scene.get('Coach') as CoachScene).hide();
  }

  private endTutorial(): void {
    this.tutorial = false;
    this.state.tutorialDone = true;
    save(this.state);
    this.scene.stop('Coach');
  }

  /** The first three customers of the first day are scripted: an honest seller, a con artist, then a buyer. */
  private tutorialCustomer(n: number): Customer | undefined {
    const s = this.state;
    if (n === 1) {
      for (let i = 0; i < 40; i++) {
        const c = generateSeller(s.reputation, { personality: 'honest', fake: false });
        if (c.item.rarity >= 1 && c.ask < s.gold * 0.6) return c;
      }
    }
    if (n === 2) {
      for (let i = 0; i < 40; i++) {
        const c = generateSeller(s.reputation, { personality: 'conartist', fake: true });
        if (c.item.badChecks.includes('weight') && c.item.badChecks.length >= 2) return c;
      }
    }
    if (n === 3 && s.inventory.length) {
      const c = generateBuyer(s.reputation, s.inventory[0], buyerBonus(s) * 1.15);
      return c;
    }
    return undefined;
  }

  private tutorialGreet(c: Customer): void {
    if (!this.tutorial) return;
    const n = this.state.customerIndex;
    if (c.intent === 'buy') {
      this.coach({
        x: 520, y: 250, point: { x: 1000, y: 542 },
        text: `A buyer wants something from your shelf. You paid ${c.item.paid ?? 0}g for it. Set a price with − and +, then Quote Price. ` +
          'Ask too much and they counter: you can Take their offer. Push too hard and they leave.',
      });
    } else if (n === 1) {
      this.coach({
        x: 400, y: 250, point: { x: 300, y: 468 },
        text: 'A customer wants to sell you something. Before you pay a copper, make sure it is genuine: tap the item card (or Inspect the Item) to examine it.',
      });
    } else if (n === 2) {
      this.coach({
        x: 520, y: 250, point: { x: 300, y: 468 },
        text: "Hmm. This one won't meet your eye. Inspect the piece closely, but be quick: shifty sellers lose patience every time you check something.",
      });
    }
  }

  /** Mr. Vane calls in the morning after an instalment fell due, then leaves. */
  private vaneVisit(ev: StoryEvent): void {
    this.busy = true;
    this.ledger.idle(`${COLLECTOR} of ${LENDER} has called about the debt.`);
    sfx('bell');
    world().spawnCustomer(VANE_LOOK, () => {
      if (!this.scene.isActive()) return;
      const lines = vaneLines(this.state, ev);
      let i = 0;
      const btn = new Button(this, 1150, 668, { w: 200, h: 46, size: 16, label: 'Continue', onClick: () => step() });
      this.add.existing(btn);
      const step = () => {
        if (i < lines.length) {
          this.dialog.say(COLLECTOR, lines[i++]);
          if (i === lines.length) btn.setLabel(ev.kind === 'paid' ? 'Good day, sir' : 'I understand');
          return;
        }
        btn.destroy();
        this.dialog.hide();
        this.state.story.event = undefined;
        save(this.state);
        world().customerLeave(() => {
          if (!this.scene.isActive()) return;
          this.busy = false;
          this.ledger.idle(pick(TIPS));
          this.time.delayedCall(400, () => this.nextCustomer());
        });
      };
      step();
    });
  }

  // ----- customer flow -----

  private nextCustomer(): void {
    const s = this.state;
    if (s.customerIndex >= s.customersPerDay) {
      this.endDay();
      return;
    }
    if (this.tutorial && s.customerIndex === 3) {
      this.coach({
        x: 475, y: 180, ok: 'Got it',
        onOk: () => {
          this.endTutorial();
          this.nextCustomer();
        },
        text: "That's the whole trade: inspect, haggle, shelve, sell. Serve the rest of today's customers on your own.\n\n" +
          'Every deal grows the shop. As its level rises, new ventures open up: the Undercroft below the city at level ' + FEATURE_LEVEL.delve +
          ', the Grand Aether Fair at ' + FEATURE_LEVEL.fair + ', and the Foundry raids at ' + FEATURE_LEVEL.raid + '. ' +
          `And mind the debt: ${COLLECTOR} calls on the evening of day ${nextInstalment(s)?.day ?? 7}.`,
      });
      return;
    }
    s.customerIndex++;
    this.hud.set(s);

    const full = s.inventory.length >= shelfCapacity(s);
    const wantsBuy = s.inventory.length > 0 && (full || chance(0.38 + s.reputation / 400 + buyerChanceBonus(s)));
    const c = (this.tutorial ? this.tutorialCustomer(s.customerIndex) : undefined)
      ?? (wantsBuy ? generateBuyer(s.reputation, pick(s.inventory), buyerBonus(s)) : generateSeller(s.reputation));
    const tea = extraPatience(s);
    c.patience += tea;
    c.maxPatience += tea;
    this.customer = c;
    sfx('bell');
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
      }, checksFor(c.item, tools(this.state)));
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
    this.tutorialGreet(c);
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
    this.coach({
      x: 905, y: 96,
      text: 'Three tests give a forgery away:\n• Loupe: tap the hallmark plate and read the maker\'s name. Misspelt or blurred? Fake.\n' +
        '• Aether Lamp: shine it on the guild sigil. Red casting seams? Fake.\n• Weigh: too light for its metal? Fake.\n\nPress Done when you\'re satisfied.',
    });
    const data: InspectData = {
      item: c.item,
      isDone: (id) => c.item.known[id] !== undefined,
      checks: checksFor(c.item, tools(this.state)),
      onCheck: (id) => {
        this.onCheck(id);
        return this.customer === c && !this.busy;
      },
      onClose: () => {
        this.input.enabled = true;
        if (this.customer === c && !this.busy) {
          this.showCard(c.item);
          this.tutorialAfterInspect(c);
        }
      },
    };
    this.scene.launch('Inspect', data);
    if (this.tutorial) this.scene.bringToTop('Coach');
  }

  private tutorialAfterInspect(c: Customer): void {
    if (!this.tutorial) return;
    if (isSuspect(c.item)) {
      this.coach({
        x: 520, y: 250, point: { x: 1072, y: 660 },
        text: 'A failed test means a forgery. Buy it and you lose your gold; sell it on and buyers may spot it, which ruins your reputation. Send them away.',
      });
    } else if (checksFor(c.item, tools(this.state)).some((k) => c.item.known[k] === undefined)) {
      this.coach({
        x: 520, y: 250, point: { x: 1072, y: 244 },
        text: "You haven't run every test yet. Inspect it again and try the Loupe, the Aether Lamp and the Scale.",
      });
    } else {
      this.coach({
        x: 520, y: 250, point: { x: 1000, y: 542 },
        text: "Every test passed: it's genuine. Now haggle. Set an offer below their asking price with − and +, then Make Offer. " +
          'Start low (around half the price guide) and let them counter. Each counter costs them patience.',
      });
    }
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
    sfx(res.ok ? 'good' : 'error');
    if (!res.ok) {
      this.coach({
        x: 905, y: 96,
        text: "That's wrong! A single failed test is enough to know it's a forgery. Press Done, then send the seller away.",
      });
    }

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
      this.state.stats.fakesTurned++;
      gainXp(this.state, XP.forgery);
      floatText(this, FLOAT_X, FLOAT_Y, 'Forgery avoided!', '#b8f08a');
      sfx('good');
      this.coach({ x: 520, y: 250, text: 'Well caught. Con artists are bolder when your reputation is low; honest dealing keeps them away.' });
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
    sfx('coin');
    gainXp(s, XP.buy);
    c.item.paid = price;
    s.inventory.push(c.item);
    s.log.bought++;
    s.log.spent += price;
    if (c.item.isFake) s.log.fakesBought++;
    this.hud.set(s, -price);
    this.hideCard();
    world().stowCounterItem(s.inventory.length - 1, () => world().setStock(s.inventory));
    this.coach({
      x: 520, y: 250,
      text: `Bought for ${price}g! It goes on your shelves. Tap anything on the shelves to see what you paid and what you know about it.`,
    });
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
      sfx('error');
      this.cameras.main.shake(250, 0.004);
      world().customerBounce();
      this.leave();
      return;
    }

    this.dialog.say(c.name, say('buyer.accept'));
    s.gold += price;
    sfx('sell');
    s.inventory = s.inventory.filter((i) => i.id !== item.id);
    s.log.sold++;
    s.log.earned += price;
    recordSale(s, price);
    gainXp(s, XP.sale(price));
    changeRep(s, item.isFake ? -2 : 1);
    this.hud.set(s, price);
    const profit = price - (item.paid ?? 0);
    this.coachHide();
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
        sfx('error');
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
    const notes = CHECKS.filter((ch) => ['mark', 'weight', 'craft'].includes(ch.id) || item.known[ch.id] !== undefined).map((ch) => {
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
