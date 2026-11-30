import Phaser from 'phaser';
import { typingIn } from '../audio/engine';
import { HEIGHT, WIDTH } from '../theme';
import { Button } from '../ui/Button';
import { PAD, pollPad } from '../ui/pad';
import { setupCamera } from './camera';

type Obj = Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform;
interface Target { obj: Obj; scene: Phaser.Scene; box: Phaser.Geom.Rectangle }

const FIRST_REPEAT = 380, REPEAT = 130;
/** Ignore presses just after the focus jumps somewhere by itself (a new panel opened under your thumb). */
const SETTLE = 260;
/** Buttons that Escape or the controller's B presses. */
const BACK = /^(back|close|done|not yet|got it|splendid|give up|resume|leave it)/i;

/**
 * Keyboard and controller play for every screen: arrows, d-pad or left stick move a brass frame between whatever
 * can be tapped, Enter or A presses it, Escape or B goes back. Runs above all other scenes, and stays invisible
 * until a key or controller is used. It reads Phaser's own list of interactive objects, so screens need no changes;
 * setData('nonav', true) leaves an object out, and a scene whose data has nav = 'modal' (Raid Mode, where the stick
 * moves you) is only navigated while a full-screen panel is open.
 *
 * Other scenes hear controller buttons through the game's 'pad' event.
 */
export class FocusScene extends Phaser.Scene {
  private ring!: Phaser.GameObjects.Graphics;
  private focus?: Target;
  private on = false;
  private lastPos = { x: WIDTH / 2, y: HEIGHT / 2 };
  private settled = 0;
  private stickDir = '';
  private nextRepeat = 0;
  private hovered?: Obj;

  constructor() {
    super('Focus');
  }

