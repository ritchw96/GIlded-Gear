import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { playMusic } from '../audio/music';
import { RES } from '../art/canvas';
import { PANEL_PAD, parchmentPanel } from '../art/uiArt';
import { MATERIALS, MATERIAL_ORDER, addMaterials, type MaterialBag } from '../game/materials';
import { load, newGame, save, startNextDay, type GameState } from '../game/state';
import { gainXp, XP } from '../game/progression';
import { BOSS_NAME, RAID_LENGTH } from '../raid/RaidWorld';
import { upgradeText, upgradeTitle, type Upgrade } from '../raid/weapons';
import { GOLD_TEXT, HEIGHT, INK, INK_SOFT, WIDTH } from '../theme';
import { Button } from '../ui/Button';
import { floatText, head, txt } from '../ui/text';
import { world } from '../world';
import { PAD, padMove } from '../ui/pad';
import { setupCamera } from './camera';

const SHADOW = { offsetX: 0, offsetY: 2, color: '#000', blur: 4, fill: true };

/** Raid Mode HUD, controls, level-up choices and results, over the 3D arena. */
export class RaidScene extends Phaser.Scene {
  private state!: GameState;
  private hpBar!: Phaser.GameObjects.Graphics;
  private hpText!: Phaser.GameObjects.Text;
  private xpBar!: Phaser.GameObjects.Graphics;
  private lvText!: Phaser.GameObjects.Text;
  private timer!: Phaser.GameObjects.Text;
  private killText!: Phaser.GameObjects.Text;
  private lootTexts = new Map<string, Phaser.GameObjects.Text>();
  private bossBar?: Phaser.GameObjects.Container;
  private bossFill?: Phaser.GameObjects.Graphics;
  private modal?: Phaser.GameObjects.Container;
  private stick?: { id: number; ox: number; oy: number; g: Phaser.GameObjects.Graphics };
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private choices: Upgrade[] = [];
  private over = false;

  constructor() {
    super('Raid');
  }

  private tier = 0;

  init(data: { tier?: number }): void {
    this.tier = data?.tier ?? 0;
  }

