import Phaser from 'phaser';
import { RES, ensureTexture, metal, rivet, sphere } from '../art/canvas';
import { PANEL_PAD, parchmentPanel } from '../art/uiArt';
import type { Customer } from '../game/customers';
import { CHECKS, catalogRange, conditionLabel, estimateValue, type CheckId, type Item } from '../game/items';
import { clamp, niceStep } from '../game/rng';
import { INK, INK_FAINT, INK_SOFT, RARITY, rarityTag, tint } from '../theme';
import { Button } from './Button';
import { askNumber } from './numberEntry';
import { fitWidth, head, readable, txt } from './text';

export const LEDGER_W = 384;
export const LEDGER_H = 640;
const L = 32;               // left text margin inside the parchment
const TEXT_W = LEDGER_W - L * 2;

export interface SellerHandlers {
  onInspect(): void;
  onOffer(amount: number): void;
  onPayAsk(): void;
  onDecline(): void;
  /** Summons a constable: right about forgers, fences and wanted thieves; costly if they're honest. */
  onCallWatch?(): void;
}

export interface BrowserHandlers {
  onKeepEye(): void;
  onCallWatch(): void;
  onIgnore(): void;
}

export interface RequestHandlers {
  onAccept(): void;
  onDecline(): void;
}

export interface BuyerHandlers {
  onQuote(amount: number): void;
  onAcceptCounter(): void;
  onRefuse(): void;
}

const GOOD = '#2f5e24';
const BAD = '#9a2a18';