  create(): void {
    setupCamera(this);
    this.input.enabled = false;
    this.ring = this.add.graphics();
    const key = (e: KeyboardEvent) => this.onKey(e);
    const mouse = (e: PointerEvent) => {
      // Real pointer use hides the frame (ignore the zero-movement events some browsers send).
      if (e.type === 'pointerdown' || Math.abs(e.movementX) + Math.abs(e.movementY) > 2) this.setOn(false);
    };
    window.addEventListener('keydown', key);
    window.addEventListener('pointermove', mouse);
    window.addEventListener('pointerdown', mouse);
    this.events.once(Phaser.Scenes.Events.DESTROY, () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('pointermove', mouse);
      window.removeEventListener('pointerdown', mouse);
    });
  }

  // ------------------------------------------------------------------ input

  private get overlayOpen(): boolean {
    return !!document.querySelector('.gg-xfer, .gg-num');
  }

  private onKey(e: KeyboardEvent): void {
    if (typingIn(e) || this.overlayOpen || e.ctrlKey || e.altKey || e.metaKey) return;
    const dir = ({ ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' } as Record<string, string>)[e.key];
    if (dir) {
      if (this.move(dir)) e.preventDefault();
    } else if (e.key === 'Enter' && !e.repeat) {
      // The first press only shows the frame, so Enter never presses something you couldn't see was selected.
      if (this.on) this.press();
      else this.move('');
    } else if (e.key === 'Escape' && !e.repeat) {
      // These screens handle Escape themselves.
      if (!['Raid', 'Settings'].some((k) => this.scene.isActive(k))) this.back();
    }
  }

  update(time: number): void {
    const list = this.scene.manager.getScenes(true, true);
    if (list.length && list[0] !== this) this.scene.bringToTop();

    const p = pollPad();
    if (p.connected) {
      p.pressed.forEach((hit, b) => {
        if (hit) this.game.events.emit('pad', b);
      });
      if (this.overlayOpen) {
        if (p.pressed[PAD.B]) document.querySelector('.gg-xfer, .gg-num')?.remove();
      } else {
        const dir = p.down[PAD.UP] || p.ly < -0.5 ? 'up' : p.down[PAD.DOWN] || p.ly > 0.5 ? 'down'
          : p.down[PAD.LEFT] || p.lx < -0.5 ? 'left' : p.down[PAD.RIGHT] || p.lx > 0.5 ? 'right' : '';
        if (dir !== this.stickDir) {
          this.stickDir = dir;
          this.nextRepeat = time + FIRST_REPEAT;
          if (dir) this.move(dir);
        } else if (dir && time > this.nextRepeat) {
          this.nextRepeat = time + REPEAT;
          this.move(dir);
        }
        if (p.pressed[PAD.A]) {
          if (this.on) this.press();
          else this.move('');
        }
        if (p.pressed[PAD.B]) this.back();
      }
    }
    if (this.on) this.refresh();
  }

  // ------------------------------------------------------------------ what can be focused

  private targets(): Target[] {
    const out: Target[] = [];
    // Topmost scene first; a full-screen blocker hides everything beneath it.
    for (const sc of this.scene.manager.getScenes(true, true)) {
      if (sc === this || !sc.input?.enabled) continue;
      const list = ((sc.input as unknown as { _list: Obj[] })._list ?? []).filter((o) => this.usable(o));
      const order = new Map<Obj, number[]>(list.map((o) => [o, this.order(sc, o)]));
      const after = (a: number[], b: number[]) => {
        for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] ?? -1) !== (b[i] ?? -1)) return (a[i] ?? -1) > (b[i] ?? -1);
        return false;
      };
      const blockers = list.filter((o) => this.isBlocker(o));
      const modalOnly = sc.data?.get('nav') === 'modal';
      for (const o of list) {
        if (this.isBlocker(o) || o.getData('nonav')) continue;
        if (modalOnly && !blockers.length) continue;
        if (blockers.some((b) => !after(order.get(o)!, order.get(b)!))) continue;
        const box = this.boxOf(o);
        if (box && box.right > 0 && box.x < WIDTH && box.bottom > 0 && box.y < HEIGHT) out.push({ obj: o, scene: sc, box });
      }
      if (blockers.length) break;
    }
    return out;
  }

  private usable(o: Obj): boolean {
    if (!o.active || !o.input?.enabled) return false;
    if (o instanceof Button && !o.isEnabled) return false;
    for (let p = o as Obj | null; p; p = p.parentContainer as unknown as Obj | null) {
      const v = p as unknown as { visible?: boolean; alpha?: number };
      if (v.visible === false || (v.alpha ?? 1) < 0.1) return false;
    }
    return true;
  }

  private isBlocker(o: Obj): boolean {
    return o instanceof Phaser.GameObjects.Rectangle && o.width >= WIDTH * 0.9 && o.height >= HEIGHT * 0.9;
  }

  /** Where an object comes in drawing order, as a path from the scene's display list down. */
  private order(sc: Phaser.Scene, o: Obj): number[] {
    const path: number[] = [];
    let cur: Obj = o;
    while (cur.parentContainer) {
      path.unshift(cur.parentContainer.getIndex(cur));
      cur = cur.parentContainer as unknown as Obj;
    }
    const depth = (cur as unknown as { depth?: number }).depth ?? 0;
    return [depth, sc.children.getIndex(cur), ...path];
  }

  private boxOf(o: Obj): Phaser.Geom.Rectangle | undefined {
    const m = o.getWorldTransformMatrix();
    const sized = o as unknown as { width: number; height: number; originX?: number; originY?: number; getBounds?: () => Phaser.Geom.Rectangle };
    if (o instanceof Phaser.GameObjects.Container) {
      const hit = o.input?.hitArea as Phaser.Geom.Rectangle | undefined;
      // Buttons draw centred on their position; other containers say where they are with their hit area.
      if (o instanceof Button) return new Phaser.Geom.Rectangle(m.tx - (o.width * m.scaleX) / 2, m.ty - (o.height * m.scaleY) / 2, o.width * m.scaleX, o.height * m.scaleY);
      if (hit) return new Phaser.Geom.Rectangle(m.tx + (hit.x - o.displayOriginX) * m.scaleX, m.ty + (hit.y - o.displayOriginY) * m.scaleY, hit.width * m.scaleX, hit.height * m.scaleY);
    }
    const b = sized.getBounds?.();
    return b && new Phaser.Geom.Rectangle(b.x, b.y, b.width, b.height);
  }

  // ------------------------------------------------------------------ moving and pressing

  private setOn(on: boolean): void {
    if (this.on === on) return;
    this.on = on;
    if (!on) {
      this.unhover();
      this.focus = undefined;
      this.ring.clear();
    }
  }

  /** Moves the focus one step. Returns false if there is nothing to focus (the key is the game's own then). */
  private move(dir: string): boolean {
    const list = this.targets();
    if (!list.length) return false;
    const was = this.on;
    this.setOn(true);
    this.refresh(list);
    // The first press only brings the frame up.
    if (!was || !dir || !this.focus) return true;
    const a = this.focus.box;
    let best: Target | undefined, bestScore = Infinity;
    for (const t of list) {
      if (t.obj === this.focus.obj) continue;
      const dx = t.box.centerX - a.centerX, dy = t.box.centerY - a.centerY;
      const along = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy;
      if (along < 4) continue;
      // Distance off to the side counts only for the part that doesn't overlap.
      const across = dir === 'left' || dir === 'right'
        ? Math.max(0, Math.max(a.y, t.box.y) - Math.min(a.bottom, t.box.bottom))
        : Math.max(0, Math.max(a.x, t.box.x) - Math.min(a.right, t.box.right));
      const score = along + across * 2.5 + Math.abs(dir === 'left' || dir === 'right' ? dy : dx) * 0.15;
      if (score < bestScore) {
        bestScore = score;
        best = t;
      }
    }
    if (best) this.setFocus(best, true);
    return true;
  }

  private setFocus(t: Target, chosen: boolean): void {
    this.focus = t;
    if (!chosen) this.settled = this.time.now + SETTLE;
    this.lastPos = { x: t.box.centerX, y: t.box.centerY };
    if (this.hovered !== t.obj) {
      this.unhover();
      this.hovered = t.obj;
      t.obj.emit('pointerover');
    }
  }

  private unhover(): void {
    if (this.hovered?.active) this.hovered.emit('pointerout');
    this.hovered = undefined;
  }

  /** Keeps the frame on something real: follows its object, or finds a sensible new one when it goes. */
  private refresh(list = this.targets()): void {
    const same = this.focus && list.find((t) => t.obj === this.focus!.obj);
    if (same) this.focus = same;
    else if (!list.length) {
      this.unhover();
      this.focus = undefined;
    } else {
      const dist = (t: Target) => Math.hypot(t.box.centerX - this.lastPos.x, t.box.centerY - this.lastPos.y);
      const near = (ts: Target[]) => ts.reduce((a, b) => (dist(b) < dist(a) ? b : a));
      // The main (green) button of whatever has just appeared, or else whatever is closest. Never a red one.
      const top = list.filter((t) => t.scene === list[0].scene);
      const green = top.filter((t) => t.obj instanceof Button && t.obj.variant === 'green');
      const safe = top.filter((t) => !(t.obj instanceof Button && t.obj.variant === 'red'));
      this.setFocus(near(green.length ? green : safe.length ? safe : top), false);
    }
    this.ring.clear();
    if (!this.focus) return;
    const b = this.focus.box;
    const pulse = 4 + Math.sin(this.time.now / 180) * 1.5;
    this.ring.lineStyle(5, 0x1a0e06, 0.8).strokeRoundedRect(b.x - pulse, b.y - pulse, b.width + pulse * 2, b.height + pulse * 2, 10);
    this.ring.lineStyle(3, 0xffe9a0, 1).strokeRoundedRect(b.x - pulse, b.y - pulse, b.width + pulse * 2, b.height + pulse * 2, 10);
  }

  private press(): void {
    const t = this.focus;
    if (!t || this.time.now < this.settled || !this.usable(t.obj)) return;
    const pointer = t.scene.input.activePointer;
    t.obj.emit('pointerdown', pointer);
    if (t.obj.active) t.obj.emit('pointerup', pointer);
  }

  private back(): void {
    // A magnified close-up, or a stock card, closes first.
    const ask = { handled: false };
    this.game.events.emit('nav-back', ask);
    if (ask.handled) return;
    const b = this.targets().find((t) => t.obj instanceof Button && BACK.test(t.obj.text));
    if (b) {
      this.setOn(true);
      b.obj.emit('pointerup', b.scene.input.activePointer);
    }
  }
}
