import Phaser from 'phaser';
import { playMusic } from '../audio/music';
import { RES } from '../art/canvas';
import { PANEL_PAD, parchmentPanel } from '../art/uiArt';
import { COATS, EYES, HAIR, SKINS, TRIMS, type HatStyle, type Look, type Outfit, type Species } from '../game/customers';
import { pick } from '../game/rng';
import { clearSave, defaultPlayer, load, newGame, save, type Player } from '../game/state';
import { HEIGHT, INK, INK_SOFT, WIDTH } from '../theme';
import { Button } from '../ui/Button';
import { head, txt } from '../ui/text';
import { world } from '../world';
import { FH, FRAME_COUNT, FW, characterSheet } from '../world/characters';
import { setupCamera } from './camera';

export interface CreatorData {
  /** 'new' starts a fresh game afterwards; 'edit' updates the saved shopkeeper. */
  mode: 'new' | 'edit';
}

const SPECIES: [Species, string][] = [['human', 'Human'], ['elf', 'Elf'], ['dwarf', 'Dwarf'], ['goblin', 'Goblin'], ['automaton', 'Automaton']];
const OUTFITS: [Outfit, string][] = [['apron', "Tinker's Apron"], ['frock', 'Frock Coat'], ['aviator', 'Aviator Jacket'], ['robe', 'Mage Robe']];
const HATS: [HatStyle, string][] = [['goggles', 'Goggles'], ['top', 'Top Hat'], ['bowler', 'Bowler'], ['cap', 'Flat Cap'], ['hood', 'Hood'], ['none', 'None']];
const HAIRSTYLES = ['Short', 'Swept Back', 'Long'];
const FACIAL = ['None', 'Moustache', 'Beard', 'Both'];

interface Row {
  label: string;
  /** Returns the current display (text, or a colour swatch). */
  value(): string | number;
  step(dir: 1 | -1): void;
  hidden?(): boolean;
}

function cycle<T>(list: readonly T[], current: T, dir: 1 | -1): T {
  const i = Math.max(0, list.indexOf(current));
  return list[(i + dir + list.length) % list.length];
}

/** Design your shopkeeper: a live HD-2D sprite preview with layered options. */
export class CreatorScene extends Phaser.Scene {
  private mode: CreatorData['mode'] = 'new';
  private player!: Player;
  private preview!: Phaser.GameObjects.Sprite;
  private rows: { row: Row; text: Phaser.GameObjects.Text; swatch: Phaser.GameObjects.Graphics; parts: Phaser.GameObjects.GameObject[] }[] = [];
  private nameInput?: HTMLInputElement;
  private nameLabel!: Phaser.GameObjects.Text;
  private sheetKey = '';
  private sheetCount = 0;
  private walking = false;

  constructor() {
    super('Creator');
  }

  init(data: CreatorData): void {
    this.mode = data?.mode ?? 'new';
    this.rows = [];
  }

