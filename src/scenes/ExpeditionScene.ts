import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { playMusic } from '../audio/music';
import * as THREE from 'three';
import { RES } from '../art/canvas';
import { createItemView } from '../art/itemArt';
import { PANEL_PAD, parchmentPanel } from '../art/uiArt';
import {
  DEPTHS, KIT, ROOMS_PER_DEPTH, ROOM_INFO, WARDEN, addBag, bagText, foeDrops, kitLevel, lootItem, makeFoe, newRun, resolveTurn, rollRoom,
  salvageFor, type Action, type Foe, type Room, type Run,
} from '../game/expedition';
import { estimateValue, type Item } from '../game/items';
import { addMaterials, type MaterialBag } from '../game/materials';
import { chance, pick, randInt } from '../game/rng';
import { load, newGame, save, startNextDay, type GameState } from '../game/state';
import { gainXp, XP } from '../game/progression';
import { shelfCapacity } from '../game/upgrades';
import { GOLD_TEXT, HEIGHT, INK, INK_FAINT, INK_SOFT, RARITY, rarityTag, WIDTH } from '../theme';
import { Button } from '../ui/Button';
import { fitWidth, floatText, head, txt } from '../ui/text';
import { world } from '../world';
import { setupCamera } from './camera';

const SHADOW = { offsetX: 0, offsetY: 2, color: '#000', blur: 4, fill: true };
const LOCK_X = 400, LOCK_Y = 270;
const PANEL = { x: 250, y: 548, w: 780, h: 150 };

interface Choice {
  label: string;
  onClick: () => void;
  variant?: 'brass' | 'green' | 'red';
  enabled?: boolean;
}

/** Expedition Mode: delve the Undercroft room by room for relics and materials. */
export class ExpeditionScene extends Phaser.Scene {
  private state!: GameState;
  private run!: Run;
  private hpBar!: Phaser.GameObjects.Graphics;
  private hpText!: Phaser.GameObjects.Text;
  private statText!: Phaser.GameObjects.Text;
  private depthText!: Phaser.GameObjects.Text;
  private roomText!: Phaser.GameObjects.Text;
  private satchel!: Phaser.GameObjects.Container;
  private matText!: Phaser.GameObjects.Text;
  private panel?: Phaser.GameObjects.Container;
  private modal?: Phaser.GameObjects.Container;
  private floaters: { obj: Phaser.GameObjects.Container; at: () => THREE.Vector3 }[] = [];
  private foe?: Foe;
  private foeBar?: Phaser.GameObjects.Container;
  private foeFill?: Phaser.GameObjects.Graphics;
  private lock?: {
    g: Phaser.GameObjects.Graphics; angle: number; speed: number; zone: number; width: number; pins: number; need: number;
    pinText: Phaser.GameObjects.Text; done: (ok: boolean) => void;
  };
  private busy = false;
  private over = false;

  constructor() {
    super('Expedition');
  }

  private tier = 0;

  init(data: { tier?: number }): void {
    this.tier = data?.tier ?? 0;
  }

