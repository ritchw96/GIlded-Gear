import Phaser from 'phaser';
import { RES } from '../art/canvas';
import { PANEL_PAD, parchmentPanel } from '../art/uiArt';
import { ITEM_TYPES, gearTeeth, type CheckId, type Item } from '../game/items';
import { sfx } from '../audio/sfx';
import { GOLD_TEXT, INK, INK_SOFT, rarityTag, tint, WIDTH } from '../theme';
import { PAD, pad } from '../ui/pad';
import { Button, TOUCH } from '../ui/Button';
import { floatText, head, txt } from '../ui/text';
import { world } from '../world';
import { hallmarkCanvas } from '../world/models';
import { setupCamera } from './camera';

export interface InspectData {
  item: Item;
  isDone(id: CheckId): boolean;
  /** Runs a check; returns false if the customer has stormed off. */
  onCheck(id: CheckId): boolean;
  onClose(): void;
  /** The tests available on this item (the Tuning Fork and Gear Gauge are shop upgrades). */
  checks?: CheckId[];
}

type Tool = 'rotate' | 'loupe' | 'lamp';

const VIEW_X = 435;
/** What to do with each tool, in terms of what the player is holding. */
function hintFor(t: Tool): string {
  const p = pad().connected;
  const look = p ? 'X' : 'F';
  if (t === 'rotate') {
    if (TOUCH && !p) return 'Drag to turn the piece over. Pinch to look closer.';
    return p ? 'Right stick turns the piece over. Triggers look closer.' : 'Drag (or WASD) to turn the piece over. Scroll (or Q and E) to look closer.';
  }
  const key = TOUCH && !p ? '' : ` (or press ${look})`;
  if (t === 'loupe') return `Loupe: find the maker's hallmark and tap it${key} to read it.`;
  return `Aether lamp: tap${key} the glow. Guild sigils mark true work; red casting seams, fakes.`;
}

function clientPoint(p: Phaser.Input.Pointer): { x: number; y: number } {
  const ev = p.event as MouseEvent | TouchEvent;
  if ('changedTouches' in ev && ev.changedTouches.length) return { x: ev.changedTouches[0].clientX, y: ev.changedTouches[0].clientY };
  return { x: (ev as MouseEvent).clientX, y: (ev as MouseEvent).clientY };
}

/** The 3D appraisal minigame, layered over the shop while a seller waits. */
export class InspectScene extends Phaser.Scene {
  private job!: InspectData;
  private tool: Tool = 'rotate';
  private tools = new Map<Tool, Button>();
  private marker!: Phaser.GameObjects.Graphics;
  private hint!: Phaser.GameObjects.Text;
  private loupeCursor!: Phaser.GameObjects.Graphics;
  private popup?: Phaser.GameObjects.Container;
  private drag?: { x: number; y: number; sx: number; sy: number; moved: boolean };
  private pinch?: number;
  private closing = false;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;

  constructor() {
    super('Inspect');
  }

  init(data: InspectData): void {
    this.job = data;
    this.tool = 'rotate';
    this.tools.clear();
    this.popup = undefined;
    this.drag = undefined;
    this.pinch = undefined;
    this.closing = false;
  }

