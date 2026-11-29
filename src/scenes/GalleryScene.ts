import Phaser from 'phaser';
import { createItemView } from '../art/itemArt';
import type { HatStyle, Look, Outfit, Species } from '../game/customers';
import { ITEM_TYPES, generateItem, type ItemTypeId, type Rarity } from '../game/items';
import { RARITY } from '../theme';
import { txt } from '../ui/text';
import { world } from '../world';
import { setupCamera } from './camera';

/** Dev-only previews: #gallery shows the item close-ups; #people walks a cast of customers through the shop. */
export class GalleryScene extends Phaser.Scene {
  constructor() {
    super('Gallery');
  }

  create(): void {
    setupCamera(this);
    if (location.hash === '#people') this.people();
    else this.items();
  }

  private items(): void {
    this.add.rectangle(0, 0, 1280, 720, 0x0a0604, 0.8).setOrigin(0);
    const types = Object.keys(ITEM_TYPES) as ItemTypeId[];
    types.forEach((typeId, col) => {
      for (let row = 0; row < 4; row++) {
        const item = generateItem(50);
        item.typeId = typeId;
        item.rarity = row as Rarity;
        item.condition = row === 0 ? 0.5 : 1;
        item.isFake = false;
        item.badChecks = row === 1 && col % 2 === 0 ? ['craft'] : [];
        const step = 1200 / types.length;
        const v = createItemView(this, item, Math.min(0.8, step / 170));
        v.setPosition(40 + step / 2 + col * step, 100 + row * 158);
        const label = `${RARITY[item.rarity].name}${row === 0 ? ', battered' : ''}${item.badChecks.length ? ', shoddy fake' : ''}`;
        txt(this, v.x, v.y + 62, label, 11, '#e8d8b0', { align: 'center', wordWrap: { width: 1200 / types.length - 6 } }).setOrigin(0.5, 0);
      }
    });
  }

  /** Cycles through one customer of each species so the sprites can be checked in the shop. */
  private people(): void {
    const species: Species[] = ['human', 'elf', 'dwarf', 'goblin', 'automaton'];
    const outfits: Outfit[] = ['frock', 'robe', 'apron', 'aviator', 'frock'];
    const hats: HatStyle[] = ['top', 'hood', 'goggles', 'none', 'bowler'];
    let i = 0;
    const next = () => {
      const k = i++ % species.length;
      const look: Look = {
        species: species[k], outfit: outfits[k], hat: hats[k],
        skin: [0xe0b48f, 0xf3e0cc, 0xd09474, 0x7c9c5a, 0xd8a845][k],
        coat: [0x6a2a2a, 0x2a3c5e, 0x3a4a2c, 0x4a3460, 0x24504a][k],
        trim: [0xc9a14a, 0x7a4f9a, 0xa8442f, 0x3f6f8f, 0xd8d0c0][k],
        hair: [0x5a3a1e, 0xe8e0d0, 0xa8482a, 0x1a1a1a, 0x000000][k],
        eyes: [0x4a7a9a, 0x7a5aa0, 0x5a8a4a, 0x8a6a2a, 0x6fe0ff][k],
        hairStyle: k % 3, mustache: k === 0 || k === 2, beard: k === 2, monocle: false, shifty: k === 3,
        build: species[k] === 'dwarf' ? 1.18 : 1,
      };
      world().spawnCustomer(look, () => this.time.delayedCall(1500, () => world().customerLeave(next)));
    };
    world().setKeeper({
      species: 'human', outfit: 'apron', skin: 0xe0b48f, coat: 0x6a3a1a, trim: 0x3f6f8f, hair: 0xa8482a, eyes: 0x4a7a9a,
      hairStyle: 1, hat: 'goggles', mustache: false, beard: false, monocle: false, shifty: false, build: 1,
    });
    next();
  }
}