  create(): void {
    playMusic('delve');
    this.state = (this.registry.get('state') as GameState | undefined) ?? load() ?? newGame();
    this.registry.set('state', this.state);
    this.run = newRun(this.state);
    this.run.tier = this.tier;
    this.panel = this.modal = this.foe = this.foeBar = this.lock = undefined;
    this.floaters = [];
    this.busy = this.over = false;
    setupCamera(this);
    const w = world().delve;
    w.start(this.state.player.look);
    w.setDepth(0);
    w.setDoorsLit(false);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => world().delve.stop());
    this.buildHud();
    this.input.keyboard?.on('keydown-SPACE', () => this.setPin());
    this.showIntro();
    this.cameras.main.fadeIn(600, 0, 0, 0);
  }

  update(_t: number, dtMs: number): void {
    const w = world().delve;
    for (const f of this.floaters) {
      const p = w.project(f.at());
      f.obj.setPosition(p.x * WIDTH, p.y * HEIGHT);
    }
    const L = this.lock;
    if (L) {
      L.angle = (L.angle + L.speed * (dtMs / 1000)) % 360;
      this.drawLock();
    }
  }

  // ------------------------------------------------------------------ HUD

  private buildHud(): void {
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.45).fillRoundedRect(21, 21, 306, 26, 7);
    g.lineStyle(2, 0xc9a14a, 1).strokeRoundedRect(21, 21, 306, 26, 7);
    this.hpBar = this.add.graphics();
    this.hpText = txt(this, 174, 34, '', 15, '#fff4e0', { fontStyle: '600', shadow: SHADOW }).setOrigin(0.5);
    this.statText = txt(this, 24, 54, '', 15, '#e8d0a8', { shadow: SHADOW });

    this.depthText = head(this, WIDTH / 2, 30, '', 22, GOLD_TEXT, { shadow: SHADOW, stroke: '#1a0e06', strokeThickness: 4 }).setOrigin(0.5);
    this.roomText = txt(this, WIDTH / 2, 58, '', 15, '#e8d0a8', { fontStyle: 'italic', shadow: SHADOW }).setOrigin(0.5);

    const sx = WIDTH - 330;
    const sg = this.add.graphics();
    sg.fillStyle(0x000000, 0.42).fillRoundedRect(sx, 14, 314, 104, 10);
    sg.lineStyle(1.5, 0xc9a14a, 0.8).strokeRoundedRect(sx, 14, 314, 104, 10);
    txt(this, sx + 12, 20, 'Satchel', 14, '#e8d0a8', { fontStyle: 'italic' });
    this.satchel = this.add.container(sx + 12, 40);
    this.matText = txt(this, sx + 12, 94, '', 13, '#e8d8b8', { wordWrap: { width: 290 } });
    this.refreshHud();
  }

  private refreshHud(): void {
    const r = this.run;
    const g = this.hpBar;
    g.clear();
    g.fillStyle(0x3a0c0c, 1).fillRoundedRect(24, 24, 300, 20, 5);
    g.fillStyle(r.hp / r.maxHp > 0.3 ? 0xd8483a : 0xff7a3a, 1).fillRoundedRect(24, 24, Math.max(6, (300 * r.hp) / r.maxHp), 20, 5);
    g.fillStyle(0xffffff, 0.2).fillRoundedRect(26, 26, Math.max(4, (296 * r.hp) / r.maxHp), 6, 3);
    this.hpText.setText(`${r.hp} / ${r.maxHp}`);
    this.statText.setText(`Attack ${r.atk}   ·   Picks ${r.picks}   ·   Tonics ${r.tonics}   ·   ${r.gold}g`);
    this.depthText.setText(DEPTHS[r.depth].name);
    this.roomText.setText(r.room === 0 ? `Depth ${r.depth + 1} of ${DEPTHS.length}` : `Depth ${r.depth + 1} · Room ${Math.min(r.room, ROOMS_PER_DEPTH)} of ${ROOMS_PER_DEPTH}`);
    this.satchel.removeAll(true);
    for (let i = 0; i < r.satchelMax; i++) {
      const x = i * 48;
      const slot = this.add.graphics();
      slot.fillStyle(0xffffff, 0.06).fillRoundedRect(x, 0, 42, 42, 6).lineStyle(1, 0xc9a14a, 0.5).strokeRoundedRect(x, 0, 42, 42, 6);
      this.satchel.add(slot);
      const it = r.satchel[i];
      if (it) {
        const v = createItemView(this, it, 0.24);
        v.setPosition(x + 21, 21);
        this.satchel.add(v);
      }
    }
    this.matText.setText(bagText(r.mats) || 'No materials yet');
  }

  // ------------------------------------------------------------------ panels

  /** The parchment panel at the bottom: a title, some text, and a row of choices. */
  private showPanel(title: string, body: string, choices: Choice[]): void {
    this.panel?.destroy();
    const { x, y, w, h } = PANEL;
    const c = this.add.container(0, 0).setDepth(20);
    c.add(this.add.image(x - PANEL_PAD, y - PANEL_PAD, parchmentPanel(this, w, h)).setOrigin(0).setScale(1 / RES));
    c.add(fitWidth(head(this, x + 40, y + 18, title, 20, '#5a3610'), w - 80));
    c.add(txt(this, x + 40, y + 46, body, 16, INK_SOFT, { wordWrap: { width: w - 80 } }));
    const bw = Math.min(200, (w - 40) / choices.length - 10);
    choices.forEach((ch, i) => {
      const bx = x + w / 2 + (i - (choices.length - 1) / 2) * (bw + 10);
      const b = new Button(this, bx, y + h - 30, { w: bw, h: 42, label: ch.label, size: 15, variant: ch.variant, onClick: () => {
        if (this.busy) return;
        ch.onClick();
      } });
      b.setEnabled(ch.enabled ?? true);
      c.add(b);
    });
    c.setAlpha(0);
    this.tweens.add({ targets: c, alpha: 1, duration: 200 });
    this.panel = c;
  }

  private hidePanel(): void {
    this.panel?.destroy();
    this.panel = undefined;
  }

  private floatAt(where: 'player' | 'prop', s: string, color: string, size = 24): void {
    const p = world().delve.project(world().delve.anchor(where));
    floatText(this, p.x * WIDTH, p.y * HEIGHT - 10, s, color, size);
  }

  private clearFloaters(): void {
    for (const f of this.floaters) f.obj.destroy();
    this.floaters = [];
    this.foeBar = this.foeFill = undefined;
  }

  // ------------------------------------------------------------------ flow

  private showIntro(): void {
    const s = this.state;
    const kit = KIT.map((k) => `${k.name}: ${k.effect(kitLevel(s, k.id))}`).join('\n');
    this.openModal((c) => {
      const w = 640, h = 470, x = (WIDTH - w) / 2, y = (HEIGHT - h) / 2;
      c.add(this.add.image(x - PANEL_PAD, y - PANEL_PAD, parchmentPanel(this, w, h)).setOrigin(0).setScale(1 / RES));
      c.add(head(this, WIDTH / 2, y + 46, 'The Undercroft', 30, '#5a3610').setOrigin(0.5));
      c.add(txt(this, WIDTH / 2, y + 80, 'Beneath the city lie cellars, catacombs and a drowned foundry, full of lost relics.', 16, INK_SOFT, {
        fontStyle: 'italic', align: 'center', wordWrap: { width: w - 80 },
      }).setOrigin(0.5, 0));
      c.add(txt(this, x + 50, y + 130, 'Your kit', 15, '#8a5a14', { fontStyle: '600' }));
      c.add(txt(this, x + 50, y + 154, kit, 15, INK, { lineSpacing: 4 }));
      c.add(txt(this, WIDTH / 2, y + h - 116, 'Pick a passage in each room. Head home whenever you like and keep everything;\nfall in battle and you keep only one relic and half your materials.', 14, INK_FAINT, {
        fontStyle: 'italic', align: 'center',
      }).setOrigin(0.5, 0));
      c.add(new Button(this, WIDTH / 2 - 130, y + h - 44, { w: 220, h: 50, label: 'Descend', size: 18, variant: 'green', onClick: () => {
        this.closeModal();
        this.enterRoom(null);
      } }));
      c.add(new Button(this, WIDTH / 2 + 130, y + h - 44, { w: 220, h: 50, label: 'Not Tonight', size: 16, onClick: () => this.leave(false) }));
    });
  }

  /** Walks into a room (null = an empty landing) and resolves it on arrival. */
  private enterRoom(room: Room | null, relic?: Item): void {
    this.hidePanel();
    this.clearFloaters();
    this.busy = true;
    this.refreshHud();
    world().delve.setDoorsLit(false);
    world().delve.enterRoom(room, () => {
      this.busy = false;
      if (!room) this.showDoors();
      else this.resolveRoom(room, relic);
    }, relic);
  }

  private showDoors(): void {
    const r = this.run;
    this.clearFloaters();
    if (r.room >= ROOMS_PER_DEPTH) {
      const last = r.depth >= DEPTHS.length - 1;
      const room: Room = last ? { kind: 'warden', seen: true, monster: 'behemoth' } : { kind: 'stairs', seen: true };
      this.showPanel(last ? 'The Vault Door' : 'The Passage Ends', last
        ? `A great bronze door, and behind it something vast and ticking. ${WARDEN} guards the deepest treasures.`
        : 'The passage ends at a stairway leading further down.', [
        { label: last ? 'Open the Door' : 'Go On', variant: last ? 'red' : 'green', onClick: () => this.walkDoor(0, room) },
        { label: 'Head Home', onClick: () => this.finish('home') },
      ]);
      return;
    }
    const rooms = [rollRoom(r.depth, r.lantern), rollRoom(r.depth, r.lantern)];
    world().delve.setDoorsLit(true);
    rooms.forEach((room, i) => {
      const c = this.add.container(0, 0).setDepth(15);
      const info = ROOM_INFO[room.kind];
      const label = room.seen ? info.name : 'Unknown';
      const g = this.add.graphics();
      g.fillStyle(0x0a0608, 0.75).fillRoundedRect(-80, -44, 160, 62, 10);
      g.lineStyle(2, room.seen ? 0xd8a845 : 0x7a6a5a, 1).strokeRoundedRect(-80, -44, 160, 62, 10);
      c.add(g);
      c.add(txt(this, 0, -28, room.seen ? info.icon : '?', 22, room.seen ? '#ffd890' : '#b0a090', { fontStyle: '700' }).setOrigin(0.5));
      c.add(head(this, 0, 2, label, 14, room.seen ? '#fff0d0' : '#c8b8a0').setOrigin(0.5));
      c.setSize(160, 62);
      c.setInteractive(new Phaser.Geom.Rectangle(-80, -44, 160, 62), Phaser.Geom.Rectangle.Contains);
      c.on('pointerup', () => !this.busy && this.walkDoor(i, rooms[i]));
      this.floaters.push({ obj: c, at: () => world().delve.anchor(i ? 'door1' : 'door0') });
    });
    this.showPanel('Two Passages', r.room === 0 && r.roomsCleared === 0
      ? 'Your lantern throws light down two passages. Where it reaches, you can see what waits.'
      : 'The way forks again. Choose a passage, or head home with what you have.', [
      { label: 'Left Passage', onClick: () => this.walkDoor(0, rooms[0]) },
      { label: 'Right Passage', onClick: () => this.walkDoor(1, rooms[1]) },
      { label: 'Head Home', variant: 'red', onClick: () => this.finish('home') },
    ]);
  }

  private walkDoor(i: number, room: Room): void {
    if (this.busy) return;
    this.busy = true;
    this.hidePanel();
    this.clearFloaters();
    world().delve.walkToDoor(i, () => {
      this.cameras.main.fadeOut(250, 0, 0, 0);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        if (room.kind !== 'stairs') this.run.room++;
        const relic = room.kind === 'relic' ? lootItem(this.run.depth + this.run.tier, this.run.blessed ? 2 : 1) : undefined;
        this.enterRoom(room, relic);
        this.cameras.main.fadeIn(300, 0, 0, 0);
      });
    });
  }

  private onward(): void {
    this.run.roomsCleared++;
    this.refreshHud();
    this.showDoors();
  }

  private resolveRoom(room: Room, relic?: Item): void {
    const r = this.run;
    const d = r.depth;
    switch (room.kind) {
      case 'monster':
      case 'warden':
        this.startCombat(room);
        break;
      case 'chest':
        this.showPanel('A Locked Chest', `An iron-bound chest, its lock green with age.${r.blessed ? ' The shrine\'s blessing tingles in your fingers.' : ''}`, [
          { label: `Pick the Lock (${r.picks})`, variant: 'green', enabled: r.picks > 0, onClick: () => this.pickChest(3) },
          { label: 'Smash It Open', onClick: () => this.openChest(true) },
          { label: 'Leave It', onClick: () => this.onward() },
        ]);
        break;
      case 'trap': {
        const dmg = Math.round((10 + 6 * d) * (1 - 0.15 * r.lantern));
        if (!room.seen && chance(0.5 - 0.1 * r.lantern)) {
          world().delve.springTrap();
          sfx('trap');
          this.hurt(dmg, 'Spikes!');
          this.showPanel('A Trapped Hall', `Click. Spikes burst from the floor before you can react. You take ${dmg} damage.`, [{ label: 'Onward', onClick: () => this.afterHurt() }]);
          break;
        }
        this.showPanel('A Trapped Hall', 'A pressure plate sits across the passage, spikes hidden beneath. You could disarm it and salvage the mechanism, or try to leap across.', [
          { label: `Disarm (${r.picks})`, variant: 'green', enabled: r.picks > 0, onClick: () => this.disarm(dmg) },
          { label: `Leap Across (${Math.round(this.leapChance() * 100)}%)`, onClick: () => this.leap(dmg) },
        ]);
        break;
      }
      case 'salvage':
        this.showPanel('Salvage', 'A heap of broken clockwork and copper pipe. Some of it is worth carrying home.', [
          { label: 'Gather It', variant: 'green', onClick: () => {
            const bag = salvageFor(d);
            addBag(r.mats, bag);
            world().delve.takeProp();
            this.floatAt('prop', `+ ${bagText(bag)}`, '#b8f08a', 20);
            this.refreshHud();
            this.showPanel('Salvage', `You gather ${bagText(bag)}.`, [{ label: 'Onward', onClick: () => this.onward() }]);
          } },
        ]);
        break;
      case 'shrine':
        this.showPanel('An Aether Shrine', 'A crystal hums on an old stone altar. Its light feels warm.', [
          { label: 'Pray', variant: 'green', onClick: () => {
            const heal = Math.min(r.maxHp - r.hp, Math.round(r.maxHp * 0.4));
            r.hp += heal;
            r.picks++;
            r.blessed = true;
            sfx('shrine');
            if (heal) this.floatAt('player', `+${heal} health`, '#b8f08a');
            this.refreshHud();
            this.showPanel('An Aether Shrine', `The light washes over you${heal ? `: +${heal} health` : ''}. A spare lockpick appears in your pocket, and your next treasure will be finer.`, [
              { label: 'Onward', onClick: () => this.onward() },
            ]);
          } },
        ]);
        break;
      case 'relic':
        if (!relic) return this.onward();
        this.showPanel(`A Relic: ${relic.name}`, `${rarityTag(relic.rarity)}, ${Math.round(relic.condition * 100)}% condition, worth about ${estimateValue(relic)}g. Plinths like this are often trapped.`, [
          { label: 'Take It', variant: 'green', onClick: () => {
            this.run.blessed = false;
            world().delve.takeProp();
            if (chance(0.3)) {
              const dmg = 6 + 4 * d;
              this.hurt(dmg, 'Darts!');
              if (r.hp <= 0) return this.afterHurt();
            }
            this.addRelic(relic, () => this.onward());
          } },
          { label: 'Leave It', onClick: () => this.onward() },
        ]);
        break;
      case 'stairs': {
        const next = DEPTHS[r.depth + 1];
        this.busy = true;
        world().delve.approach(() => {
          this.busy = false;
          this.showPanel('Stairs Down', `A stairway spirals down to ${next.name}. Deeper rooms hold rarer relics, and worse things.`, [
            { label: 'Descend', variant: 'green', onClick: () => this.descend() },
            { label: 'Head Home', onClick: () => this.finish('home') },
          ]);
        });
        break;
      }
    }
  }

  private descend(): void {
    const r = this.run;
    this.busy = true;
    this.hidePanel();
    this.cameras.main.fadeOut(500, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      r.depth++;
      r.room = 0;
      world().delve.setDepth(r.depth);
      this.enterRoom(null);
      this.cameras.main.fadeIn(600, 0, 0, 0);
      floatText(this, WIDTH / 2, 200, DEPTHS[r.depth].name, '#ffd890', 34);
    });
  }

  // ------------------------------------------------------------------ chests, traps, relics

  private leapChance(): number {
    return Math.min(0.9, 0.45 + 0.15 * this.run.lantern);
  }

  private leap(dmg: number): void {
    if (chance(this.leapChance())) {
      this.floatAt('player', 'Clear!', '#b8f08a');
      this.showPanel('A Trapped Hall', 'You leap the plate cleanly.', [{ label: 'Onward', onClick: () => this.onward() }]);
    } else {
      world().delve.springTrap();
          sfx('trap');
      this.hurt(dmg, 'Spikes!');
      this.showPanel('A Trapped Hall', `Your heel catches the plate. You take ${dmg} damage.`, [{ label: 'Onward', onClick: () => this.afterHurt() }]);
    }
  }

  private disarm(dmg: number): void {
    this.startLock(2, (ok) => {
      if (ok) {
        const bag: MaterialBag = { cogs: randInt(2, 4) + this.run.depth };
        addBag(this.run.mats, bag);
        this.refreshHud();
        this.floatAt('prop', `+ ${bagText(bag)}`, '#b8f08a', 20);
        this.showPanel('Disarmed', `The springs come loose in your hands: ${bagText(bag)}.`, [{ label: 'Onward', onClick: () => this.onward() }]);
      } else {
        world().delve.springTrap();
          sfx('trap');
        this.hurt(dmg, 'Spikes!');
        this.showPanel('A Trapped Hall', `The mechanism snaps shut. You take ${dmg} damage.`, [{ label: 'Onward', onClick: () => this.afterHurt() }]);
      }
    });
  }

  private pickChest(pins: number): void {
    this.busy = true;
    this.hidePanel();
    world().delve.approach(() => {
      this.busy = false;
      this.startLock(pins, (ok) => {
        if (ok) this.openChest(false);
        else this.showPanel('Out of Picks', 'Your last pick snaps in the lock.', [
          { label: 'Smash It Open', onClick: () => this.openChest(true) },
          { label: 'Leave It', onClick: () => this.onward() },
        ]);
      });
    });
  }

  private openChest(smashed: boolean): void {
    const r = this.run;
    world().delve.openChest();
    sfx('chest');
    const item = lootItem(r.depth + r.tier, r.blessed ? 1 : 0, smashed);
    r.blessed = false;
    const gold = randInt(5, 15) * (r.depth + r.tier + 1);
    r.gold += gold;
    this.refreshHud();
    this.floatAt('prop', `+${gold}g`, '#ffd890');
    this.showPanel(smashed ? 'Smashed Open' : 'The Lock Gives', `Inside: ${item.name} (${rarityTag(item.rarity)}, ${Math.round(item.condition * 100)}% condition${smashed ? ', dented by your crowbar' : ''}) and ${gold}g in old coin.`, [
      { label: 'Take It', variant: 'green', onClick: () => this.addRelic(item, () => this.onward()) },
    ]);
  }

  private addRelic(item: Item, then: () => void): void {
    const r = this.run;
    if (r.satchel.length < r.satchelMax) {
      r.satchel.push(item);
      this.refreshHud();
      this.floatAt('player', item.name, ['#fff0d0', '#b8f0a0', '#a8d0ff', '#ffc860'][item.rarity], 20);
      then();
      return;
    }
    const worst = r.satchel.reduce((a, b) => (estimateValue(a) <= estimateValue(b) ? a : b));
    this.showPanel('Your Satchel Is Full', `Swap your ${worst.name} (~${estimateValue(worst)}g) for the ${item.name} (~${estimateValue(item)}g)?`, [
      { label: 'Swap', variant: 'green', onClick: () => {
        r.satchel = r.satchel.filter((i) => i !== worst);
        r.satchel.push(item);
        this.refreshHud();
        then();
      } },
      { label: 'Leave It', onClick: then },
    ]);
  }

  private hurt(n: number, label: string): void {
    const r = this.run;
    r.hp = Math.max(0, r.hp - n);
    world().delve.playerHurt();
    this.floatAt('player', `${label} −${n}`, '#ff8a6a');
    this.cameras.main.shake(160, 0.005);
    this.refreshHud();
  }

  private afterHurt(): void {
    if (this.run.hp <= 0) this.finish('defeat');
    else this.onward();
  }

  // ------------------------------------------------------------------ lockpicking

  private startLock(pins: number, done: (ok: boolean) => void): void {
    this.hidePanel();
    const r = this.run;
    const g = this.add.graphics().setDepth(30);
    const pinText = head(this, LOCK_X, LOCK_Y + 142, '', 18, '#fff0d0', { stroke: '#1a0e06', strokeThickness: 5 }).setOrigin(0.5).setDepth(31);
    const width = Math.max(16, r.sweet - r.depth * 4);
    this.lock = { g, angle: 0, speed: 190 + r.depth * 35, zone: randInt(60, 300), width, pins: 0, need: pins, pinText, done };
    const hit = this.add.zone(LOCK_X, LOCK_Y, 300, 300).setInteractive().setDepth(31);
    hit.on('pointerdown', () => this.setPin());
    this.showPanel('Picking the Lock', `Press Set Pin (or Space, or tap the lock) when the needle is inside the gold arc. ${pins} pins to set. Each miss breaks a pick.`, [
      { label: 'Set Pin', variant: 'green', onClick: () => this.setPin() },
      { label: 'Give Up', onClick: () => this.endLock(false) },
    ]);
    this.lockZone = hit;
  }

  private lockZone?: Phaser.GameObjects.Zone;

  private setPin(): void {
    const L = this.lock;
    if (!L) return;
    const diff = Math.abs(((L.angle - L.zone + 540) % 360) - 180);
    if (diff <= L.width / 2) {
      L.pins++;
      sfx('pick');
      this.cameras.main.flash(120, 255, 230, 160);
      if (L.pins >= L.need) {
        this.time.delayedCall(250, () => this.endLock(true));
        return;
      }
      L.zone = (L.zone + randInt(90, 270)) % 360;
      L.speed *= 1.15;
      L.width = Math.max(14, L.width * 0.9);
    } else {
      this.run.picks--;
      sfx('snap');
      this.refreshHud();
      this.cameras.main.shake(150, 0.006);
      floatText(this, WIDTH / 2, 170, 'Snap! A pick breaks', '#ffa08a', 22);
      if (this.run.picks <= 0) this.time.delayedCall(300, () => this.endLock(false));
    }
  }

  private endLock(ok: boolean): void {
    const L = this.lock;
    if (!L) return;
    L.g.destroy();
    L.pinText.destroy();
    this.lockZone?.destroy();
    this.lock = this.lockZone = undefined;
    L.done(ok);
  }

  private drawLock(): void {
    const L = this.lock!;
    const g = L.g;
    const cx = LOCK_X, cy = LOCK_Y, R = 110;
    g.clear();
    g.fillStyle(0x000000, 0.55).fillCircle(cx, cy, R + 26);
    g.fillStyle(0x2a1e14, 1).fillCircle(cx, cy, R + 12);
    g.lineStyle(6, 0xc9a14a, 1).strokeCircle(cx, cy, R + 12);
    g.fillStyle(0x3a2c1e, 1).fillCircle(cx, cy, R);
    const rad = (a: number) => Phaser.Math.DegToRad(a - 90);
    g.lineStyle(18, 0xffc850, 0.9);
    g.beginPath();
    g.arc(cx, cy, R - 14, rad(L.zone - L.width / 2), rad(L.zone + L.width / 2));
    g.strokePath();
    for (let a = 0; a < 360; a += 30) {
      g.lineStyle(2, 0x8a6a3a, 1).lineBetween(cx + Math.cos(rad(a)) * (R - 4), cy + Math.sin(rad(a)) * (R - 4), cx + Math.cos(rad(a)) * (R - 26), cy + Math.sin(rad(a)) * (R - 26));
    }
    g.lineStyle(5, 0xf0e8d8, 1).lineBetween(cx, cy, cx + Math.cos(rad(L.angle)) * (R - 6), cy + Math.sin(rad(L.angle)) * (R - 6));
    g.fillStyle(0x1a1008, 1).fillCircle(cx, cy, 14);
    g.fillStyle(0xd8a845, 1).fillCircle(cx, cy, 8);
    for (let i = 0; i < L.need; i++) {
      g.fillStyle(i < L.pins ? 0xffd060 : 0x4a3a2a, 1).fillCircle(cx - (L.need - 1) * 14 + i * 28, cy + R + 66, 9);
      g.lineStyle(2, 0xc9a14a, 1).strokeCircle(cx - (L.need - 1) * 14 + i * 28, cy + R + 66, 9);
    }
    L.pinText.setText(`Picks left: ${this.run.picks}`);
  }

  // ------------------------------------------------------------------ combat

  private startCombat(room: Room): void {
    const r = this.run;
    const foe = makeFoe(room.monster ?? 'cogling', r.depth + r.tier);
    this.foe = foe;
    const bar = this.add.container(0, 0).setDepth(15);
    const bg = this.add.graphics();
    bg.fillStyle(0x000000, 0.6).fillRoundedRect(-82, -10, 164, 18, 6).lineStyle(1.5, 0xc9a14a, 1).strokeRoundedRect(-82, -10, 164, 18, 6);
    this.foeFill = this.add.graphics();
    bar.add([bg, this.foeFill, head(this, 0, -26, foe.name, 15, foe.elite ? '#ffb080' : '#fff0d0', { stroke: '#1a0e06', strokeThickness: 5 }).setOrigin(0.5)]);
    this.foeBar = bar;
    this.floaters.push({ obj: bar, at: () => world().delve.anchor('prop') });
    this.drawFoe();
    if (room.kind === 'warden') {
      this.cameras.main.shake(400, 0.006);
      floatText(this, WIDTH / 2, 220, `${WARDEN} awakens!`, '#ff9a6a', 32);
    }
    this.combatPanel(room.kind === 'warden' ? `${WARDEN} lumbers out of the dark, furnace glowing.` : `A ${foe.name.toLowerCase()} blocks the way!`);
  }

  private drawFoe(): void {
    const f = this.foe;
    if (!f || !this.foeFill) return;
    this.foeFill.clear().fillStyle(0xc83a28, 1).fillRoundedRect(-80, -8, Math.max(0, (160 * f.hp) / f.maxHp), 14, 5);
  }

  private intentText(f: Foe): string {
    switch (f.intent) {
      case 'attack': return `It readies an attack (about ${f.dmg} damage).`;
      case 'heavy': return `It winds up a crushing blow (about ${Math.round(f.dmg * 2.2)})! Bracing would be wise.`;
      case 'dodge': return 'It weaves and feints, ready to dodge. A heavy blow will likely miss.';
    }
  }

  private combatPanel(lead = ''): void {
    const f = this.foe!;
    const r = this.run;
    const warden = f.kind === 'behemoth';
    this.showPanel(f.name, `${lead ? lead + ' ' : ''}${this.intentText(f)}`, [
      { label: 'Strike', variant: 'green', onClick: () => this.act('strike') },
      { label: 'Heavy Blow', onClick: () => this.act('heavy') },
      { label: 'Brace', onClick: () => this.act('brace') },
      { label: `Tonic (${r.tonics})`, enabled: r.tonics > 0 && r.hp < r.maxHp, onClick: () => this.act('tonic') },
      { label: 'Flee', variant: 'red', enabled: !warden, onClick: () => this.act('flee') },
    ]);
  }

  private act(a: Action): void {
    const f = this.foe;
    if (!f || this.busy) return;
    this.busy = true;
    const intent = f.intent;
    const hpBefore = f.hp;
    const res = resolveTurn(this.run, f, a);
    const w = world().delve;
    this.showPanel(f.name, res.lines.join(' '), []);

    const monsterTurn = () => {
      if (f.hp <= 0) return this.time.delayedCall(250, () => this.victory());
      if (res.fled) {
        const go = () => this.time.delayedCall(500, () => {
          this.busy = false;
          if (this.run.hp <= 0) return this.finish('defeat');
          this.clearFloaters();
          this.onward();
        });
        if (res.taken > 0) w.monsterLunge(() => {
          w.playerHurt();
          this.floatAt('player', `−${res.taken}`, '#ff8a6a');
          this.refreshHud();
          go();
        });
        else go();
        return;
      }
      if (intent === 'dodge') return this.time.delayedCall(450, () => this.endTurn());
      w.monsterLunge(() => {
        if (res.taken > 0) {
          sfx(intent === 'heavy' ? 'heavy' : 'hurt');
          w.playerHurt();
          this.floatAt('player', `−${res.taken}`, '#ff8a6a', intent === 'heavy' ? 30 : 24);
          this.cameras.main.shake(intent === 'heavy' ? 260 : 140, intent === 'heavy' ? 0.01 : 0.004);
        }
        if (a === 'brace') sfx('block');
        if (a === 'brace' && f.hp < hpBefore) {
          w.monsterHurt();
          this.floatAt('prop', `−${hpBefore - f.hp}`, '#ffe0a0');
          this.drawFoe();
        }
        this.refreshHud();
        this.time.delayedCall(450, () => this.endTurn());
      }, intent === 'heavy');
    };

    if (a === 'strike' || a === 'heavy') {
      w.playerLunge(() => {
        if (res.missed) {
          if (intent === 'dodge') w.monsterDodge();
          this.floatAt('prop', 'Miss', '#d8d0c0');
        } else {
          sfx(a === 'heavy' ? 'heavy' : 'hit');
          w.monsterHurt();
          this.floatAt('prop', `−${res.dealt}`, a === 'heavy' ? '#ffd060' : '#ffe0a0', a === 'heavy' ? 32 : 26);
          this.drawFoe();
        }
        this.time.delayedCall(350, monsterTurn);
      });
    } else if (a === 'tonic') {
      sfx('drink');
      this.floatAt('player', `+${res.healed}`, '#b8f08a');
      this.refreshHud();
      this.time.delayedCall(450, monsterTurn);
    } else {
      this.time.delayedCall(250, monsterTurn);
    }
  }

  private endTurn(): void {
    this.busy = false;
    if (this.run.hp <= 0) return this.finish('defeat');
    this.combatPanel();
  }

  private victory(): void {
    const f = this.foe!;
    const r = this.run;
    const warden = f.kind === 'behemoth';
    r.kills++;
    sfx(warden ? 'fanfare' : 'victory');
    world().delve.monsterDie(() => {
      this.busy = false;
      this.clearFloaters();
      const bag = foeDrops(f, r.depth + r.tier);
      addBag(r.mats, bag);
      const gold = randInt(3, 10) * (r.depth + r.tier + 1) * (f.elite ? 2 : 1) + (warden ? 150 : 0);
      r.gold += gold;
      this.refreshHud();
      this.floatAt('prop', `+${gold}g`, '#ffd890');
      if (warden) {
        const relic = lootItem(r.depth + r.tier, 2, false, 3);
        this.showPanel('The Warden Falls', `${WARDEN} grinds to a halt. In its furnace you find ${bagText(bag)}, ${gold}g, and a legendary ${relic.name}.`, [
          { label: 'Claim It', variant: 'green', onClick: () => this.addRelic(relic, () => this.finish('victory')) },
        ]);
        return;
      }
      const drop = f.elite && chance(0.6) ? lootItem(r.depth + r.tier, 1) : undefined;
      this.showPanel('Victory', `The ${f.name.toLowerCase()} is beaten. You salvage ${bagText(bag)} and ${gold}g${drop ? `, and it was guarding a ${drop.name}!` : '.'}`, [
        drop
          ? { label: 'Take It', variant: 'green', onClick: () => this.addRelic(drop, () => this.onward()) }
          : { label: 'Onward', variant: 'green', onClick: () => this.onward() },
      ]);
      this.foe = undefined;
    });
  }

  // ------------------------------------------------------------------ the end

  private finish(outcome: 'home' | 'defeat' | 'victory'): void {
    if (this.over) return;
    this.over = true;
    this.busy = true;
    this.hidePanel();
    this.clearFloaters();
    const s = this.state;
    const r = this.run;
    const defeat = outcome === 'defeat';
    sfx(defeat ? 'defeat' : 'good');
    const items = defeat ? (r.satchel.length ? [pick(r.satchel)] : []) : r.satchel;
    const lost = r.satchel.length - items.length;
    const mats = addMaterials({}, r.mats, defeat ? 0.5 : 1);
    const gold = defeat ? 0 : r.gold;

    addMaterials(s.materials, mats);
    s.gold += gold;
    const cap = shelfCapacity(s);
    const shelved: Item[] = [];
    let scrap = 0;
    for (const it of items) {
      if (s.inventory.length < cap) {
        s.inventory.push(it);
        shelved.push(it);
      } else scrap += Math.round(estimateValue(it) * 0.5);
    }
    s.gold += scrap;
    s.expeditions.delves++;
    if (outcome === 'victory') {
      s.stats.wardens++;
      if (r.tier > 0) s.stats.tierWins++;
    }
    s.expeditions.deepest = Math.max(s.expeditions.deepest, r.depth + 1);
    gainXp(s, XP.delve(r.depth + 1));
    save(s);

    this.openModal((c) => {
      const w = 640, h = 520, x = (WIDTH - w) / 2, y = (HEIGHT - h) / 2;
      c.add(this.add.image(x - PANEL_PAD, y - PANEL_PAD, parchmentPanel(this, w, h)).setOrigin(0).setScale(1 / RES));
      const title = outcome === 'victory' ? 'The Vault Is Yours!' : defeat ? 'Dragged Out by Lamplighters' : 'Home Before Dawn';
      c.add(head(this, WIDTH / 2, y + 46, title, 28, defeat ? '#8a2a18' : '#5a3610').setOrigin(0.5));
      c.add(txt(this, WIDTH / 2, y + 80, defeat
        ? `You fell in ${DEPTHS[r.depth].name}. You kept one relic and half your materials${lost ? `; ${lost} relic${lost > 1 ? 's were' : ' was'} lost` : ''}.`
        : `You reached ${DEPTHS[r.depth].name} and cleared ${r.roomsCleared} rooms.`, 16, INK_SOFT, {
        fontStyle: 'italic', align: 'center', wordWrap: { width: w - 80 },
      }).setOrigin(0.5, 0));
      c.add(txt(this, x + 50, y + 130, 'Relics for your shelves', 15, '#8a5a14', { fontStyle: '600' }));
      if (!shelved.length) c.add(txt(this, x + 50, y + 158, 'None', 16, INK_FAINT, { fontStyle: 'italic' }));
      shelved.forEach((it, i) => {
        const iy = y + 172 + i * 46;
        const v = createItemView(this, it, 0.26);
        v.setPosition(x + 72, iy);
        c.add(v);
        c.add(txt(this, x + 104, iy - 11, it.name, 17, RARITY[it.rarity].ink, { fontStyle: '600' }));
        c.add(txt(this, x + w - 50, iy - 11, `~${estimateValue(it)}g`, 17, INK).setOrigin(1, 0));
      });
      const ly = y + h - 150;
      c.add(txt(this, x + 50, ly, `Materials: ${bagText(mats) || 'none'}`, 16, INK, { wordWrap: { width: w - 100 } }));
      c.add(txt(this, x + 50, ly + 28, `Gold: +${gold}g${scrap ? `   ·   Shelves full: ${items.length - shelved.length} relic(s) sold to a dealer (+${scrap}g)` : ''}`, 16, INK));
      c.add(new Button(this, WIDTH / 2, y + h - 48, { w: 280, h: 52, label: 'Return to the Shop', size: 18, variant: 'green', onClick: () => this.leave(true) }));
    });
  }

  private leave(nextDay: boolean): void {
    const s = this.state;
    if (nextDay) startNextDay(s, { late: true });
    save(s);
    this.cameras.main.fadeOut(500, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start(nextDay ? 'Shop' : 'Summary'));
  }

  private openModal(build: (c: Phaser.GameObjects.Container) => void): void {
    this.closeModal();
    const c = this.add.container(0, 0).setDepth(50);
    c.add(this.add.rectangle(0, 0, WIDTH, HEIGHT, 0x000000, 0.55).setOrigin(0).setInteractive());
    build(c);
    c.setAlpha(0);
    this.tweens.add({ targets: c, alpha: 1, duration: 250 });
    this.modal = c;
  }

  private closeModal(): void {
    this.modal?.destroy();
    this.modal = undefined;
  }
}