  create(): void {
    setupCamera(this);
    const item = this.job.item;
    world().inspector.open(item);
    this.input.addPointer(1);

    head(this, VIEW_X, 92, item.name, 26, GOLD_TEXT, {
      stroke: '#1a0e06', strokeThickness: 6, shadow: { offsetX: 0, offsetY: 2, color: '#000', blur: 6, fill: true },
    }).setOrigin(0.5);
    txt(this, VIEW_X, 124, `${rarityTag(item.rarity)} · claimed maker: ${item.maker}`, 18, '#e8d8b0', {
      fontStyle: 'italic', shadow: { offsetX: 0, offsetY: 1, color: '#000', blur: 4, fill: true },
    }).setOrigin(0.5);
    this.hint = txt(this, VIEW_X, 560, '', 18, '#f0e2c0', {
      align: 'center', wordWrap: { width: 600 }, shadow: { offsetX: 0, offsetY: 1, color: '#000', blur: 4, fill: true },
    }).setOrigin(0.5);

    // Tool rack
    this.marker = this.add.graphics();
    const checks = this.job.checks ?? ['mark', 'weight', 'craft'];
    const rack: [Tool | 'scale' | 'fork' | 'gauge', string][] = [['rotate', 'Turn'], ['loupe', 'Loupe'], ['lamp', 'Aether Lamp'], ['scale', 'Weigh']];
    if (checks.includes('tone')) rack.push(['fork', 'Tuning Fork']);
    if (checks.includes('gears')) rack.push(['gauge', 'Gear Gauge']);
    const gap = rack.length > 4 ? 56 : 62;
    rack.forEach(([id, label], i) => {
      const y = 190 + i * gap;
      const b = new Button(this, 84, y, {
        w: 140, h: rack.length > 4 ? 44 : 48, label, size: 16,
        onClick: () => (id === 'scale' ? this.weigh() : id === 'fork' ? this.strike() : id === 'gauge' ? this.gauge() : this.setTool(id)),
      });
      this.add.existing(b);
      if (id === 'rotate' || id === 'loupe' || id === 'lamp') this.tools.set(id, b);
    });
    this.add.existing(new Button(this, 84, 190 + rack.length * gap + 30, { w: 140, h: 50, label: 'Done', size: 18, variant: 'green', onClick: () => this.close() }));
    txt(this, 84, 156, 'Tools', 16, '#d8c49a', { fontStyle: 'italic' }).setOrigin(0.5);

    this.loupeCursor = this.add.graphics().setDepth(50).setVisible(false);
    this.loupeCursor.lineStyle(4, 0xd8a845, 1).strokeCircle(0, 0, 26);
    this.loupeCursor.lineStyle(1.5, 0x5a3a10, 1).strokeCircle(0, 0, 28);
    this.loupeCursor.lineStyle(6, 0x6a3a1a, 1).lineBetween(18, 18, 34, 34);

    this.setTool('rotate');
    this.bindInput();
    this.cameras.main.fadeIn(250, 0, 0, 0);
  }

  private setTool(t: Tool): void {
    this.tool = t;
    world().inspector.setLamp(t === 'lamp');
    this.hint.setText(hintFor(t));
    const b = this.tools.get(t)!;
    this.marker.clear();
    this.marker.fillStyle(t === 'lamp' ? 0x9a70ff : 0xffc870, 0.35);
    this.marker.fillRoundedRect(b.x - 78, b.y - 30, 156, 60, 14);
    this.loupeCursor.setVisible(t === 'loupe');
  }

