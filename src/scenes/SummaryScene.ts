import Phaser from 'phaser';
import { playMusic } from '../audio/music';
import { RES } from '../art/canvas';
import { PANEL_PAD, parchmentPanel } from '../art/uiArt';
import { estimateValue } from '../game/items';
import { FAIR_NAME, isFairNight, nextFairDay } from '../game/market';
import { save, startNextDay, type GameState } from '../game/state';
import { shelfCapacity, upkeep } from '../game/upgrades';
import { COLLECTOR, debtDue, LATE_INTEREST, nextInstalment } from '../game/story';
import { HEIGHT, INK, INK_FAINT, INK_SOFT, WIDTH } from '../theme';
import { Button } from '../ui/Button';
import { floatText, head, txt } from '../ui/text';
import { setupCamera } from './camera';
import { awardSeals, charterOpen, OBJECTIVES, SEAL_STIPEND } from '../game/charter';
import { awardRank } from '../game/legacy';
import { celebrate } from '../ui/toast';
import { wantedOpen } from '../game/watch';
import { hint, hintSeen } from '../ui/hints';
import { countMaterials } from '../game/materials';
import { FEATURE_LEVEL, levelProgress, maxTier, newLevels, shopLevel, TIERS, unlocked, unlocksAt, type Feature } from '../game/progression';
import { sfx } from '../audio/sfx';
import { ensureMode, isMode } from '../modes';
import { settingsLink, soundToggle } from '../ui/soundToggle';

/** The ledger row for the shop's level. */
function levelRow(s: GameState): [string, string, string?] {
  const p = levelProgress(s);
  return ['Shop level', p.need ? `${shopLevel(s)}  (${p.into}/${p.need} to next)` : `${shopLevel(s)} (highest)`, '#7a4a10'];
}

/** The ledger row for the inherited debt. */
function debtRow(s: GameState): [string, string, string?] {
  const n = nextInstalment(s);
  if (!n) return ['Debt to the Lending House', s.story.cleared ? 'Paid in full' : '—', '#2f5e24'];
  if (n.day <= s.day) return ['Instalment due TONIGHT', `${n.amount}g`, '#9a2a18'];
  return ['Next instalment', `${n.amount}g on day ${n.day} (${n.day - s.day} days)`];
}

type Dest = 'Shop' | 'Raid' | 'Workshop' | 'Upgrades' | 'Expedition' | 'Auction' | 'Charter' | 'Notices' | 'Feats';

/** Closing time: the day's ledger, plus the evening's choices. */
export class SummaryScene extends Phaser.Scene {
  constructor() {
    super('Summary');
  }

