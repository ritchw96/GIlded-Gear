import Phaser from 'phaser';
import { playMusic } from '../audio/music';
import { RES, ensureTexture, radial } from '../art/canvas';
import { PANEL_PAD, parchmentPanel } from '../art/uiArt';
import { GUILD, OBJECTIVES, SEAL_STIPEND } from '../game/charter';
import { canPlus, RANKS, rankTitle } from '../game/legacy';
import { confirmPlus } from '../ui/plus';
import { load, newGame, type GameState } from '../game/state';
import { GOLD_TEXT, HEIGHT, INK, INK_FAINT, INK_SOFT, WIDTH } from '../theme';
import { Button } from '../ui/Button';
import { head, txt } from '../ui/text';
import { setupCamera } from './camera';

const PX = 110, PY = 84, PW = 1060, PH = 570;

/** The Guild Charter: seven seals to earn after the debt is paid. */
export class CharterScene extends Phaser.Scene {
  private page: 'seals' | 'ranks' | undefined;

  constructor() {
    super('Charter');
  }

  init(data: { page?: 'seals' | 'ranks' }): void {
    this.page = data?.page;
  }

  create(): void {
    playMusic('shop');
    const s = (this.registry.get('state') as GameState | undefined) ?? load() ?? newGame();
    setupCamera(this);
    this.add.rectangle(0, 0, WIDTH, HEIGHT, 0x0a0604, 0.6).setOrigin(0);
    this.add.image(PX - PANEL_PAD, PY - PANEL_PAD, parchmentPanel(this, PW, PH)).setOrigin(0).setScale(1 / RES);
    const ranks = s.charter.granted && this.page !== 'seals';
    head(this, WIDTH / 2, 44, ranks ? 'The Guild Ranks' : 'The Guild Charter', 32, GOLD_TEXT, {
      stroke: '#1a0e06', strokeThickness: 6, shadow: { offsetX: 0, offsetY: 2, color: '#000', blur: 6, fill: true },
    }).setOrigin(0.5);
    if (ranks) this.drawRanks(s);
    else this.drawSeals(s);

    this.add.existing(new Button(this, WIDTH / 2, HEIGHT - 30, {
      w: 260, h: 46, label: 'Back to the Ledger', size: 16, onClick: () => this.leave('Summary'),
    }));
    if (s.charter.granted) {
      this.add.existing(new Button(this, WIDTH / 2 - 300, HEIGHT - 30, {
        w: 220, h: 46, label: ranks ? 'View the Seals' : 'View the Ranks', size: 16, onClick: () => this.scene.restart({ page: ranks ? 'seals' : 'ranks' }),
      }));
    }
    if (canPlus(s)) {
      this.add.existing(new Button(this, WIDTH / 2 + 300, HEIGHT - 30, { w: 220, h: 46, label: 'New Game+', size: 16, onClick: () => confirmPlus(this, s) }));
    }
    this.cameras.main.fadeIn(400, 0, 0, 0);
  }

  private leave(to: string): void {
    this.cameras.main.fadeOut(300, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start(to));
  }

  private bar(x: number, y: number, w: number, frac: number, done: boolean): void {
    const g = this.add.graphics();
    g.fillStyle(0x6a4a18, 0.15).fillRoundedRect(x, y, w, 16, 6);
    g.fillStyle(done ? 0xc9a14a : 0x8aa86a, 1).fillRoundedRect(x, y, Math.max(8, w * Math.max(0, Math.min(1, frac))), 16, 6);
    g.lineStyle(1, 0x6a4a18, 0.5).strokeRoundedRect(x, y, w, 16, 6);
  }