  private bindInput(): void {
    const insp = world().inspector;
    this.keys = this.input.keyboard!.addKeys('W,A,S,D,Q,E,F') as Record<string, Phaser.Input.Keyboard.Key>;
    this.input.keyboard!.on('keydown-F', () => this.examine());
    const onPad = (b: number) => { if (b === PAD.X) this.examine(); };
    const onBack = (ask: { handled: boolean }) => {
      if (!this.popup) return;
      ask.handled = true;
      this.closePopup();
    };
    this.game.events.on('pad', onPad);
    this.game.events.on('nav-back', onBack);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off('pad', onPad);
      this.game.events.off('nav-back', onBack);
    });
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (this.popup) {
        this.closePopup();
        return;
      }
      if (over.length > 0 || p.worldX > 870) return;
      const a = this.input.pointer1, b = this.input.pointer2;
      if (a.isDown && b.isDown) {
        this.pinch = Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y);
        this.drag = undefined;
        return;
      }
      this.drag = { x: p.x, y: p.y, sx: p.x, sy: p.y, moved: false };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      this.loupeCursor.setPosition(p.worldX, p.worldY);
      const a = this.input.pointer1, b = this.input.pointer2;
      if (this.pinch !== undefined && a.isDown && b.isDown) {
        const d = Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y);
        insp.zoom((this.pinch - d) * 0.004);
        this.pinch = d;
        return;
      }
      if (!this.drag || !p.isDown) return;
      const dx = p.x - this.drag.x, dy = p.y - this.drag.y;
      if (Math.hypot(p.x - this.drag.sx, p.y - this.drag.sy) > 8) this.drag.moved = true;
      if (this.drag.moved) insp.rotate(dx * 0.006, dy * 0.006);
      this.drag.x = p.x;
      this.drag.y = p.y;
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      const wasTap = this.drag && !this.drag.moved;
      this.drag = undefined;
      if (!this.input.pointer1.isDown || !this.input.pointer2.isDown) this.pinch = undefined;
      if (wasTap) this.tap(p);
    });
    this.input.on('wheel', (_p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => insp.zoom(dy * 0.0012));
  }

  /** Keyboard and controller: turn with WASD or the right stick, zoom with Q/E or the triggers. */
  update(_t: number, dt: number): void {
    if (this.closing || this.popup) return;
    const k = this.keys, p = pad();
    const x = (k.D.isDown ? 1 : 0) - (k.A.isDown ? 1 : 0) + p.rx, y = (k.S.isDown ? 1 : 0) - (k.W.isDown ? 1 : 0) + p.ry;
    if (x || y) world().inspector.rotate(x * dt * 0.0028, y * dt * 0.0028);
    const z = (k.Q.isDown || p.down[PAD.LT] ? 1 : 0) - (k.E.isDown || p.down[PAD.RT] ? 1 : 0);
    if (z) world().inspector.zoom(z * dt * 0.0012);
  }

  /** Examines whatever the loupe or lamp can see from this side, without needing to point at it exactly. */
  private examine(): void {
    if (this.closing) return;
    if (this.popup) return this.closePopup();
    if (this.tool === 'rotate') return this.setTool('loupe');
    const r = this.game.canvas.getBoundingClientRect(), k = r.width / WIDTH;
    const want = this.tool === 'loupe' ? 'hallmark' : 'sigil';
    const at = (x: number, y: number) => ({ x: r.left + x * k, y: r.top + y * k });
    let seen: string | null = null;
    for (let d = 0; d <= 250 && seen !== want; d += 14) {
      const n = Math.max(1, Math.round(d / 2.5));
      for (let i = 0; i < n && seen !== want; i++) {
        const a = (i / n) * Math.PI * 2, c = at(VIEW_X + Math.cos(a) * d, 340 + Math.sin(a) * d);
        seen = world().inspector.pick(c.x, c.y) ?? seen;
      }
    }
    this.found(seen === want ? want : seen ? 'body' : null, VIEW_X, 330);
  }

  private tap(p: Phaser.Input.Pointer): void {
    const pt = clientPoint(p);
    this.found(world().inspector.pick(pt.x, pt.y), p.worldX, p.worldY);
  }

  /** The loupe or lamp has been held over something. */
  private found(hit: string | null, fx: number, fy: number): void {
    if (this.tool === 'rotate') return;
    if (this.tool === 'loupe') {
      if (hit === 'hallmark') {
        world().inspector.focus('hallmark');
        if (this.reveal('mark')) this.showHallmark();
      } else if (hit) {
        floatText(this, fx, fy - 30, 'No mark here. Keep looking.', '#f0e2c0', 18);
      }
    } else if (this.tool === 'lamp') {
      if (hit === 'sigil') {
        world().inspector.focus('sigil');
        const genuine = !this.job.item.badChecks.includes('craft');
        floatText(this, fx, fy - 30, genuine ? 'A guild sigil, true work!' : 'Crude casting seams!', genuine ? '#a8f0ff' : '#ff9a7a', 20);
        this.reveal('craft');
      } else if (hit) {
        floatText(this, fx, fy - 30, 'Nothing glows here.', '#c8b8ff', 18);
      }
    }
  }

  /** Records a check through the shop. Returns false (and closes) if the customer walked out. */
  private reveal(id: CheckId): boolean {
    if (this.job.isDone(id)) return true;
    const stay = this.job.onCheck(id);
    if (!stay) {
      this.time.delayedCall(600, () => this.close());
      return false;
    }
    return true;
  }

  /** A magnified view through the loupe of exactly what is engraved on the plate. */
  private showHallmark(): void {
    const key = `hallmark-${this.job.item.id}`;
    const src = hallmarkCanvas(this.job.item);
    if (this.textures.exists(key)) this.textures.remove(key);
    this.textures.addCanvas(key, src);
    this.openPopup((box) => {
      const r = 150;
      const g = this.add.graphics();
      g.fillStyle(0x000000, 0.5).fillCircle(4, 8, r + 16);
      g.fillStyle(0x6a4a18, 1).fillCircle(0, 0, r + 14);
      g.fillStyle(0xd8a845, 1).fillCircle(0, 0, r + 9);
      g.fillStyle(0x1a120a, 1).fillCircle(0, 0, r + 2);
      box.add(g);
      const img = this.add.image(0, 0, key).setDisplaySize(r * 1.9, r * 1.9 * (src.height / src.width));
      const mask = this.make.graphics({}, false).fillCircle(VIEW_X, 330, r);
      img.setMask(mask.createGeometryMask());
      box.add(img);
      const glare = this.add.graphics();
      glare.fillStyle(0xffffff, 0.12).fillEllipse(-50, -70, 120, 50);
      box.add(glare);
      box.add(txt(this, 0, r + 40, `They claim it's by ${this.job.item.maker}.`, 18, '#f0e2c0', {
        fontStyle: 'italic', shadow: { offsetX: 0, offsetY: 1, color: '#000', blur: 4, fill: true },
      }).setOrigin(0.5));
    });
  }

  private weigh(): void {
    const item = this.job.item;
    const expected = ITEM_TYPES[item.typeId].weight;
    const max = Math.ceil((expected * 1.5) / 50) * 50;
    this.openPopup((box) => {
      const w = 420, h = 300;
      box.add(this.add.image(-w / 2 - PANEL_PAD, -h / 2 - PANEL_PAD, parchmentPanel(this, w, h)).setOrigin(0).setScale(1 / RES));
      box.add(head(this, 0, -h / 2 + 40, 'Brass Assay Scale', 20, '#5a3610').setOrigin(0.5));
      const g = this.add.graphics();
      const cx = 0, cy = 50, R = 110, a0 = Math.PI * 1.1, a1 = Math.PI * 1.9;
      const ang = (v: number) => a0 + (a1 - a0) * Math.min(1, v / max);
      g.lineStyle(14, 0x3a2a1a, 0.15).beginPath().arc(cx, cy, R, a0, a1).strokePath();
      g.lineStyle(14, 0x6a9a50, 0.8).beginPath().arc(cx, cy, R, ang(expected * 0.93), ang(expected * 1.07)).strokePath();
      for (let v = 0; v <= max; v += 50) {
        const a = ang(v);
        g.lineStyle(v % 100 === 0 ? 2.5 : 1.2, 0x3a2a1a, 1).lineBetween(cx + Math.cos(a) * (R - 12), cy + Math.sin(a) * (R - 12), cx + Math.cos(a) * (R + 8), cy + Math.sin(a) * (R + 8));
        if (v % 100 === 0) box.add(txt(this, cx + Math.cos(a) * (R + 24), cy + Math.sin(a) * (R + 24), `${v}`, 13, INK_SOFT).setOrigin(0.5));
      }
      box.add(g);
      const needle = this.add.graphics({ x: cx, y: cy });
      needle.lineStyle(4, 0x9a2a18, 1).lineBetween(0, 0, R - 6, 0);
      needle.fillStyle(0xd8a845, 1).fillCircle(0, 0, 9);
      needle.rotation = a0;
      box.add(needle);
      const readout = txt(this, 0, cy + 34, '', 22, INK, { fontStyle: '600' }).setOrigin(0.5);
      box.add(readout);
      box.add(txt(this, 0, cy + 64, `A genuine ${ITEM_TYPES[item.typeId].names[0].toLowerCase()} weighs about ${expected}g.`, 16, INK_SOFT, { fontStyle: 'italic' }).setOrigin(0.5));
      this.tweens.add({
        targets: needle, rotation: ang(item.weight) + 0.06, duration: 900, ease: 'Back.easeOut',
        onUpdate: () => readout.setText(`${Math.round(((needle.rotation - a0) / (a1 - a0)) * max)}g`),
        onComplete: () => {
          needle.rotation = ang(item.weight);
          readout.setText(`${item.weight}g`);
          this.reveal('weight');
        },
      });
    });
  }

  /** Tuning Fork: strike the piece and watch (and hear) how long it rings. */
  private strike(): void {
    const item = this.job.item;
    const ok = !item.badChecks.includes('tone');
    sfx(ok ? 'ring' : 'thunk');
    this.openPopup((box) => {
      const w = 460, h = 330;
      box.add(this.add.image(-w / 2 - PANEL_PAD, -h / 2 - PANEL_PAD, parchmentPanel(this, w, h)).setOrigin(0).setScale(1 / RES));
      box.add(head(this, 0, -h / 2 + 40, 'Aether Tuning Fork', 20, '#5a3610').setOrigin(0.5));
      const g = this.add.graphics();
      const x0 = -190, x1 = 190, cy = -16;
      g.lineStyle(1, 0x8a6a40, 0.5).lineBetween(x0, cy, x1, cy);
      box.add(g);
      const wave = this.add.graphics();
      box.add(wave);
      const readout = txt(this, 0, 126, '', 18, ok ? '#2f5e24' : '#9a2a18', { fontStyle: '600' }).setOrigin(0.5);
      box.add(readout);
      box.add(txt(this, 0, 96, 'True metal rings long and clear. Plated base metal dies at once.', 15, INK_SOFT, { fontStyle: 'italic' }).setOrigin(0.5));
      const r = Math.random;
      const draw = (p: number) => {
        wave.clear();
        wave.lineStyle(2.5, ok ? 0x2f6a8a : 0x8a3a1a, 1);
        wave.beginPath();
        const end = x0 + (x1 - x0) * p;
        for (let x = x0; x <= end; x += 2) {
          const tt = (x - x0) / (x1 - x0);
          const env = ok ? Math.exp(-tt * 1.6) : Math.exp(-tt * 9);
          const y = ok ? Math.sin(tt * 90) * 52 * env : (Math.sin(tt * 40) * 0.6 + (r() - 0.5) * 0.8) * 52 * env;
          if (x === x0) wave.moveTo(x, cy + y);
          else wave.lineTo(x, cy + y);
        }
        wave.strokePath();
      };
      this.tweens.addCounter({
        from: 0, to: 1, duration: 900, onUpdate: (tw) => draw(tw.getValue() ?? 1),
        onComplete: () => {
          draw(1);
          readout.setText(ok ? 'A clear, singing ring.' : 'A dull, hollow thunk!');
          this.reveal('tone');
        },
      });
    });
  }

  /** Gear Gauge: count the teeth of the escapement wheel and compare with the maker's pattern. */
  private gauge(): void {
    const item = this.job.item;
    const { counted, spec } = gearTeeth(item);
    sfx('tick');
    this.openPopup((box) => {
      const w = 460, h = 320;
      box.add(this.add.image(-w / 2 - PANEL_PAD, -h / 2 - PANEL_PAD, parchmentPanel(this, w, h)).setOrigin(0).setScale(1 / RES));
      box.add(head(this, 0, -h / 2 + 40, 'Gear Gauge', 20, '#5a3610').setOrigin(0.5));
      const gx = -90, gy = 10, R = 76;
      const gear = this.add.graphics({ x: gx, y: gy });
      gear.fillStyle(0xc9a14a, 1);
      gear.lineStyle(2, 0x6a4a18, 1);
      gear.beginPath();
      for (let i = 0; i < counted; i++) {
        const a0 = (i / counted) * Math.PI * 2, a1 = ((i + 0.5) / counted) * Math.PI * 2;
        const pts = [[a0, R - 10], [a0 + 0.06, R], [a1 - 0.06, R], [a1, R - 10], [((i + 1) / counted) * Math.PI * 2, R - 10]] as const;
        pts.forEach(([a, rr], k) => (i === 0 && k === 0 ? gear.moveTo(Math.cos(a) * rr, Math.sin(a) * rr) : gear.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)));
      }
      gear.closePath().fillPath().strokePath();
      gear.fillStyle(0x7a5a22, 1).fillCircle(0, 0, 18);
      gear.fillStyle(0x3a2a1a, 1).fillCircle(0, 0, 7);
      box.add(gear);
      const probe = this.add.graphics({ x: gx, y: gy });
      probe.lineStyle(3, 0x9a2a18, 1).lineBetween(0, 0, R + 14, 0);
      box.add(probe);
      const count = txt(this, 90, -20, '0', 44, INK, { fontStyle: '600' }).setOrigin(0.5);
      box.add(count);
      box.add(txt(this, 90, 20, 'teeth counted', 16, INK_SOFT, { fontStyle: 'italic' }).setOrigin(0.5));
      const verdict = txt(this, 90, 64, '', 16, INK, { align: 'center', wordWrap: { width: 190 } }).setOrigin(0.5, 0);
      box.add(verdict);
      this.tweens.addCounter({
        from: 0, to: counted, duration: 1400,
        onUpdate: (tw) => {
          const v = tw.getValue() ?? 0;
          probe.rotation = (v / counted) * Math.PI * 2;
          count.setText(String(Math.floor(v)));
        },
        onComplete: () => {
          count.setText(String(counted));
          const ok = counted === spec;
          count.setColor(tint(ok ? '#2f5e24' : '#9a2a18'));
          verdict.setText(`${item.maker} cut ${spec} teeth.${ok ? '' : ' This is wrong!'}`);
          verdict.setColor(tint(ok ? '#2f5e24' : '#9a2a18'));
          this.reveal('gears');
        },
      });
    });
  }

  private openPopup(build: (box: Phaser.GameObjects.Container) => void): void {
    this.closePopup();
    const box = this.add.container(VIEW_X, 330).setDepth(40).setAlpha(0).setScale(0.9);
    build(box);
    box.add(txt(this, 0, 186, 'Tap to close', 14, '#d8c49a', { fontStyle: 'italic' }).setOrigin(0.5));
    this.tweens.add({ targets: box, alpha: 1, scale: 1, duration: 200, ease: 'Back.easeOut' });
    this.time.delayedCall(120, () => { this.popup = box; });
  }

  private closePopup(): void {
    const p = this.popup;
    this.popup = undefined;
    if (p) this.tweens.add({ targets: p, alpha: 0, duration: 150, onComplete: () => p.destroy() });
  }

  close(): void {
    if (this.closing) return;
    this.closing = true;
    world().inspector.setLamp(false);
    this.cameras.main.fadeOut(200, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      world().inspector.close();
      this.job.onClose();
      this.scene.stop();
    });
  }
}
