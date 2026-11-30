import Phaser from 'phaser';
import { playMusic } from '../audio/music';
import { RES } from '../art/canvas';
import { PANEL_PAD, parchmentPanel } from '../art/uiArt';
import { ITEM_TYPES } from '../game/items';
import { shopLevel } from '../game/progression';
import { activeEvent, eventLabel, EVENTS } from '../game/events';
import { load, newGame, type GameState } from '../game/state';
import { matchingItem, NOTICE_STANDING, WANTED_LEVEL, WANTED_STANDING, wantedOpen } from '../game/watch';
import { GOLD_TEXT, HEIGHT, INK, INK_FAINT, INK_SOFT, RARITY, WIDTH } from '../theme';
import { Button } from '../ui/Button';
import { fitWidth, head, txt } from '../ui/text';
import { characterPortrait } from '../world/characters';
import { setupCamera } from './camera';

const PX = 60, PY = 80, PW = 1160, PH = 580;

/** The Notice Board: Watch standing, regulars' commissions and (late game) the Wanted board. */
export class NoticeScene extends Phaser.Scene {
  constructor() {
    super('Notices');
  }

  create(): void {
    playMusic('shop');
    const s = (this.registry.get('state') as GameState | undefined) ?? load() ?? newGame();
    setupCamera(this);
    this.add.rectangle(0, 0, WIDTH, HEIGHT, 0x0a0604, 0.6).setOrigin(0);
    this.add.image(PX - PANEL_PAD, PY - PANEL_PAD, parchmentPanel(this, PW, PH)).setOrigin(0).setScale(1 / RES);
    head(this, WIDTH / 2, 42, 'The Notice Board', 32, GOLD_TEXT, {
      stroke: '#1a0e06', strokeThickness: 6, shadow: { offsetX: 0, offsetY: 2, color: '#000', blur: 6, fill: true },
    }).setOrigin(0.5);

    // ---- left: the City Watch and commissions
    const lx = PX + 40, lw = 400;
    head(this, lx, PY + 40, 'The City Watch', 20, '#5a3610');
    const st = s.watch.standing;
    txt(this, lx, PY + 74, `Your standing: ${st} / 100`, 18, INK, { fontStyle: '600' });
    const g = this.add.graphics();
    g.fillStyle(0x6a4a18, 0.15).fillRoundedRect(lx, PY + 102, lw, 18, 6);
    g.fillStyle(0x3a5a8a, 1).fillRoundedRect(lx, PY + 102, Math.max(8, (lw * st) / 100), 18, 6);
    for (const [v, label] of [[NOTICE_STANDING, 'Notices'], [WANTED_STANDING, 'Wanted']] as const) {
      g.lineStyle(2, 0x2b1a0e, 0.8).lineBetween(lx + (lw * v) / 100, PY + 98, lx + (lw * v) / 100, PY + 124);
      txt(this, lx + (lw * v) / 100, PY + 128, label, 13, INK_FAINT, { fontStyle: 'italic' }).setOrigin(0.5, 0);
    }
    txt(this, lx, PY + 156, `Rewards claimed: ${s.watch.reports}.  Call the Watch on forgers, fences and pickpockets to raise ` +
      `your standing; a false accusation lowers it. At ${NOTICE_STANDING} the ledger flags stolen goods.`, 15, INK_SOFT, {
      fontStyle: 'italic', wordWrap: { width: lw },
    });

    const ev = activeEvent(s);
    if (ev) {
      head(this, lx, PY + 214, EVENTS[ev.id].name(ev), 17, '#7a1a10');
      txt(this, lx, PY + 238, `${EVENTS[ev.id].effect(ev)}. ${eventLabel(s).replace(/^.*\(/, '(')}`, 14, INK_SOFT, { fontStyle: 'italic', wordWrap: { width: lw } });
    }
    head(this, lx, PY + 272, 'Commissions', 20, '#5a3610');
    if (!s.requests.length) {
      txt(this, lx, PY + 306, 'No regulars are waiting on you. They drop by now and then with requests.', 16, INK_FAINT, { fontStyle: 'italic', wordWrap: { width: lw } });
    }
    s.requests.forEach((r, i) => {
      const y = PY + 306 + i * 88;
      const have = matchingItem(s, r);
      fitWidth(head(this, lx, y, `${RARITY[r.minRarity].mark} ${RARITY[r.minRarity].name}+ ${ITEM_TYPES[r.typeId].names[0]}`, 17, RARITY[r.minRarity].ink), lw);
      txt(this, lx, y + 26, `For ${r.name}, by the evening of day ${r.due}${r.due === s.day ? ' (today!)' : ''}.`, 16, INK_SOFT);
      txt(this, lx, y + 50, have ? `✔ You have one: ${have.name}. They'll call for it.` : 'Not on your shelves yet.', 15,
        have ? '#2f5e24' : INK_FAINT, { fontStyle: 'italic' });
    });

    // ---- right: the Wanted board
    const rx = PX + 480, rw = PW - 520;
    const div = this.add.graphics();
    div.lineStyle(2, 0x8a6a40, 0.35).lineBetween(PX + 460, PY + 30, PX + 460, PY + PH - 30);
    head(this, rx + rw / 2, PY + 40, 'Wanted', 26, '#7a1a10').setOrigin(0.5, 0);
    if (!wantedOpen(s)) {
      txt(this, rx + rw / 2, PY + 200, `The Watch shares its Wanted board with trusted shops only.\n\nNeeds Watch standing ${WANTED_STANDING} (you have ${st})` +
        ` and shop level ${WANTED_LEVEL} (you are level ${shopLevel(s)}).`, 18, INK_SOFT, {
        fontStyle: 'italic', align: 'center', wordWrap: { width: rw - 60 },
      }).setOrigin(0.5, 0);
    } else {
      txt(this, rx + rw / 2, PY + 78, `Master thieves come in disguised as sellers. Know them by their look, then Call the Watch. Wave ${s.wanted.wave}.`,
        15, INK_SOFT, { fontStyle: 'italic', align: 'center', wordWrap: { width: rw - 40 } }).setOrigin(0.5, 0);
      const cw = (rw - 40) / 3;
      s.wanted.thieves.forEach((t, i) => {
        const cx = rx + 20 + cw * i + cw / 2, cy = PY + 130;
        const poster = this.add.graphics();
        poster.fillStyle(0xe8d8b0, 1).fillRoundedRect(cx - cw / 2 + 8, cy, cw - 16, 400, 6);
        poster.lineStyle(2, 0x6a4a28, 0.8).strokeRoundedRect(cx - cw / 2 + 8, cy, cw - 16, 400, 6);
        head(this, cx, cy + 14, 'WANTED', 22, '#7a1a10').setOrigin(0.5, 0);
        const key = `wanted-${t.id}`;
        if (!this.textures.exists(key)) {
          this.textures.addCanvas(key, characterPortrait(t.look));
          this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
        }
        const img = this.add.image(cx, cy + 128, key).setOrigin(0.5).setScale(2);
        if (t.caught) img.setTint(0x888888);
        fitWidth(head(this, cx, cy + 210, t.alias, 16, INK).setOrigin(0.5, 0), cw - 30);
        txt(this, cx, cy + 234, `(${t.name})`, 14, INK_FAINT, { fontStyle: 'italic' }).setOrigin(0.5, 0);
        txt(this, cx, cy + 260, t.tells, 14, INK_SOFT, { align: 'center', wordWrap: { width: cw - 36 } }).setOrigin(0.5, 0);
        head(this, cx, cy + 350, t.caught ? 'CAUGHT' : `${t.bounty}g`, t.caught ? 22 : 20, t.caught ? '#2f5e24' : '#5a3610').setOrigin(0.5, 0);
        if (t.caught) {
          const x = this.add.graphics();
          x.lineStyle(6, 0x9a2a18, 0.7).lineBetween(cx - 50, cy + 70, cx + 50, cy + 190).lineBetween(cx + 50, cy + 70, cx - 50, cy + 190);
        }
      });
    }

    this.add.existing(new Button(this, WIDTH / 2, HEIGHT - 30, {
      w: 260, h: 46, label: 'Back to the Ledger', size: 16,
      onClick: () => {
        this.cameras.main.fadeOut(300, 0, 0, 0);
        this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('Summary'));
      },
    }));
    this.cameras.main.fadeIn(400, 0, 0, 0);
  }
}
