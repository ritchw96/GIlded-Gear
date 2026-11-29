import type { Item } from '../game/items';
import { seeded } from '../game/rng';
import { RARITY } from '../theme';
import { ShadedSprite, mixc, ramp } from './shaded';

export const ICON = 24;

/**
 * An HD-2D pixel icon for an item (counter and shelves), shaded with the same volumetric
 * renderer as the characters. Shoddy forgeries use a duller alloy, rare pieces glow.
 */
export function itemIcon(item: Item): HTMLCanvasElement {
  const S = new ShadedSprite(ICON, ICON);
  const shoddy = item.badChecks.includes('craft');
  const glowCol = RARITY[item.rarity].glow;
  const gold = S.material(ramp(shoddy ? 0x9a9248 : 0xd8a845, 'metal'));
  const copper = S.material(ramp(shoddy ? 0x8a7a48 : 0xc56e3e, 'metal'));
  const steel = S.material(ramp(0xaab4be, 'metal'));
  const glow = S.material(ramp(shoddy ? mixc(glowCol, 0x807860, 0.5) : glowCol, 'glow'));
  const cream = S.material(ramp(0xf2e8d0));
  const leather = S.material(ramp(0x6a3e20));
  const glass = S.material(ramp(0xb8dce8, 'glow'));
  const dark = 0x241810;

  switch (item.typeId) {
    case 'watch':
      for (let i = 0; i < 4; i++) S.ellipse(4.5 + i * 1.6, 4 - (i % 2) * 0.8, 0.9, 0.8, gold);
      S.capsule(12, 3.2, 1.4, 12, 5.6, 1.3, gold);
      S.ellipse(12, 13.5, 8.2, 8.2, gold);
      S.ellipse(12, 13.5, 6, 6, cream, { bias: 0.35 });
      for (const [x, y] of [[12, 8.5], [17, 13.5], [12, 18.5], [7, 13.5]]) S.dot(x, y, dark);
      for (const [x, y] of [[12, 12.5], [12, 11.5], [13, 14], [14, 14.5]]) S.dot(x, y, dark);
      if (item.rarity >= 1) S.ellipse(12, 2.5, 1.2, 1.2, glow);
      break;
    case 'compass':
      S.ellipse(12, 6, 8.4, 4, gold, { bias: -0.25 });
      S.ellipse(12, 14, 8.4, 8.4, gold);
      S.ellipse(12, 14, 6.2, 6.2, cream, { bias: 0.3 });
      for (const [x, y] of [[12, 10], [12, 11], [12, 12]]) S.dot(x, y, 0xd8402a);
      for (const [x, y] of [[12, 15], [12, 16], [12, 17]]) S.dot(x, y, 0x6a747e);
      S.dot(12, 13.5, 0xf0c050);
      break;
    case 'lantern':
      S.capsule(12, 1.5, 1.4, 12, 3, 1.4, copper);
      S.ellipse(12, 6.5, 7, 3.5, copper, { clip: (_x, y) => y <= 7 });
      S.poly([[6, 7], [18, 7], [18, 18], [6, 18]], glass, { bias: -0.2 });
      S.ellipse(12, 12.5, 3, 4.2, glow, { bias: 0.3 });
      S.capsule(6.2, 7, 1, 6.2, 18, 1, copper);
      S.capsule(17.8, 7, 1, 17.8, 18, 1, copper);
      S.ellipse(12, 19.5, 7.5, 2.2, copper);
      S.dot(11, 11, 0xffffff);
      break;
    case 'bird':
      S.capsule(12, 17, 0.9, 12, 21, 0.9, gold);
      S.ellipse(12, 21.5, 6, 1.4, gold);
      for (let i = 0; i < 3; i++) S.capsule(7, 12, 1.2, 1.5, 10 + i * 2.4, 0.5, i % 2 ? gold : copper);
      S.ellipse(10.5, 12.5, 6.2, 4.6, gold);
      S.ellipse(9.5, 12, 3.6, 2.6, copper, { bias: 0.1 });
      S.ellipse(16, 7.5, 3.6, 3.4, gold);
      S.capsule(19, 7.5, 1, 22, 8, 0.4, steel);
      S.dot(17, 7, mixc(glowCol, 0xffffff, 0.3));
      break;
    case 'dagger':
      S.capsule(18.5, 3, 0.4, 11, 13.5, 2, steel, { bias: 0.15 });
      for (const [x, y] of [[16, 7], [14.5, 9], [13, 11]]) S.dot(x, y, mixc(glowCol, 0xffffff, 0.35));
      S.capsule(7.5, 12, 1.2, 14, 17, 1.2, gold);
      S.capsule(10, 15.5, 1.4, 5.5, 20, 1.4, leather);
      S.ellipse(4.5, 21, 1.8, 1.8, gold);
      S.dot(4.5, 21, mixc(glowCol, 0xffffff, 0.2));
      break;
    case 'goggles':
      S.poly([[1, 11], [23, 11], [23, 14], [1, 14]], leather);
      for (const x of [7, 17]) {
        S.ellipse(x, 12.5, 5, 5, gold);
        S.ellipse(x, 12.5, 3.1, 3.1, S.material(ramp(mixc(0x2a6070, glowCol, 0.4), 'glow')), { noEdge: true });
        S.dot(x - 1, 11, 0xffffff);
      }
      S.capsule(10.5, 12.5, 0.9, 13.5, 12.5, 0.9, gold);
      break;
    case 'flask':
      S.capsule(12, 2, 1.8, 12, 4, 1.8, S.material(ramp(0x9a6b3e)));
      S.capsule(12, 5, 1.8, 12, 9, 1.8, glass);
      S.ellipse(12, 15.5, 7.4, 7.2, glass, { bias: -0.1 });
      S.ellipse(12, 15.5, 6.4, 6.2, glow, { clip: (_x, y) => y >= 15, noEdge: true, bias: 0.2 });
      S.capsule(9, 6, 1, 15, 6, 1, gold);
      S.dot(8.5, 12, 0xffffff);
      S.dot(8.5, 13, 0xeefaff);
      break;
    case 'musicbox': {
      const wood = S.material(ramp(0x7a3c1c));
      const velvet = S.material(ramp(0x8a1e2a));
      S.poly([[5, 4], [19, 4], [20, 11], [4, 11]], wood, { bias: 0.2 });
      S.poly([[6, 5.5], [18, 5.5], [18.8, 10], [5.2, 10]], velvet, { bias: -0.1 });
      S.poly([[3, 12], [21, 12], [21, 20], [3, 20]], wood);
      S.capsule(3.5, 12, 0.7, 20.5, 12, 0.7, gold);
      S.capsule(3.5, 19.5, 0.7, 20.5, 19.5, 0.7, gold);
      S.capsule(8, 10.8, 1, 16, 10.8, 1, gold, { bias: 0.2 });
      S.dot(12, 16, dark);
      S.dot(12, 17, dark);
      S.capsule(21, 16, 0.6, 23, 16, 0.6, gold);
      S.dot(23, 15, 0xf0c050);
      if (item.rarity >= 2) S.ellipse(12, 7.5, 1.4, 1.4, glow);
      break;
    }
    case 'telescope':
      S.capsule(3, 20, 2.6, 9, 14.5, 2.4, gold);
      S.capsule(9, 14.5, 2, 15, 9.5, 2, leather);
      S.capsule(10, 13.6, 2.1, 11, 12.8, 2.1, gold);
      S.capsule(15, 9.5, 1.6, 20.5, 4.5, 1.6, gold);
      S.ellipse(21, 4, 1.8, 1.8, glass);
      S.dot(20.5, 3.5, 0xffffff);
      S.ellipse(2.5, 20.5, 1.2, 1.2, S.material(ramp(0x3a2a1a)));
      if (item.rarity >= 2) S.dot(12.5, 11.5, mixc(glowCol, 0xffffff, 0.3));
      break;
    case 'pistol': {
      const walnut = S.material(ramp(0x6a3a18));
      S.capsule(9, 13, 2, 5, 21, 2.2, walnut);
      S.capsule(8, 9, 1.3, 22, 9, 1.3, steel, { bias: 0.15 });
      S.ellipse(10, 10.5, 3.6, 3.2, gold);
      S.ellipse(12, 15.5, 1.6, 1.6, gold, { noEdge: true });
      S.capsule(7.5, 7, 0.7, 6, 5, 0.7, steel);
      S.ellipse(12, 6.5, 1.4, 1.6, glow);
      S.dot(22, 9, dark);
      break;
    }
  }
  // Scuffs and tarnish on worn pieces
  if (item.condition < 0.8) {
    const r = seeded(item.seed);
    const n = item.condition < 0.6 ? 4 : 2;
    for (let i = 0; i < n; i++) S.dot(6 + r() * 12, 8 + r() * 10, 0x4a5a30);
  }
  return S.render(0xffc080).toCanvas();
}