  create(): void {
    playMusic('raid');
    this.state = (this.registry.get('state') as GameState | undefined) ?? load() ?? newGame();
    this.registry.set('state', this.state);
    this.over = false;
    this.modal = this.bossBar = this.stick = undefined;
    this.lootTexts.clear();
    setupCamera(this);
    this.buildHud();
    this.bindControls();

    world().raid.start(this.state.player.look, {
      levelUp: (c) => {
        sfx('levelup');
        this.showLevelUp(c);
      },
      hp: (cur, max, hurt) => this.drawHp(cur, max, hurt),
      xp: (cur, need, level) => this.drawXp(cur, need, level),
      loot: (bag) => this.drawLoot(bag),
      kills: (n) => this.killText.setText(`${n}`),
      time: (t) => this.drawTime(t),
      boss: (frac) => this.drawBoss(frac),
      end: (victory) => this.showResults(victory),
    }, this.state.gear, this.tier);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => world().raid.stop());
    this.showIntro();
    this.cameras.main.fadeIn(600, 0, 0, 0);
  }

  // ------------------------------------------------------------------ HUD

  private buildHud(): void {
    const frame = (x: number, y: number, w: number, h: number) => {
      const g = this.add.graphics();
      g.fillStyle(0x000000, 0.45).fillRoundedRect(x - 3, y - 3, w + 6, h + 6, 7);
      g.lineStyle(2, 0xc9a14a, 1).strokeRoundedRect(x - 3, y - 3, w + 6, h + 6, 7);
      return g;
    };
    frame(24, 24, 300, 20);
    this.hpBar = this.add.graphics();
    this.hpText = txt(this, 174, 34, '', 15, '#fff4e0', { fontStyle: '600', shadow: SHADOW }).setOrigin(0.5);
    head(this, 24, 52, 'Health', 13, '#e8d0a8', { shadow: SHADOW });

    frame(24, 690, WIDTH - 48, 12);
    this.xpBar = this.add.graphics();
    this.lvText = head(this, 24, 664, '', 18, GOLD_TEXT, { shadow: SHADOW });

    this.timer = txt(this, WIDTH / 2, 34, '', 32, '#fff0d0', { fontStyle: '600', shadow: SHADOW }).setOrigin(0.5);
    txt(this, WIDTH / 2, 62, 'until the boss', 14, '#e8d0a8', { fontStyle: 'italic', shadow: SHADOW }).setOrigin(0.5).setName('timerSub');

    // Loot and kills, top right
    const lx = WIDTH - 210;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.4).fillRoundedRect(lx - 14, 14, 200, 30 + MATERIAL_ORDER.length * 24, 10);
    g.lineStyle(1.5, 0xc9a14a, 0.8).strokeRoundedRect(lx - 14, 14, 200, 30 + MATERIAL_ORDER.length * 24, 10);
    txt(this, lx, 22, 'Kills', 15, '#e8d0a8', { fontStyle: 'italic' });
    this.killText = txt(this, lx + 172, 22, '0', 16, '#fff0d0', { fontStyle: '600' }).setOrigin(1, 0);
    MATERIAL_ORDER.forEach((id, i) => {
      const y = 56 + i * 24;
      const d = this.add.graphics({ x: lx + 6, y });
      d.fillStyle(MATERIALS[id].color, 1).fillTriangle(0, -7, 6, 0, 0, 7).fillTriangle(0, -7, -6, 0, 0, 7);
      txt(this, lx + 20, y, MATERIALS[id].name, 14, '#e8d8b8').setOrigin(0, 0.5);
      this.lootTexts.set(id, txt(this, lx + 172, y, '0', 15, '#fff0d0', { fontStyle: '600' }).setOrigin(1, 0.5));
    });

    this.add.existing(new Button(this, WIDTH - 60, HEIGHT - 50, { w: 90, h: 38, label: 'Pause', size: 14, onClick: () => this.pause() }));
  }

  private drawHp(cur: number, max: number, hurt: boolean): void {
    const g = this.hpBar;
    g.clear();
    g.fillStyle(0x3a0c0c, 1).fillRoundedRect(24, 24, 300, 20, 5);
    g.fillStyle(cur / max > 0.3 ? 0xd8483a : 0xff7a3a, 1).fillRoundedRect(24, 24, Math.max(6, (300 * cur) / max), 20, 5);
    g.fillStyle(0xffffff, 0.2).fillRoundedRect(26, 26, Math.max(4, (296 * cur) / max), 6, 3);
    this.hpText.setText(`${Math.ceil(cur)} / ${max}`);
    if (hurt) {
      sfx('hurt');
      this.cameras.main.shake(120, 0.004);
    }
  }

  private drawXp(cur: number, need: number, level: number): void {
    const g = this.xpBar;
    const w = WIDTH - 48;
    g.clear();
    g.fillStyle(0x0a1a24, 1).fillRoundedRect(24, 690, w, 12, 4);
    g.fillStyle(0x6fe0ff, 1).fillRoundedRect(24, 690, Math.max(4, (w * cur) / need), 12, 4);
    this.lvText.setText(`Level ${level}`);
  }

  private drawLoot(bag: MaterialBag): void {
    for (const id of MATERIAL_ORDER) this.lootTexts.get(id)?.setText(String(bag[id] ?? 0));
  }

  private drawTime(t: number): void {
    const left = Math.max(0, RAID_LENGTH - t);
    if (left > 0) {
      this.timer.setText(`${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`);
    } else if (this.timer.text !== 'BOSS') {
      this.timer.setText('');
      (this.children.getByName('timerSub') as Phaser.GameObjects.Text).setText('');
    }
  }

  private drawBoss(frac: number): void {
    if (!this.bossBar) {
      sfx('boss');
      const w = 560;
      this.bossBar = this.add.container(WIDTH / 2, 40);
      const g = this.add.graphics();
      g.fillStyle(0x000000, 0.55).fillRoundedRect(-w / 2 - 4, -12, w + 8, 28, 8);
      g.lineStyle(2, 0xc9a14a, 1).strokeRoundedRect(-w / 2 - 4, -12, w + 8, 28, 8);
      this.bossFill = this.add.graphics();
      this.bossBar.add([g, this.bossFill, head(this, 0, 30, BOSS_NAME, 18, '#ffb080', { stroke: '#1a0806', strokeThickness: 5 }).setOrigin(0.5)]);
      floatText(this, WIDTH / 2, 280, `${BOSS_NAME} approaches!`, '#ff9a6a', 34);
      this.cameras.main.shake(500, 0.006);
    }
    const w = 560;
    this.bossFill!.clear().fillStyle(0xc83a28, 1).fillRoundedRect(-w / 2, -8, Math.max(0, w * frac), 20, 6);
  }

  // ------------------------------------------------------------------ controls

  private bindControls(): void {
    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,ONE,TWO,THREE,ESC,P') as Record<string, Phaser.Input.Keyboard.Key>;
    kb.on('keydown-ONE', () => this.pick(0));
    kb.on('keydown-TWO', () => this.pick(1));
    kb.on('keydown-THREE', () => this.pick(2));
    kb.on('keydown-ESC', () => this.pause());
    kb.on('keydown-P', () => this.pause());

    // The stick moves you; menus are only navigated while a panel is open.
    this.data.set('nav', 'modal');
    const onPad = (b: number) => { if (b === PAD.START) this.pause(); };
    this.game.events.on('pad', onPad);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.game.events.off('pad', onPad));

    this.input.addPointer(1);
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length || this.modal || this.stick) return;
      const g = this.add.graphics().setDepth(60);
      g.fillStyle(0xffffff, 0.08).fillCircle(0, 0, 60).lineStyle(3, 0xd8a845, 0.6).strokeCircle(0, 0, 60);
      g.setPosition(p.worldX, p.worldY);
      this.stick = { id: p.id, ox: p.worldX, oy: p.worldY, g };
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (this.stick?.id === p.id) {
        this.stick.g.destroy();
        this.stick = undefined;
      }
    });
  }

  update(): void {
    if (!world().raid.active) return;
    let x = 0, y = 0;
    const k = this.keys;
    if (k.A.isDown || k.LEFT.isDown) x -= 1;
    if (k.D.isDown || k.RIGHT.isDown) x += 1;
    if (k.W.isDown || k.UP.isDown) y += 1;
    if (k.S.isDown || k.DOWN.isDown) y -= 1;
    const m = padMove();
    if (m.x || m.y) ({ x, y } = m);
    if (this.stick) {
      const p = this.input.manager.pointers.find((q) => q.id === this.stick!.id);
      if (p) {
        const dx = p.worldX - this.stick.ox, dy = p.worldY - this.stick.oy;
        const d = Math.hypot(dx, dy);
        const m = Math.min(1, d / 60);
        if (d > 6) {
          x = (dx / d) * m;
          y = (-dy / d) * m;
        }
        this.stick.g.clear().fillStyle(0xffffff, 0.08).fillCircle(0, 0, 60).lineStyle(3, 0xd8a845, 0.6).strokeCircle(0, 0, 60);
        this.stick.g.fillStyle(0xd8a845, 0.8).fillCircle((dx / (d || 1)) * Math.min(d, 60), (dy / (d || 1)) * Math.min(d, 60), 22);
      }
    }
    world().raid.setInput(x, y);
  }

  // ------------------------------------------------------------------ modals

  private openModal(build: (c: Phaser.GameObjects.Container) => void): void {
    this.modal?.destroy();
    const c = this.add.container(0, 0).setDepth(80);
    c.add(this.add.rectangle(0, 0, WIDTH, HEIGHT, 0x05030a, 0.6).setOrigin(0).setInteractive());
    build(c);
    c.setAlpha(0);
    this.tweens.add({ targets: c, alpha: 1, duration: 200 });
    this.modal = c;
  }

  private closeModal(): void {
    this.modal?.destroy();
    this.modal = undefined;
  }

  private showIntro(): void {
    const t = head(this, WIDTH / 2, 250, 'The Foundry Ruins', 40, GOLD_TEXT, { stroke: '#1a0e06', strokeThickness: 8, shadow: SHADOW }).setOrigin(0.5).setDepth(70);
    const s = txt(this, WIDTH / 2, 300, 'Survive the horde. Collect what they drop. Something big comes at the end.', 20, '#f0e2c0', { fontStyle: 'italic', shadow: SHADOW }).setOrigin(0.5).setDepth(70);
    const h = txt(this, WIDTH / 2, 335, 'Move with WASD, the arrow keys or a stick, or drag anywhere on a touch screen. Weapons fire on their own.', 16, '#d8c49a', { shadow: SHADOW }).setOrigin(0.5).setDepth(70);
    this.tweens.add({ targets: [t, s, h], alpha: 0, delay: 3800, duration: 800, onComplete: () => [t, s, h].forEach((o) => o.destroy()) });
  }

  private showLevelUp(choices: Upgrade[]): void {
    this.choices = choices;
    if (this.stick) {
      this.stick.g.destroy();
      this.stick = undefined;
    }
    this.openModal((c) => {
      c.add(head(this, WIDTH / 2, 150, 'Level Up!', 40, GOLD_TEXT, { stroke: '#1a0e06', strokeThickness: 8, shadow: SHADOW }).setOrigin(0.5));
      c.add(txt(this, WIDTH / 2, 196, 'Choose an upgrade', 18, '#f0e2c0', { fontStyle: 'italic', shadow: SHADOW }).setOrigin(0.5));
      const w = 320, h = 300;
      choices.forEach((u, i) => {
        const x = WIDTH / 2 + (i - 1) * 360, y = 390;
        const card = this.add.container(x, y);
        card.add(this.add.image(-w / 2 - PANEL_PAD, -h / 2 - PANEL_PAD, parchmentPanel(this, w, h)).setOrigin(0).setScale(1 / RES));
        const tag = u.kind === 'weapon' ? (u.level === 1 ? 'NEW WEAPON' : 'WEAPON UPGRADE') : u.kind === 'passive' ? 'GEAR' : 'REST';
        card.add(head(this, 0, -h / 2 + 40, tag, 12, '#8a5a14', { letterSpacing: 2 } as Phaser.Types.GameObjects.Text.TextStyle).setOrigin(0.5));
        card.add(head(this, 0, -h / 2 + 76, upgradeTitle(u), 22, INK, { align: 'center', wordWrap: { width: w - 60 } }).setOrigin(0.5));
        card.add(txt(this, 0, -10, upgradeText(u), 18, INK_SOFT, { align: 'center', wordWrap: { width: w - 70 } }).setOrigin(0.5, 0));
        if (u.kind !== 'heal') {
          const pips = this.add.graphics();
          for (let k = 0; k < 5; k++) {
            pips.fillStyle(k < u.level ? 0xd8a845 : 0xc8b490, 1).fillCircle(-48 + k * 24, h / 2 - 76, 7);
            pips.lineStyle(1.5, 0x6a4a18, 1).strokeCircle(-48 + k * 24, h / 2 - 76, 7);
          }
          card.add(pips);
        }
        card.add(txt(this, 0, h / 2 - 40, `Press ${i + 1} or tap`, 14, '#8a7458', { fontStyle: 'italic' }).setOrigin(0.5));
        const hit = this.add.zone(0, 0, w, h).setInteractive({ useHandCursor: true });
        hit.on('pointerover', () => card.setScale(1.04));
        hit.on('pointerout', () => card.setScale(1));
        hit.on('pointerup', () => this.pick(i));
        card.add(hit);
        c.add(card);
      });
    });
  }

  private pick(i: number): void {
    if (!this.modal || !this.choices[i]) return;
    const u = this.choices[i];
    this.choices = [];
    this.closeModal();
    world().raid.choose(u);
  }

  private pause(): void {
    if (this.modal || this.over) return;
    const raid = world().raid;
    raid.paused = true;
    this.openModal((c) => {
      c.add(head(this, WIDTH / 2, 230, 'Paused', 40, GOLD_TEXT, { stroke: '#1a0e06', strokeThickness: 8 }).setOrigin(0.5));
      c.add(this.add.existing(new Button(this, WIDTH / 2, 330, {
        w: 280, h: 56, label: 'Resume', size: 20, variant: 'green',
        onClick: () => {
          this.closeModal();
          raid.paused = false;
        },
      })));
      c.add(this.add.existing(new Button(this, WIDTH / 2, 405, {
        w: 280, h: 50, label: 'Retreat', size: 18, variant: 'red', onClick: () => this.showResults(false, true),
      })));
      c.add(txt(this, WIDTH / 2, 450, 'Retreating keeps half of what you have collected.', 16, '#e8d0a8', { fontStyle: 'italic' }).setOrigin(0.5));
    });
  }

  private showResults(victory: boolean, retreated = false): void {
    if (this.over) return;
    this.over = true;
    const raid = world().raid;
    raid.paused = true;
    sfx(victory ? 'fanfare' : 'defeat');
    const st = raid.stats;
    gainXp(this.state, XP.raid(victory));
    const fraction = victory ? 1 : 0.5;
    const kept = addMaterials({}, st.loot, fraction);
    this.openModal((c) => {
      const w = 600, h = 520, x = (WIDTH - w) / 2, y = (HEIGHT - h) / 2;
      c.add(this.add.image(x - PANEL_PAD, y - PANEL_PAD, parchmentPanel(this, w, h)).setOrigin(0).setScale(1 / RES));
      const title = victory ? 'Victory!' : retreated ? 'A Hasty Retreat' : 'Driven Back';
      c.add(head(this, WIDTH / 2, y + 54, title, 36, victory ? '#2f5e24' : '#8a2a18').setOrigin(0.5));
      const sub = victory ? `${BOSS_NAME} lies in pieces.` : 'You limp home with half of your haul.';
      c.add(txt(this, WIDTH / 2, y + 92, sub, 18, INK_SOFT, { fontStyle: 'italic' }).setOrigin(0.5));
      const mins = Math.floor(st.time / 60), secs = Math.floor(st.time % 60);
      const rows: [string, string][] = [['Survived', `${mins}:${String(secs).padStart(2, '0')}`], ['Level reached', `${st.level}`], ['Monsters felled', `${st.kills}`]];
      rows.forEach(([a, b], i) => {
        c.add(txt(this, x + 70, y + 130 + i * 32, a, 19, INK_SOFT));
        c.add(txt(this, x + w - 70, y + 130 + i * 32, b, 19, INK, { fontStyle: '600' }).setOrigin(1, 0));
      });
      c.add(head(this, WIDTH / 2, y + 245, 'Materials Brought Home', 15, '#7a4a18').setOrigin(0.5));
      const ids = MATERIAL_ORDER.filter((id) => (kept[id] ?? 0) > 0);
      if (!ids.length) c.add(txt(this, WIDTH / 2, y + 285, 'Nothing this time.', 18, INK_SOFT, { fontStyle: 'italic' }).setOrigin(0.5));
      ids.forEach((id, i) => {
        const ry = y + 280 + i * 30;
        const d = this.add.graphics({ x: x + 90, y: ry });
        d.fillStyle(MATERIALS[id].color, 1).fillTriangle(0, -8, 7, 0, 0, 8).fillTriangle(0, -8, -7, 0, 0, 8);
        d.lineStyle(1, 0x3a2410, 0.8).strokeTriangle(0, -8, 7, 0, 0, 8);
        c.add(d);
        c.add(txt(this, x + 110, ry, MATERIALS[id].name, 18, INK).setOrigin(0, 0.5));
        c.add(txt(this, x + w - 70, ry, `× ${kept[id]}`, 18, INK, { fontStyle: '600' }).setOrigin(1, 0.5));
      });
      c.add(this.add.existing(new Button(this, WIDTH / 2, y + h - 58, {
        w: 320, h: 56, label: 'Return to the Shop', size: 19, variant: 'green', onClick: () => this.finish(kept, victory),
      })));
    });
  }

  private finish(kept: MaterialBag, victory: boolean): void {
    const s = this.state;
    addMaterials(s.materials, kept);
    s.raids.fought++;
    if (victory) {
      s.raids.won++;
      if (this.tier > 0) s.stats.tierWins++;
    }
    startNextDay(s, { late: true });
    save(s);
    this.cameras.main.fadeOut(500, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      world().raid.stop();
      this.scene.start('Shop');
    });
  }
}