  create(): void {
    playMusic('shop');
    const s = this.registry.get('state') as GameState;
    const L = s.log;
    // Guild Seals earned today (the second act) pay their stipend before the ledger is drawn.
    const fresh = charterOpen(s) ? awardSeals(s) : [];
    const ranked = awardRank(s);
    if (fresh.length || ranked) save(s);
    setupCamera(this);
    this.add.rectangle(0, 0, WIDTH, HEIGHT, 0x000000, 0.6).setOrigin(0);

    const w = 1080, h = 640, x = (WIDTH - w) / 2, y = (HEIGHT - h) / 2;
    this.add.image(x - PANEL_PAD, y - PANEL_PAD, parchmentPanel(this, w, h)).setOrigin(0).setScale(1 / RES);
    const lx = x + 50, lw = 560;

    head(this, lx + lw / 2, y + 52, 'Closing Time', 34, '#5a3610').setOrigin(0.5);
    txt(this, lx + lw / 2, y + 88, `The ledger for day ${s.day}`, 19, INK_SOFT, { fontStyle: 'italic' }).setOrigin(0.5);

    const goldDelta = s.gold - L.startGold;
    const repDelta = s.reputation - L.startRep;
    const stockValue = s.inventory.reduce((sum, i) => sum + estimateValue(i), 0);
    const sign = (n: number) => (n > 0 ? `+${n}` : `${n}`);
    const rows: [string, string, string?][] = [
      ['Items bought', `${L.bought}  (spent ${L.spent}g)`],
      ['Items sold', `${L.sold}  (earned ${L.earned}g)`],
      ['Gold', `${L.startGold}g → ${s.gold}g  (${sign(goldDelta)})`, goldDelta >= 0 ? '#2f5e24' : '#9a2a18'],
      ['Reputation', `${L.startRep} → ${s.reputation}  (${sign(repDelta)})`, repDelta >= 0 ? '#2f5e24' : '#9a2a18'],
      ['Stock on shelves', `${s.inventory.length}/${shelfCapacity(s)}, est. ${stockValue}g`],
      ['Forgeries turned away', `${L.fakesSpotted}   ·   Watch standing ${s.watch.standing}`],
      levelRow(s),
      ['Upkeep due tonight', `−${upkeep(s)}g`, '#9a2a18'],
      debtRow(s),
    ];
    rows.forEach(([label, value, color], i) => {
      const ry = y + 118 + i * 37;
      txt(this, lx, ry, label, 20, INK_SOFT);
      txt(this, lx + lw, ry, value, 20, color ?? INK, { fontStyle: '600' }).setOrigin(1, 0);
      const g = this.add.graphics();
      g.lineStyle(1, 0x8a6a40, 0.25);
      g.lineBetween(lx, ry + 30, lx + lw, ry + 30);
    });

    const note = L.fakesBought > 0
      ? `Appraiser's note: ${L.fakesBought} of today's purchases ${L.fakesBought === 1 ? 'was a forgery' : 'were forgeries'}.`
      : L.bought > 0 ? "Appraiser's note: every purchase today was genuine. Well done!" : '';
    txt(this, lx + lw / 2, y + 456, note, 18, L.fakesBought > 0 ? '#9a2a18' : '#2f5e24', {
      fontStyle: 'italic', align: 'center', wordWrap: { width: lw },
    }).setOrigin(0.5, 0);
    const due = debtDue(s);
    const short = due > 0 ? due - (s.gold - upkeep(s)) : 0;
    const footer = due > 0
      ? short > 0
        ? `${COLLECTOR} calls tonight for ${due}g and you are ${short}g short! ` + (isFairNight(s) && unlocked(s, 'fair')
          ? 'A sale at the Fair could cover it.'
          : `What's missing rolls over with ${Math.round(LATE_INTEREST * 100)}% interest; miss two and you lose the shop.`)
        : `${COLLECTOR} calls tonight for ${due}g. Your strongbox can cover it.`
      : nextInstalment(s) ? 'Upkeep (rent, lamp oil, wages) and any instalment are paid when the night ends.' : 'Upkeep (rent, lamp oil, wages) is paid when the night ends.';
    txt(this, lx + lw / 2, y + 518, footer, 15, short > 0 ? '#9a2a18' : INK_FAINT, { fontStyle: 'italic', align: 'center', wordWrap: { width: lw } }).setOrigin(0.5, 0);

    // Divider between the ledger and the evening plans
    const div = this.add.graphics();
    div.lineStyle(2, 0x8a6a40, 0.35).lineBetween(x + 650, y + 40, x + 650, y + h - 40);

    const go = (scene: Dest, data?: object) => {
      save(s);
      this.cameras.main.fadeOut(400, 0, 0, 0);
      // Night modes are downloaded on first use (usually prefetched already); fetch during the fade.
      const ready = isMode(scene) ? ensureMode(this.game, scene) : Promise.resolve();
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        ready.then(() => this.scene.start(scene, data), () => {
          this.cameras.main.fadeIn(300, 0, 0, 0);
          txt(this, WIDTH / 2, HEIGHT - 16, 'Could not load that mode. Check your connection and try again.', 16, '#ffb08a').setOrigin(0.5, 1);
        });
      });
    };
    const cx = x + 865, bw = 330;
    head(this, cx, y + 52, 'This Evening', 26, '#5a3610').setOrigin(0.5);
    txt(this, cx, y + 86, 'Improve the business…', 16, INK_SOFT, { fontStyle: 'italic' }).setOrigin(0.5);
    this.add.existing(new Button(this, cx, y + 128, { w: bw, h: 48, label: 'Shop Improvements', size: 17, onClick: () => go('Upgrades') }));
    this.add.existing(new Button(this, cx, y + 184, { w: bw, h: 48, label: 'The Workshop', size: 17, onClick: () => go('Workshop') }));

    txt(this, cx, y + 234, '…or spend the night out', 16, INK_SOFT, { fontStyle: 'italic' }).setOrigin(0.5);
    // Night modes open as the shop levels up.
    const nightOut = (feature: Feature, by: number, label: string, blurb: string, dest: Dest, variant?: 'red') => {
      const open = unlocked(s, feature);
      const b = new Button(this, cx, by, {
        w: bw, h: 48, label: open ? label : `${label} (Lv ${FEATURE_LEVEL[feature]})`, size: open ? 17 : 15, variant: open ? variant : undefined,
        onClick: () => (maxTier(s) > 0 ? this.chooseTier(label, (tier) => go(dest, { tier })) : go(dest, { tier: 0 })),
      });
      b.setEnabled(open);
      this.add.existing(b);
      txt(this, cx, by + 29, open ? blurb : `Opens at shop level ${FEATURE_LEVEL[feature]}`, 13, INK_FAINT, { fontStyle: 'italic' }).setOrigin(0.5, 0);
    };
    nightOut('delve', y + 278, 'Delve the Undercroft', 'Expedition: loot relics for your shelves', 'Expedition');
    nightOut('raid', y + 358, 'Raid the Foundry', 'Raid: fight the horde for crafting materials', 'Raid', 'red');

    const fairOpen = unlocked(s, 'fair');
    const fair = isFairNight(s) && fairOpen;
    const fairBtn = new Button(this, cx, y + 438, {
      w: bw, h: 48, label: !fairOpen ? `${FAIR_NAME} (Lv ${FEATURE_LEVEL.fair})` : fair ? `${FAIR_NAME}!` : `Next Fair: Day ${nextFairDay(s)}`, size: fairOpen ? 16 : 14, variant: fair ? 'green' : undefined,
      onClick: () => go('Auction'),
    });
    fairBtn.setEnabled(fair && s.inventory.length > 0);
    this.add.existing(fairBtn);
    txt(this, cx, y + 467, !fairOpen ? `Opens at shop level ${FEATURE_LEVEL.fair}` : fair ? (s.inventory.length ? 'Auction your rarest stock tonight only' : 'You have nothing to auction') : 'Auction your rarest stock to collectors',
      13, fair ? '#2f5e24' : INK_FAINT, { fontStyle: 'italic' }).setOrigin(0.5, 0);

    this.add.existing(new Button(this, cx, y + h - 62, {
      w: bw, h: 58, label: due > 0 ? `Pay Vane & Open Day ${s.day + 1}` : `Rest & Open Day ${s.day + 1}`, size: 18,
      onClick: () => {
        startNextDay(s);
        go('Shop');
      },
    }));
    // The Notice Board (Watch, commissions, Wanted), and the Guild Charter once the debt is paid.
    const charter = charterOpen(s);
    const bx = lx + lw / 2, third = 186;
    const busy = s.requests.length ? ` (${s.requests.length})` : wantedOpen(s) ? ' (Wanted!)' : '';
    this.add.existing(new Button(this, bx + (charter ? -third : -100), y + h - 52, {
      w: charter ? 180 : 190, h: 44, size: 15, label: `Notice Board${busy}`, onClick: () => go('Notices'),
    }));
    this.add.existing(new Button(this, bx + (charter ? third : 100), y + h - 52, { w: charter ? 180 : 190, h: 44, size: 15, label: 'Trophies', onClick: () => go('Feats', { from: 'Summary' }) }));
    if (celebrate(this, s).length) save(s);
    if (ranked) this.time.delayedCall(900, () => {
      floatText(this, WIDTH / 2, 260, `You are now a ${ranked.name}!  +${ranked.stipend}g`, '#ffe08a', 28);
      sfx('fanfare');
    });
    if (charter) {
      fresh.forEach((o, i) => this.time.delayedCall(700 + i * 1400, () => {
        floatText(this, WIDTH / 2, 300, `Guild Seal earned: ${o.name}  +${SEAL_STIPEND}g`, '#ffe08a', 26);
        sfx('fanfare');
      }));
      this.add.existing(new Button(this, bx, y + h - 52, {
        w: 180, h: 44, size: 15, label: s.charter.granted ? 'Guild Ranks' : `Charter (${s.charter.seals.length}/${OBJECTIVES.length})`,
        onClick: () => go('Charter'),
      }));
    }
    soundToggle(this, x + w - 30, y + h + 22, '#e8d8b0');
    settingsLink(this, x + 30, y + h + 22, '#e8d8b0');
    const grown = newLevels(s);
    if (grown.length) {
      save(s);
      this.time.delayedCall(600, () => this.showLevelUp(grown, () => this.eveningHint()));
    } else this.time.delayedCall(900, () => this.eveningHint());
    this.cameras.main.fadeIn(500, 0, 0, 0);
  }

  /** Picks the night's danger tier once tougher tiers are unlocked. */
  private chooseTier(title: string, start: (tier: number) => void): void {
    const s = this.registry.get('state') as GameState;
    const c = this.add.container(0, 0).setDepth(80);
    c.add(this.add.rectangle(0, 0, WIDTH, HEIGHT, 0x000000, 0.55).setOrigin(0).setInteractive());
    const w = 560, h = 160 + TIERS.length * 96, x = (WIDTH - w) / 2, y = (HEIGHT - h) / 2;
    c.add(this.add.image(x - PANEL_PAD, y - PANEL_PAD, parchmentPanel(this, w, h)).setOrigin(0).setScale(1 / RES));
    c.add(head(this, WIDTH / 2, y + 44, title, 26, '#5a3610').setOrigin(0.5));
    c.add(txt(this, WIDTH / 2, y + 78, 'How dangerous a night do you want?', 17, INK_SOFT, { fontStyle: 'italic' }).setOrigin(0.5));
    TIERS.forEach((t, i) => {
      const by = y + 132 + i * 96;
      const open = i <= maxTier(s);
      const b = new Button(this, x + 130, by, {
        w: 200, h: 50, label: open ? t.name : `${t.name} (Lv ${t.level})`, size: open ? 18 : 14,
        variant: i === 2 ? 'red' : i === 1 ? 'green' : undefined, onClick: () => start(i),
      });
      b.setEnabled(open);
      c.add(b);
      c.add(txt(this, x + 250, by, t.blurb, 15, open ? INK : INK_FAINT, { fontStyle: 'italic', wordWrap: { width: w - 290 } }).setOrigin(0, 0.5));
    });
    c.add(new Button(this, WIDTH / 2, y + h - 36, { w: 160, h: 40, label: 'Back', size: 15, onClick: () => c.destroy() }));
  }

  /** "The shop grows!": what the new shop level(s) unlock. */
  /** One first-time tip per evening, for whatever has just opened up. */
  private eveningHint(): void {
    const s = this.registry.get('state') as GameState;
    const at = { x: 465, y: 230 };
    if (wantedOpen(s) && !hintSeen(s, 'wanted')) hint(this, s, 'wanted', { ...at, point: { x: 330, y: 628 } });
    else if (maxTier(s) > 0 && !hintSeen(s, 'tiers')) hint(this, s, 'tiers', { x: 320, y: 230, point: { x: 760, y: 358 } });
    else if (isFairNight(s) && unlocked(s, 'fair') && s.inventory.length && !hintSeen(s, 'fair')) hint(this, s, 'fair', { x: 320, y: 230, point: { x: 760, y: 478 } });
    else if (countMaterials(s.materials) > 0 && !hintSeen(s, 'workshop')) hint(this, s, 'workshop', { x: 320, y: 150, point: { x: 760, y: 224 } });
    else if ((s.requests.length || s.watch.standing >= 20) && !hintSeen(s, 'notice')) hint(this, s, 'notice', { ...at, point: { x: 330, y: 628 } });
  }

  private showLevelUp(levels: number[], then?: () => void): void {
    sfx('levelup');
    const c = this.add.container(0, 0).setDepth(80);
    c.add(this.add.rectangle(0, 0, WIDTH, HEIGHT, 0x000000, 0.55).setOrigin(0).setInteractive());
    const lines = levels.flatMap((l) => unlocksAt(l).map((u) => `•  ${u}`));
    const w = 520, h = 210 + lines.length * 30, x = (WIDTH - w) / 2, y = (HEIGHT - h) / 2;
    c.add(this.add.image(x - PANEL_PAD, y - PANEL_PAD, parchmentPanel(this, w, h)).setOrigin(0).setScale(1 / RES));
    c.add(head(this, WIDTH / 2, y + 48, 'The Shop Grows!', 30, '#5a3610').setOrigin(0.5));
    c.add(txt(this, WIDTH / 2, y + 86, `The Gilded Gear is now shop level ${levels[levels.length - 1]}.`, 19, INK_SOFT, { fontStyle: 'italic' }).setOrigin(0.5));
    if (lines.length) c.add(txt(this, x + 70, y + 118, `Unlocked:\n${lines.join('\n')}`, 19, INK, { lineSpacing: 6 }));
    c.add(new Button(this, WIDTH / 2, y + h - 44, { w: 200, h: 46, label: 'Splendid', size: 18, variant: 'green', onClick: () => { c.destroy(); then?.(); } }));
    c.setAlpha(0);
    this.tweens.add({ targets: c, alpha: 1, duration: 300 });
  }
}