/** The right-hand ledger: item details, inspection and haggling controls. */
export class Ledger extends Phaser.GameObjects.Container {
  private content: Phaser.GameObjects.GameObject[] = [];
  private buttons: Button[] = [];
  private checkTexts = new Map<CheckId, Phaser.GameObjects.Text>();
  private patience: Phaser.GameObjects.Image[] = [];
  private askText?: Phaser.GameObjects.Text;
  private amountText?: Phaser.GameObjects.Text;
  private payAskBtn?: Button;
  private acceptCounterBtn?: Button;
  private amount = 0;
  private maxAmount = Infinity;
  private gold = 0;
  private compact = false;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y);
    this.add(scene.add.image(-PANEL_PAD, -PANEL_PAD, parchmentPanel(scene, LEDGER_W, LEDGER_H)).setOrigin(0).setScale(1 / RES));
    ensureTexture(scene, 'pat-on', 22, 22, (c) => {
      sphere(c, 11, 11, 9, 0xd8a845);
      c.strokeStyle = 'rgba(60,30,0,0.6)';
      c.lineWidth = 1;
      c.beginPath();
      c.arc(11, 11, 5, 0, Math.PI * 2);
      c.stroke();
      rivet(c, 11, 11, 2, 'copper');
    });
    ensureTexture(scene, 'pat-off', 22, 22, (c) => {
      c.strokeStyle = metal(c, 2, 2, 20, 20, 'bronze');
      c.lineWidth = 1.5;
      c.globalAlpha = 0.5;
      c.beginPath();
      c.arc(11, 11, 8, 0, Math.PI * 2);
      c.stroke();
    });
    scene.add.existing(this);
  }

  // ----- building blocks -----

  private reset(): void {
    for (const o of this.content) o.destroy();
    this.content = [];
    this.buttons = [];
    this.patience = [];
    this.checkTexts.clear();
    this.askText = this.amountText = this.payAskBtn = this.acceptCounterBtn = undefined;
  }

  private keep<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.add(o);
    this.content.push(o);
    return o;
  }

  private t(x: number, y: number, s: string, size: number, color = INK, style: Phaser.Types.GameObjects.Text.TextStyle = {}) {
    return this.keep(txt(this.scene, x, y, s, readable(size), color, style));
  }

  private h(x: number, y: number, s: string, size: number, color = INK, style: Phaser.Types.GameObjects.Text.TextStyle = {}) {
    return this.keep(head(this.scene, x, y, s, size, color, style));
  }

  private b(x: number, y: number, w: number, h: number, label: string, onClick: () => void, variant?: 'brass' | 'green' | 'red', size = 16) {
    const o = this.keep(new Button(this.scene, x, y, { w, h, label, onClick, variant, size }));
    this.buttons.push(o);
    return o;
  }

  private section(y: number, label: string): void {
    const lbl = this.h(LEDGER_W / 2, y, label, 12, '#7a4a18', { letterSpacing: 3 } as Phaser.Types.GameObjects.Text.TextStyle).setOrigin(0.5);
    const g = this.keep(this.scene.add.graphics());
    const half = lbl.width / 2 + 12;
    g.lineStyle(1, 0x6e461e, 0.6);
    g.lineBetween(L, y, LEDGER_W / 2 - half, y);
    g.lineBetween(LEDGER_W / 2 + half, y, LEDGER_W - L, y);
    g.fillStyle(0xb8862e, 1);
    for (const x of [L, LEDGER_W - L]) {
      g.fillTriangle(x - 4, y, x, y - 4, x + 4, y);
      g.fillTriangle(x - 4, y, x, y + 4, x + 4, y);
    }
  }

  private header(item: Item, extraLine: string, extraColor = INK_SOFT): void {
    fitWidth(this.h(L, 30, item.name, 21, RARITY[item.rarity].ink), TEXT_W);
    this.t(L, 60, `${rarityTag(item.rarity)}  ·  ${conditionLabel(item.condition)} condition (${Math.round(item.condition * 100)}%)`, 17, INK_SOFT, { fontStyle: 'italic' });
    fitWidth(this.t(L, 83, extraLine, 18, extraColor, extraColor === INK_SOFT ? {} : { fontStyle: '600' }), TEXT_W);
    const [lo, hi] = catalogRange(item);
    this.t(L, 106, `Price guide (mint):  ${lo}–${hi}g`, 18, INK, { fontStyle: '600' });
  }

  private amountRow(y: number, ref: number): void {
    const small = niceStep(ref / 20);
    const big = small * 5;
    this.b(L + 26, y, 54, 42, `−${big}`, () => this.adjust(-big), undefined, 15);
    this.b(L + 84, y, 52, 42, `−${small}`, () => this.adjust(-small), undefined, 15);
    this.amountText = this.t(LEDGER_W / 2, y, '', 29, INK, { fontStyle: '600' }).setOrigin(0.5);
    // Tap the amount to type an exact figure (much quicker than − and + on a phone).
    this.amountText.setInteractive({ hitArea: new Phaser.Geom.Rectangle(-10, -12, 90, 56), hitAreaCallback: Phaser.Geom.Rectangle.Contains, useHandCursor: true });
    // Keys and controllers use − and + instead.
    this.amountText.setData('nonav', true);
    this.amountText.on('pointerup', () => askNumber(this.amount, this.maxAmount, (v) => this.setAmount(v)));
    this.t(LEDGER_W / 2, y + 24, 'tap to type', 12, INK_FAINT, { fontStyle: 'italic' }).setOrigin(0.5, 0);
    this.b(LEDGER_W - L - 84, y, 52, 42, `+${small}`, () => this.adjust(small), undefined, 15);
    this.b(LEDGER_W - L - 26, y, 54, 42, `+${big}`, () => this.adjust(big), undefined, 15);
  }

  private adjust(d: number): void {
    this.setAmount(this.amount + d);
  }

  private setAmount(v: number): void {
    this.amount = clamp(Math.round(v), 1, this.maxAmount);
    this.amountText?.setText(`${this.amount}g`);
  }

  private patienceRow(y: number, max: number): void {
    this.t(L, y, 'Patience', 17, INK_SOFT, { fontStyle: 'italic' }).setOrigin(0, 0.5);
    for (let i = 0; i < max; i++) {
      this.patience.push(this.keep(this.scene.add.image(L + 92 + i * 24, y, 'pat-on').setScale(1 / RES)));
    }
  }

  setPatience(p: number): void {
    this.patience.forEach((img, i) => img.setTexture(i < p ? 'pat-on' : 'pat-off'));
  }

  // ----- public views -----

  idle(message: string): void {
    this.reset();
    this.h(LEDGER_W / 2, 52, 'Ledger', 30, '#5a3610').setOrigin(0.5);
    this.section(84, 'THE GILDED GEAR');
    this.t(LEDGER_W / 2, 250, 'Awaiting the next customer…', 21, INK_FAINT, { fontStyle: 'italic' }).setOrigin(0.5);
    this.t(LEDGER_W / 2, 320, message, 19, INK_SOFT, { align: 'center', wordWrap: { width: TEXT_W - 10 } }).setOrigin(0.5, 0);
  }

  lock(): void {
    for (const b of this.buttons) b.setEnabled(false);
  }

  showSeller(c: Customer, gold: number, h: SellerHandlers, checks: CheckId[] = ['mark', 'weight', 'craft'], notice?: string): void {
    this.reset();
    this.gold = gold;
    const item = c.item;
    this.header(item, notice ?? `Claimed maker: ${item.maker}`, notice ? BAD : INK_SOFT);

    this.section(140, 'INSPECT');
    this.b(LEDGER_W / 2, 172, TEXT_W, 42, 'Inspect the Item', () => h.onInspect(), undefined, 17);
    // With the extra tools there are up to five tests, so each gets a one-line note instead of a paragraph.
    this.compact = checks.length > 3;
    const step = this.compact ? 160 / checks.length : 52;
    CHECKS.filter((ch) => checks.includes(ch.id)).forEach((check, i) => {
      const t = this.t(L, 198 + i * step, `${check.label}: not yet checked`, this.compact ? 16 : 17, INK_FAINT, {
        fontStyle: 'italic', wordWrap: { width: TEXT_W },
      });
      this.checkTexts.set(check.id, t);
    });
    this.patienceRow(366, c.maxPatience);

    this.section(394, 'HAGGLE');
    this.askText = this.t(L, 410, '', 22, INK, { fontStyle: '600' });
    this.amountRow(470, estimateValue(item));
    this.b(L + 76, 530, 152, 46, 'Make Offer', () => h.onOffer(this.amount), 'green', 17);
    this.payAskBtn = this.b(LEDGER_W - L - 76, 530, 152, 46, 'Pay Asking', () => h.onPayAsk(), undefined, 17);
    if (h.onCallWatch) {
      this.b(L + 76, 588, 152, 40, 'Send Away', () => h.onDecline(), undefined, 15);
      this.b(LEDGER_W - L - 76, 588, 152, 40, 'Call the Watch', () => h.onCallWatch!(), 'red', 14);
    } else {
      this.b(LEDGER_W / 2, 588, TEXT_W, 40, 'Send Them Away', () => h.onDecline(), 'red', 15);
    }

    this.maxAmount = Math.max(1, gold);
    this.setAsk(c.ask);
    this.setAmount(Math.round(c.ask * 0.6));
    this.setPatience(c.patience);
  }

  showCheckResult(check: CheckId, res: { ok: boolean; text: string; short: string }): void {
    const t = this.checkTexts.get(check);
    if (!t) return;
    const label = CHECKS.find((x) => x.id === check)!.label;
    t.setText(`${res.ok ? '✔' : '✘'} ${label}: ${this.compact ? res.short : res.text}`);
    t.setColor(tint(res.ok ? GOOD : BAD));
    t.setFontStyle(res.ok ? '' : '600');
  }

  setAsk(v: number): void {
    this.askText?.setText(`They ask:  ${v}g`);
    this.payAskBtn?.setEnabled(v <= this.gold);
    this.payAskBtn?.setLabel(v <= this.gold ? 'Pay Asking' : 'Too Costly');
  }

  showBuyer(c: Customer, h: BuyerHandlers): void {
    this.reset();
    const item = c.item;
    this.header(item, `You paid: ${item.paid ?? '?'}g`);

    this.section(140, 'YOUR NOTES');
    const shown = CHECKS.filter((ch) => ['mark', 'weight', 'craft'].includes(ch.id) || item.known[ch.id] !== undefined);
    const rowH = shown.length > 3 ? 21 : 30;
    shown.forEach((check, i) => {
      const known = item.known[check.id];
      const s = known === undefined ? '— not checked' : known ? '✔ passed' : '✘ failed';
      const color = known === undefined ? INK_FAINT : known ? GOOD : BAD;
      this.t(L, 158 + i * rowH, `${check.label}:  ${s}`, shown.length > 3 ? 16 : 18, color);
    });
    this.t(L, 262, 'Buyers assume it is genuine. Sell a forgery and they may notice.', 17, INK_FAINT, {
      fontStyle: 'italic', wordWrap: { width: TEXT_W },
    });
    this.patienceRow(366, c.maxPatience);

    this.section(394, 'HAGGLE');
    this.askText = this.t(L, 410, 'Their offer:  —', 22, INK, { fontStyle: '600' });
    const est = estimateValue(item);
    this.amountRow(470, est);
    this.b(L + 76, 530, 152, 46, 'Quote Price', () => h.onQuote(this.amount), 'green', 17);
    this.acceptCounterBtn = this.b(LEDGER_W - L - 76, 530, 152, 46, 'Take Offer', () => h.onAcceptCounter(), undefined, 17);
    this.acceptCounterBtn.setEnabled(false);
    this.b(LEDGER_W / 2, 588, TEXT_W, 40, 'Refuse the Sale', () => h.onRefuse(), 'red', 15);

    this.maxAmount = 99999;
    this.setAmount(Math.round(est * 1.35));
    this.setPatience(c.patience);
  }

  /** A customer drifting along the shelves: browser or pickpocket? */
  showBrowser(c: Customer, h: BrowserHandlers, growl: boolean): void {
    this.reset();
    this.h(LEDGER_W / 2, 52, 'A Lingering Customer', 24, '#5a3610').setOrigin(0.5);
    this.section(84, 'WHAT DO YOU DO?');
    this.t(L, 108, `${c.name} drifts along your shelves without a word, picking things up and putting them down.`, 18, INK_SOFT, {
      fontStyle: 'italic', wordWrap: { width: TEXT_W },
    });
    this.t(L, 200, growl
      ? 'Your Brass Watchdog is growling at them.'
      : 'Pickpockets love a crowded shelf. Watch for hoods, shifty eyes and fidgeting hands.', 17, growl ? BAD : INK_FAINT, {
      fontStyle: growl ? '600' : 'italic', wordWrap: { width: TEXT_W },
    });
    this.b(LEDGER_W / 2, 330, TEXT_W, 50, 'Keep an Eye on Them', () => h.onKeepEye(), 'green', 17);
    this.t(LEDGER_W / 2, 362, 'Safe: a thief leaves empty-handed.', 14, INK_FAINT, { fontStyle: 'italic' }).setOrigin(0.5, 0);
    this.b(LEDGER_W / 2, 420, TEXT_W, 50, 'Call the Watch', () => h.onCallWatch(), 'red', 17);
    this.t(LEDGER_W / 2, 452, 'A reward if they are a thief; a scandal if not.', 14, INK_FAINT, { fontStyle: 'italic' }).setOrigin(0.5, 0);
    this.b(LEDGER_W / 2, 510, TEXT_W, 50, 'Let Them Browse', () => h.onIgnore(), undefined, 17);
    this.t(LEDGER_W / 2, 542, 'A thief may pocket something on the way out.', 14, INK_FAINT, { fontStyle: 'italic' }).setOrigin(0.5, 0);
  }

  /** A regular asks the shop to find a particular piece. */
  showRequest(title: string, lines: string[], h: RequestHandlers): void {
    this.reset();
    this.h(LEDGER_W / 2, 52, 'A Commission', 26, '#5a3610').setOrigin(0.5);
    this.section(84, 'A REGULAR ASKS');
    fitWidth(this.h(L, 110, title, 20, INK), TEXT_W);
    this.t(L, 146, lines.join('\n\n'), 18, INK_SOFT, { wordWrap: { width: TEXT_W }, lineSpacing: 2 });
    this.b(LEDGER_W / 2, 470, TEXT_W, 50, 'Accept the Commission', () => h.onAccept(), 'green', 17);
    this.b(LEDGER_W / 2, 540, TEXT_W, 46, 'Politely Decline', () => h.onDecline(), undefined, 16);
  }

  setCounter(v: number): void {
    this.askText?.setText(`Their offer:  ${v}g`);
    this.acceptCounterBtn?.setEnabled(true).setLabel(`Take ${v}g`);
  }
}