  /** After the Charter: three ranks, the last of which ends the story. */
  private drawRanks(s: GameState): void {
    txt(this, WIDTH / 2, PY + 40, s.legacy.rank >= RANKS.length
      ? 'You hold the highest rank in the Guild. The shop is open as long as you like.'
      : `You are ${rankTitle(s) === 'Guildmaster' ? 'a Guildmaster' : `a ${rankTitle(s)}`}. Meet a rank\'s goals and the Guild names you at closing time, with a stipend.`,
    17, INK_SOFT, { fontStyle: 'italic' }).setOrigin(0.5);
    let y = PY + 76;
    RANKS.forEach((r, i) => {
      const earned = i < s.legacy.rank, now = i === s.legacy.rank;
      head(this, PX + 60, y, r.name, 21, earned ? '#7a4a10' : now ? INK : INK_FAINT);
      txt(this, PX + PW - 60, y + 4, earned ? '✔ Earned' : `Stipend ${r.stipend.toLocaleString('en-GB')}g`, 16, earned ? '#2f5e24' : INK_FAINT, { fontStyle: earned ? '600' : 'italic' }).setOrigin(1, 0);
      y += 36;
      for (const g of r.goals) {
        const [cur, need] = g.progress(s);
        const ok = earned || cur >= need;
        txt(this, PX + 80, y, `${ok ? '✔' : '·'}  ${g.label}`, 17, now || earned ? INK_SOFT : INK_FAINT);
        this.bar(PX + 560, y + 4, 260, ok ? 1 : cur / need, ok);
        txt(this, PX + PW - 60, y + 11, ok ? 'Done' : `${Math.min(cur, need).toLocaleString('en-GB')} / ${need.toLocaleString('en-GB')}`, 15, ok ? '#2f5e24' : INK_FAINT).setOrigin(1, 0.5);
        y += 32;
      }
      y += 22;
    });
  }

  private drawSeals(s: GameState): void {
    txt(this, WIDTH / 2, PY + 40, s.charter.granted
      ? `${GUILD} has granted The Gilded Gear its Charter. You are a Guildmaster.`
      : `${GUILD} will grant a Charter for seven seals. Each seal pays a ${SEAL_STIPEND}g stipend at closing time.`,
    17, INK_SOFT, { fontStyle: 'italic', align: 'center', wordWrap: { width: PW - 120 } }).setOrigin(0.5);

    const seal = (earned: boolean) => ensureTexture(this, `guild-seal-${earned}`, 64, 64, (c) => {
      c.fillStyle = earned ? radial(c, 28, 26, 30, [[0, '#f8d878'], [1, '#a8741c']]) : 'rgba(120,90,50,0.18)';
      c.beginPath();
      for (let i = 0; i <= 24; i++) {
        const a = (i / 24) * Math.PI * 2, r = 26 + (i % 2 ? 3 : 0);
        c.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
      }
      c.fill();
      c.strokeStyle = earned ? 'rgba(90,50,0,0.7)' : 'rgba(120,90,50,0.45)';
      c.lineWidth = 2;
      c.stroke();
      c.beginPath();
      c.arc(32, 32, 14, 0, Math.PI * 2);
      c.stroke();
    });

    const rowH = 64, top = PY + 92;
    OBJECTIVES.forEach((o, i) => {
      const y = top + i * rowH;
      const earned = s.charter.seals.includes(o.id);
      const [cur, need] = o.progress(s);
      const frac = Math.max(0, Math.min(1, cur / need));
      this.add.image(PX + 70, y + 22, seal(earned)).setScale(1 / RES);
      head(this, PX + 110, y + 8, o.name, 19, earned ? '#7a4a10' : INK);
      txt(this, PX + 110, y + 34, o.desc, 16, INK_SOFT, { fontStyle: 'italic' });
      const bx = PX + 560, bw = 300;
      this.bar(bx, y + 14, bw, frac, earned);
      const show = (n: number) => (need >= 1000 ? `${Math.min(n, need).toLocaleString('en-GB')}g` : `${Math.min(n, need)}`);
      txt(this, PX + PW - 60, y + 22, earned ? 'Sealed' : `${show(cur)} / ${need >= 1000 ? `${need.toLocaleString('en-GB')}g` : need}`,
        16, earned ? '#2f5e24' : INK_FAINT, { fontStyle: earned ? '600' : 'italic' }).setOrigin(1, 0.5);
      if (i < OBJECTIVES.length - 1) this.add.graphics().lineStyle(1, 0x8a6a40, 0.2).lineBetween(PX + 40, y + rowH - 6, PX + PW - 40, y + rowH - 6);
    });
  }
}