  create(): void {
    playMusic('title');
    setupCamera(this);
    const saved = load();
    this.player = structuredClone(this.mode === 'edit' && saved ? saved.player : defaultPlayer());
    this.add.rectangle(0, 0, WIDTH, HEIGHT, 0x0a0604, 0.55).setOrigin(0);

    head(this, WIDTH / 2, 44, this.mode === 'new' ? 'Who Keeps the Shop?' : 'Your Shopkeeper', 30, '#f0d58a', {
      stroke: '#1a0e06', strokeThickness: 6, shadow: { offsetX: 0, offsetY: 2, color: '#000', blur: 6, fill: true },
    }).setOrigin(0.5);

    // Preview panel
    const px = 70, py = 86, pw = 400, ph = 560;
    this.add.image(px - PANEL_PAD, py - PANEL_PAD, parchmentPanel(this, pw, ph)).setOrigin(0).setScale(1 / RES);
    const floor = this.add.graphics();
    floor.fillStyle(0x3a2414, 0.25).fillEllipse(px + pw / 2, py + 450, 220, 34);
    this.preview = this.add.sprite(px + pw / 2, py + 470, '__DEFAULT').setOrigin(0.5, 1).setScale(5);
    this.nameLabel = head(this, px + pw / 2, py + 500, '', 24, '#5a3610').setOrigin(0.5);
    txt(this, px + pw / 2, py + 530, 'Tap the figure to see them walk', 14, INK_SOFT, { fontStyle: 'italic' }).setOrigin(0.5);
    this.preview.setInteractive({ useHandCursor: true }).on('pointerup', () => this.toggleWalk());

    // Options panel
    const ox = 510, oy = 86, ow = 700, oh = 560;
    this.add.image(ox - PANEL_PAD, oy - PANEL_PAD, parchmentPanel(this, ow, oh)).setOrigin(0).setScale(1 / RES);
    const L = (): Look => this.player.look;
    const palette = (list: number[], key: 'skin' | 'hair' | 'eyes' | 'coat' | 'trim'): Row['step'] => (dir) => {
      L()[key] = cycle(list, L()[key], dir);
    };
    const rows: Row[] = [
      { label: 'Species', value: () => SPECIES.find((s) => s[0] === L().species)![1], step: (d) => this.setSpecies(cycle(SPECIES.map((s) => s[0]), L().species, d)) },
      { label: 'Skin', value: () => L().skin, step: (d) => palette(SKINS[L().species], 'skin')(d), hidden: () => L().species === 'automaton' },
      { label: 'Hair Style', value: () => HAIRSTYLES[L().hairStyle], step: (d) => { L().hairStyle = (L().hairStyle + d + 3) % 3; }, hidden: () => L().species === 'automaton' || L().species === 'goblin' },
      { label: 'Hair Colour', value: () => L().hair, step: palette(HAIR, 'hair'), hidden: () => L().species === 'automaton' },
      { label: 'Eyes', value: () => L().eyes, step: (d) => palette(L().species === 'automaton' ? [0x6fe0ff, 0xffb347, 0x9cff8a] : EYES, 'eyes')(d) },
      { label: 'Outfit', value: () => OUTFITS.find((o) => o[0] === L().outfit)![1], step: (d) => { L().outfit = cycle(OUTFITS.map((o) => o[0]), L().outfit, d); } },
      { label: 'Coat Colour', value: () => L().coat, step: palette(COATS, 'coat') },
      { label: 'Trim Colour', value: () => L().trim, step: palette(TRIMS, 'trim') },
      { label: 'Headwear', value: () => HATS.find((h) => h[0] === L().hat)![1], step: (d) => { L().hat = cycle(HATS.map((h) => h[0]), L().hat, d); } },
      {
        label: 'Facial Hair', value: () => FACIAL[(L().mustache ? 1 : 0) + (L().beard ? 2 : 0)],
        step: (d) => {
          const v = ((L().mustache ? 1 : 0) + (L().beard ? 2 : 0) + d + 4) % 4;
          L().mustache = (v & 1) === 1;
          L().beard = (v & 2) === 2;
        },
        hidden: () => L().species === 'automaton',
      },
      { label: 'Monocle', value: () => (L().monocle ? 'Yes' : 'No'), step: () => { L().monocle = !L().monocle; } },
    ];

    head(this, ox + 40, oy + 40, 'Name', 16, '#7a4a18');
    this.createNameInput(ox + 300, oy + 40);
    rows.forEach((row, i) => this.addRow(row, ox, oy + 80 + i * 38, ow));

    this.add.existing(new Button(this, ox + 170, oy + oh - 46, { w: 220, h: 50, label: 'Randomise', size: 17, onClick: () => this.randomise() }));
    this.add.existing(new Button(this, ox + ow - 170, oy + oh - 46, {
      w: 260, h: 54, label: this.mode === 'new' ? 'Open the Shop' : 'Save & Return', size: 19, variant: 'green', onClick: () => this.confirm(),
    }));
    if (this.mode === 'edit') {
      this.add.existing(new Button(this, WIDTH - 90, 44, { w: 140, h: 40, label: 'Cancel', size: 15, variant: 'red', onClick: () => this.leave('Title') }));
    }

    this.refresh();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.removeNameInput());
    this.cameras.main.fadeIn(400, 0, 0, 0);
  }

  private addRow(row: Row, ox: number, y: number, ow: number): void {
    const parts: Phaser.GameObjects.GameObject[] = [];
    parts.push(txt(this, ox + 40, y, row.label, 19, INK_SOFT).setOrigin(0, 0.5));
    const cx = ox + 460;
    const left = new Button(this, cx - 150, y, { w: 44, h: 34, label: '<', size: 18, onClick: () => this.change(row, -1) });
    const right = new Button(this, cx + 150, y, { w: 44, h: 34, label: '>', size: 18, onClick: () => this.change(row, 1) });
    this.add.existing(left);
    this.add.existing(right);
    parts.push(left, right);
    const text = txt(this, cx, y, '', 19, INK, { fontStyle: '600' }).setOrigin(0.5);
    const swatch = this.add.graphics({ x: cx, y });
    parts.push(text, swatch);
    const line = this.add.graphics();
    line.lineStyle(1, 0x8a6a40, 0.25).lineBetween(ox + 36, y + 20, ox + ow - 36, y + 20);
    parts.push(line);
    this.rows.push({ row, text, swatch, parts });
  }

  private change(row: Row, dir: 1 | -1): void {
    row.step(dir);
    this.refresh();
  }

  private setSpecies(s: Species): void {
    const L = this.player.look;
    L.species = s;
    L.skin = SKINS[s][0];
    if (s === 'automaton') L.eyes = 0x6fe0ff;
    else if (!EYES.includes(L.eyes)) L.eyes = EYES[0];
    if (s === 'dwarf') L.beard = true;
    L.build = s === 'dwarf' ? 1.18 : s === 'elf' ? 0.9 : 1;
  }

  private randomise(): void {
    const s = pick(SPECIES)[0];
    this.setSpecies(s);
    const L = this.player.look;
    Object.assign(L, {
      skin: pick(SKINS[s]), hair: pick(HAIR), eyes: s === 'automaton' ? pick([0x6fe0ff, 0xffb347, 0x9cff8a]) : pick(EYES),
      hairStyle: Math.floor(Math.random() * 3), outfit: pick(OUTFITS)[0], coat: pick(COATS), trim: pick(TRIMS), hat: pick(HATS)[0],
      mustache: Math.random() < 0.3, beard: s === 'dwarf' || Math.random() < 0.15, monocle: Math.random() < 0.2,
    } satisfies Partial<Look>);
    this.refresh();
  }

  /** Repaints the preview sprite, the live shopkeeper in the 3D shop, and every option row. */
  private refresh(): void {
    const look = this.player.look;
    const key = `creator-${++this.sheetCount}`;
    const sheet = characterSheet(look);
    const tex = this.textures.addCanvas(key, sheet)!;
    for (let i = 0; i < FRAME_COUNT; i++) tex.add(i, 0, i * FW, 0, FW, FH);
    tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
    this.preview.setTexture(key, 0);
    // Swap the animation over to the new sheet before freeing the old one.
    const old = this.sheetKey;
    this.sheetKey = key;
    this.animate();
    if (old && this.textures.exists(old)) this.textures.remove(old);
    world().setKeeper(look);
    this.nameLabel.setText(this.player.name || 'Shopkeeper');

    for (const r of this.rows) {
      const hidden = r.row.hidden?.() ?? false;
      for (const p of r.parts) (p as unknown as Phaser.GameObjects.Components.Visible).setVisible(!hidden);
      if (hidden) continue;
      const v = r.row.value();
      r.swatch.clear();
      if (typeof v === 'number') {
        r.text.setText('');
        r.swatch.fillStyle(0x3a2410, 1).fillCircle(0, 0, 14);
        r.swatch.fillStyle(v, 1).fillCircle(0, 0, 11.5);
        r.swatch.fillStyle(0xffffff, 0.35).fillCircle(-4, -4, 3.5);
      } else {
        r.text.setText(v);
      }
    }
  }

  private toggleWalk(): void {
    this.walking = !this.walking;
    this.animate();
  }

  private animate(): void {
    this.preview.stop();
    this.preview.setTexture(this.sheetKey, 0);
    this.anims.remove('creator-anim');
    const frames = this.walking ? [2, 3, 4, 5] : [0, 1];
    this.anims.create({
      key: 'creator-anim',
      frames: frames.map((f) => ({ key: this.sheetKey, frame: f })),
      frameRate: this.walking ? 8 : 1.5,
      repeat: -1,
    });
    this.preview.play('creator-anim');
  }

  // ----- name field (a real text input positioned over the canvas) -----

  private createNameInput(x: number, y: number): void {
    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = 18;
    input.value = this.player.name === 'Shopkeeper' ? '' : this.player.name;
    input.placeholder = 'Shopkeeper';
    Object.assign(input.style, {
      position: 'fixed', zIndex: '5', border: '2px solid #8a6420', borderRadius: '6px', background: '#f6ecd2',
      color: '#2b1a0e', fontFamily: '"EB Garamond", Georgia, serif', fontWeight: '600', textAlign: 'center', outline: 'none',
      padding: '0',
    } satisfies Partial<CSSStyleDeclaration>);
    input.addEventListener('input', () => {
      this.player.name = input.value.trim() || 'Shopkeeper';
      this.nameLabel.setText(this.player.name);
    });
    input.addEventListener('keydown', (e) => e.stopPropagation());
    document.body.appendChild(input);
    this.nameInput = input;
    const place = () => {
      const r = this.game.canvas.getBoundingClientRect();
      const s = r.width / WIDTH;
      Object.assign(input.style, {
        left: `${r.left + (x - 160) * s}px`, top: `${r.top + (y - 17) * s}px`, width: `${320 * s}px`, height: `${34 * s}px`, fontSize: `${20 * s}px`,
      });
    };
    place();
    this.scale.on(Phaser.Scale.Events.RESIZE, place);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off(Phaser.Scale.Events.RESIZE, place));
  }

  private removeNameInput(): void {
    this.nameInput?.remove();
    this.nameInput = undefined;
  }

  private confirm(): void {
    if (this.mode === 'new') {
      clearSave();
      const state = newGame();
      state.player = this.player;
      save(state);
      this.registry.set('state', state);
      this.leave('Letter');
    } else {
      const state = load() ?? newGame();
      state.player = this.player;
      save(state);
      this.registry.set('state', state);
      this.leave('Title');
    }
  }

  private leave(to: 'Letter' | 'Title'): void {
    this.removeNameInput();
    this.cameras.main.fadeOut(400, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start(to, to === 'Letter' ? { kind: 'intro' } : undefined));
  }
}
