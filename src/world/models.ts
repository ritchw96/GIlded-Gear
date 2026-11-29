import * as THREE from 'three';
import { hallmark, type Item } from '../game/items';
import { seeded } from '../game/rng';
import { RARITY } from '../theme';

/**
 * Procedural 3D models of shop items for the inspection minigame. Each model carries two
 * hotspots: the hallmark plate (read with the loupe) and the guild sigil (revealed by the
 * aether lamp). Hotspots are often on the back or underside, so the player has to search.
 */
export interface ItemModel {
  group: THREE.Group;
  hallmark: THREE.Mesh;
  sigil: THREE.Mesh;
  /** Lights that belong to the model (glowing cores). */
  lights: THREE.Light[];
  hallmarkCanvas: HTMLCanvasElement;
}

type MetalKind = 'gold' | 'copper' | 'steel' | 'iron';
const METAL: Record<MetalKind, number> = { gold: 0xd8a845, copper: 0xc56e3e, steel: 0xb8c2cc, iron: 0x4a4642 };

function canvasTex(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function canvas(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  return c;
}

// ------------------------------------------------------------------ textures

export function hallmarkCanvas(item: Item): HTMLCanvasElement {
  const h = hallmark(item);
  return canvas(512, 180, (x) => {
    const g = x.createLinearGradient(0, 0, 0, 180);
    g.addColorStop(0, '#e8c870');
    g.addColorStop(0.5, '#b8882e');
    g.addColorStop(1, '#7a5418');
    x.fillStyle = g;
    x.fillRect(0, 0, 512, 180);
    // brushed lines
    for (let i = 0; i < 180; i += 2) {
      x.fillStyle = `rgba(255,240,200,${0.05 + (i % 6) * 0.01})`;
      x.fillRect(0, i, 512, 1);
    }
    x.strokeStyle = 'rgba(60,35,5,0.8)';
    x.lineWidth = 6;
    x.strokeRect(10, 10, 492, 160);
    if (h.blurred) x.filter = 'blur(5px)';
    const ink = h.blurred ? 'rgba(70,40,8,0.45)' : 'rgba(50,28,4,0.95)';
    x.fillStyle = ink;
    x.font = '700 50px Cinzel, Georgia, serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(h.text.toUpperCase(), 256, 78, 460);
    x.font = '600 26px Cinzel, Georgia, serif';
    x.fillText('· GUILD ASSAYED ·', 256, 132);
    // engraving highlight
    x.globalCompositeOperation = 'lighter';
    x.fillStyle = h.blurred ? 'rgba(0,0,0,0)' : 'rgba(255,240,190,0.25)';
    x.fillText('· GUILD ASSAYED ·', 256, 134);
    x.font = '700 50px Cinzel, Georgia, serif';
    x.fillText(h.text.toUpperCase(), 256, 80, 460);
    x.filter = 'none';
  });
}

function sigilCanvas(item: Item): HTMLCanvasElement {
  const shoddy = item.badChecks.includes('craft');
  return canvas(256, 256, (x) => {
    x.translate(128, 128);
    if (shoddy) {
      // Crude casting seams and file marks glow under aether light
      x.strokeStyle = 'rgba(255,80,50,0.95)';
      x.shadowColor = '#ff4020';
      x.shadowBlur = 14;
      x.lineWidth = 5;
      const r = seeded(item.seed + 77);
      for (let k = 0; k < 3; k++) {
        x.beginPath();
        let px = -110 + r() * 40, py = -80 + k * 70 + r() * 20;
        x.moveTo(px, py);
        for (let i = 0; i < 7; i++) {
          px += 30 + r() * 10;
          py += (r() - 0.5) * 40;
          x.lineTo(px, py);
        }
        x.stroke();
      }
    } else {
      // The guild's hidden sigil: a gear inside a rune ring
      x.strokeStyle = 'rgba(120,240,255,0.95)';
      x.fillStyle = 'rgba(120,240,255,0.95)';
      x.shadowColor = '#40e0ff';
      x.shadowBlur = 16;
      x.lineWidth = 6;
      x.beginPath();
      x.arc(0, 0, 100, 0, Math.PI * 2);
      x.stroke();
      x.lineWidth = 4;
      x.beginPath();
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const rr = i % 2 ? 46 : 60;
        x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      x.closePath();
      x.stroke();
      x.beginPath();
      x.arc(0, 0, 16, 0, Math.PI * 2);
      x.stroke();
      x.font = '700 22px Cinzel, Georgia, serif';
      x.textAlign = 'center';
      const runes = 'ᚠᚢᚦᚨᚱᚲᚷᚹ';
      for (let i = 0; i < 8; i++) {
        x.save();
        x.rotate((i / 8) * Math.PI * 2);
        x.fillText(runes[i], 0, -74);
        x.restore();
      }
    }
  });
}

function dialCanvas(kind: 'watch' | 'compass', rarity: number): HTMLCanvasElement {
  return canvas(512, 512, (x) => {
    x.translate(256, 256);
    const g = x.createRadialGradient(-60, -60, 10, 0, 0, 256);
    g.addColorStop(0, '#fffaf0');
    g.addColorStop(0.75, '#efe2c4');
    g.addColorStop(1, '#c8ae80');
    x.fillStyle = g;
    x.beginPath();
    x.arc(0, 0, 256, 0, Math.PI * 2);
    x.fill();
    x.strokeStyle = '#3a2a1a';
    x.fillStyle = '#2a1a0e';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    if (kind === 'watch') {
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * Math.PI * 2;
        x.lineWidth = i % 5 ? 2 : 6;
        x.beginPath();
        x.moveTo(Math.cos(a) * (i % 5 ? 218 : 200), Math.sin(a) * (i % 5 ? 218 : 200));
        x.lineTo(Math.cos(a) * 236, Math.sin(a) * 236);
        x.stroke();
      }
      x.font = '700 52px Cinzel, Georgia, serif';
      const nums = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
      nums.forEach((n, i) => {
        const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
        x.save();
        x.translate(Math.cos(a) * 160, Math.sin(a) * 160);
        x.rotate(a + Math.PI / 2);
        x.fillText(n, 0, 0);
        x.restore();
      });
      if (rarity >= 1) {
        x.fillStyle = '#1a1008';
        x.beginPath();
        x.arc(0, 80, 52, 0, Math.PI * 2);
        x.fill();
        x.strokeStyle = '#d8a845';
        x.lineWidth = 6;
        x.stroke();
      }
    } else {
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * Math.PI * 2;
        x.lineWidth = i % 9 ? 2 : 5;
        x.beginPath();
        x.moveTo(Math.cos(a) * 214, Math.sin(a) * 214);
        x.lineTo(Math.cos(a) * 236, Math.sin(a) * 236);
        x.stroke();
      }
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
        const len = i % 2 ? 110 : 180;
        x.fillStyle = i === 0 ? '#b8402c' : i % 2 ? '#8a7a5a' : '#5a4430';
        x.beginPath();
        x.moveTo(Math.cos(a) * len, Math.sin(a) * len);
        x.lineTo(Math.cos(a + 0.25) * 30, Math.sin(a + 0.25) * 30);
        x.lineTo(Math.cos(a - 0.25) * 30, Math.sin(a - 0.25) * 30);
        x.fill();
      }
      x.fillStyle = '#2a1a0e';
      x.font = '700 48px Cinzel, Georgia, serif';
      [['N', 0, -205], ['E', 205, 0], ['S', 0, 205], ['W', -205, 0]].forEach(([s, px, py]) => x.fillText(s as string, px as number, py as number));
    }
  });
}

function runeCanvas(glow: number, faint: boolean): HTMLCanvasElement {
  return canvas(64, 512, (x) => {
    const c = `#${glow.toString(16).padStart(6, '0')}`;
    x.strokeStyle = c;
    x.shadowColor = c;
    x.shadowBlur = faint ? 2 : 12;
    x.globalAlpha = faint ? 0.35 : 1;
    x.lineWidth = 5;
    x.lineCap = 'round';
    const glyphs: [number, number][][] = [
      [[32, 10], [32, 50], [48, 30]], [[18, 14], [32, 46], [46, 14]], [[32, 8], [32, 52], [16, 30], [48, 30]],
      [[20, 10], [44, 30], [20, 50]], [[32, 8], [46, 24], [32, 40], [46, 54]],
    ];
    glyphs.forEach((g, i) => {
      x.beginPath();
      g.forEach(([gx, gy], j) => (j ? x.lineTo(gx, gy + 40 + i * 90) : x.moveTo(gx, gy + 40 + i * 90)));
      x.stroke();
    });
  });
}

// ------------------------------------------------------------------ builder

class Builder {
  readonly group = new THREE.Group();
  readonly lights: THREE.Light[] = [];
  readonly shoddy: boolean;
  readonly glow: number;

  constructor(readonly item: Item) {
    this.shoddy = item.badChecks.includes('craft');
    this.glow = RARITY[item.rarity].glow;
  }

  metal(kind: MetalKind, rough = 0.28): THREE.MeshStandardMaterial {
    let color = METAL[kind];
    let roughness = rough + (this.item.condition < 0.6 ? 0.2 : this.item.condition < 0.8 ? 0.1 : 0);
    if (this.shoddy && kind !== 'steel') {
      color = new THREE.Color(color).lerp(new THREE.Color(0x8a8a40), 0.4).getHex();
      roughness += 0.3;
    }
    return new THREE.MeshStandardMaterial({ color, metalness: 1, roughness: Math.min(0.95, roughness) });
  }

  mat(color: number, extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0, ...extra });
  }

  glass(tint = 0xd8f0ff): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({ color: tint, metalness: 0.1, roughness: 0.05, transparent: true, opacity: 0.22, depthWrite: false });
  }

  glowMat(intensity = 2): THREE.MeshStandardMaterial {
    const c = this.shoddy ? new THREE.Color(this.glow).lerp(new THREE.Color(0x706050), 0.6) : new THREE.Color(this.glow);
    return new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: this.shoddy ? intensity * 0.3 : intensity, roughness: 0.3 });
  }

  add<T extends THREE.Object3D>(o: T, pos: [number, number, number] = [0, 0, 0], rot: [number, number, number] = [0, 0, 0]): T {
    o.position.set(...pos);
    o.rotation.set(...rot);
    this.group.add(o);
    return o;
  }

  mesh(geo: THREE.BufferGeometry, mat: THREE.Material, pos?: [number, number, number], rot?: [number, number, number]): THREE.Mesh {
    return this.add(new THREE.Mesh(geo, mat), pos, rot);
  }

  coreLight(pos: [number, number, number], strength = 3): void {
    if (this.shoddy) strength *= 0.3;
    const l = new THREE.PointLight(this.glow, strength, 3, 2);
    l.position.set(...pos);
    this.group.add(l);
    this.lights.push(l);
  }

  /**
   * Places a hotspot plane at pos, facing along normal. up is the direction the top of the text points
   * (defaults to world up; pass another for plates lying flat, where world up is undefined).
   */
  plate(tex: THREE.Texture, w: number, h: number, pos: THREE.Vector3, normal: THREE.Vector3, sigil: boolean, up = new THREE.Vector3(0, 1, 0)): THREE.Mesh {
    const mat = sigil
      ? new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
      : new THREE.MeshStandardMaterial({ map: tex, metalness: 0.85, roughness: 0.35 });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.copy(pos).addScaledVector(normal, 0.006);
    m.up.copy(up);
    m.lookAt(m.position.clone().add(normal));
    m.userData.hotspot = sigil ? 'sigil' : 'hallmark';
    this.group.add(m);
    return m;
  }

  /**
   * A hallmark band wrapped around a round surface (a plinth or base), so it sits flush instead of floating
   * off the curve. Built facing +Z, then turned to the front or back; rTop/rBottom follow a tapered side.
   */
  curvedPlate(tex: THREE.Texture, rTop: number, rBottom: number, w: number, h: number, y: number, back: boolean): THREE.Mesh {
    const r = (rTop + rBottom) / 2;
    const th = w / r;
    const geo = new THREE.CylinderGeometry(rTop + 0.006, rBottom + 0.006, h, 24, 1, true, -th / 2, th);
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, metalness: 0.85, roughness: 0.35 }));
    m.position.y = y;
    m.rotation.y = back ? Math.PI : 0;
    m.userData.hotspot = 'hallmark';
    this.group.add(m);
    return m;
  }
}

export function buildItemModel(item: Item): ItemModel {
  const B = new Builder(item);
  const r = seeded(item.seed + 3);
  const back = r() < 0.7; // hallmark usually hides on the back
  const hcan = hallmarkCanvas(item);
  const htex = canvasTex(hcan);
  const stex = canvasTex(sigilCanvas(item));
  let hallmarkMesh!: THREE.Mesh;
  let sigilMesh!: THREE.Mesh;
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const gold = B.metal('gold');

  switch (item.typeId) {
    case 'watch':
    case 'compass': {
      const isWatch = item.typeId === 'watch';
      B.mesh(new THREE.CylinderGeometry(1, 1, 0.32, 64), gold, [0, 0, 0], [Math.PI / 2, 0, 0]);
      for (const z of [0.16, -0.16]) B.mesh(new THREE.TorusGeometry(0.98, 0.065, 14, 64), gold, [0, 0, z]);
      const dial = B.mesh(new THREE.CircleGeometry(0.88, 64), B.mat(0xffffff, { map: canvasTex(dialCanvas(isWatch ? 'watch' : 'compass', item.rarity)), roughness: 0.45 }), [0, 0, 0.165]);
      dial.userData.part = 'dial';
      if (isWatch) {
        const hr = seeded(item.seed);
        for (const [len, w, a] of [[0.42, 0.05, hr() * Math.PI * 2], [0.66, 0.03, hr() * Math.PI * 2]]) {
          const hand = B.mesh(new THREE.BoxGeometry(w, len, 0.01), B.mat(0x1a120a, { metalness: 0.6, roughness: 0.3 }), [0, 0, 0.175], [0, 0, a]);
          hand.geometry.translate(0, len / 2, 0);
        }
      } else {
        const needle = new THREE.Group();
        needle.add(new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.6, 4).translate(0, 0.3, 0), B.mat(0xc8402a, { metalness: 0.3 })));
        needle.add(new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.6, 4).translate(0, -0.3, 0).rotateZ(0), B.metal('steel')));
        (needle.children[1] as THREE.Mesh).rotation.z = Math.PI;
        needle.position.set(0, 0, 0.19);
        needle.rotation.z = (r() - 0.5) * 0.8;
        B.group.add(needle);
        // Open lid hinged at the top
        const lid = new THREE.Group();
        lid.add(new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.08, 64).rotateX(Math.PI / 2).translate(0, 1, 0), gold));
        lid.position.set(0, 0.98, 0.1);
        lid.rotation.x = -1.9;
        B.group.add(lid);
      }
      B.mesh(new THREE.SphereGeometry(0.06, 12, 8), gold, [0, 0, 0.19]);
      B.mesh(new THREE.CircleGeometry(0.88, 64), B.glass(), [0, 0, 0.21]);
      B.mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.22, 16), gold, [0, 1.08, 0]);
      B.mesh(new THREE.TorusGeometry(0.16, 0.04, 10, 24), gold, [0, isWatch ? 1.28 : 1.2, 0], [0, Math.PI / 2, 0]);
      if (isWatch) for (let i = 0; i < 9; i++) B.mesh(new THREE.TorusGeometry(0.07, 0.022, 8, 16), gold, [-0.12 - i * 0.13, 1.42 + Math.sin(i * 0.5) * 0.05, 0], [0, i % 2 ? Math.PI / 2 : 0, 0]);
      // Engraved caseback
      B.mesh(new THREE.CircleGeometry(0.9, 64), B.metal('gold', 0.4), [0, 0, -0.2], [0, Math.PI, 0]);
      hallmarkMesh = B.plate(htex, 0.8, 0.28, V(0, back ? -0.32 : 0.32, -0.2), V(0, 0, -1), false);
      sigilMesh = B.plate(stex, 0.46, 0.46, V(0, back ? 0.36 : -0.36, -0.2), V(0, 0, -1), true);
      if (item.rarity >= 1 && isWatch) B.mesh(new THREE.SphereGeometry(0.08, 16, 12), B.glowMat(1.5), [0, 1.0, 0.13]);
      break;
    }
    case 'lantern': {
      const copper = B.metal('copper');
      B.mesh(new THREE.CylinderGeometry(0.72, 0.8, 0.22, 48), copper, [0, -1.0, 0]);
      B.mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.4, 48, 1, true), B.glass(0xffe8c8), [0, -0.2, 0]);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        B.mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.45, 8), copper, [Math.cos(a) * 0.64, -0.2, Math.sin(a) * 0.64]);
      }
      const crystal = B.mesh(new THREE.OctahedronGeometry(0.3, 0), B.glowMat(2.5), [0, -0.2, 0]);
      crystal.scale.set(1, 1.7, 1);
      B.coreLight([0, -0.2, 0], 4);
      B.mesh(new THREE.ConeGeometry(0.78, 0.5, 48), copper, [0, 0.75, 0]);
      B.mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.08, 48), copper, [0, 0.5, 0]);
      B.mesh(new THREE.TorusGeometry(0.16, 0.045, 10, 24), copper, [0, 1.12, 0]);
      hallmarkMesh = B.curvedPlate(htex, 0.727, 0.793, 0.56, 0.18, -1.0, back);
      sigilMesh = B.plate(stex, 0.5, 0.5, V(0, 0.68, back ? 0.5 : -0.5), V(0, 0.55, back ? 0.85 : -0.85).normalize(), true);
      break;
    }
    case 'bird': {
      const copper = B.metal('copper');
      B.mesh(new THREE.CylinderGeometry(0.62, 0.68, 0.26, 48), gold, [0, -1.25, 0]);
      B.mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.6, 8), gold, [0, -0.95, 0]);
      const body = B.mesh(new THREE.SphereGeometry(0.62, 32, 24), gold, [0, -0.25, 0]);
      body.scale.set(1.3, 0.85, 0.85);
      B.mesh(new THREE.SphereGeometry(0.38, 32, 24), gold, [0.72, 0.25, 0]);
      B.mesh(new THREE.ConeGeometry(0.09, 0.36, 12), B.metal('steel'), [1.18, 0.2, 0], [0, 0, -Math.PI / 2]);
      for (const z of [0.3, -0.3]) B.mesh(new THREE.SphereGeometry(0.075, 12, 8), B.glowMat(2), [0.88, 0.32, z]);
      for (const s of [1, -1]) {
        const wing = B.mesh(new THREE.SphereGeometry(0.5, 24, 16), copper, [-0.15, -0.15, s * 0.45], [0, 0, 0.3]);
        wing.scale.set(1.3, 0.35, 0.3);
        B.mesh(new THREE.TorusGeometry(0.14, 0.05, 8, 16), gold, [0, -0.1, s * 0.6]);
      }
      for (let i = 0; i < 3; i++) {
        const tail = B.mesh(new THREE.SphereGeometry(0.4, 16, 12), i % 2 ? copper : gold, [-1.05, -0.1 + i * 0.05, (i - 1) * 0.12], [0, (i - 1) * 0.2, 0.35]);
        tail.scale.set(1.4, 0.16, 0.3);
      }
      B.mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.3, 8), gold, [-0.2, 0.42, 0]);
      for (const z of [0.12, -0.12]) B.mesh(new THREE.TorusGeometry(0.1, 0.03, 8, 16), gold, [-0.2, 0.62, z], [0, Math.PI / 2, 0]);
      hallmarkMesh = B.curvedPlate(htex, 0.63, 0.67, 0.56, 0.17, -1.25, back);
      // On the bird's breast, sitting on the ellipsoid's surface.
      const n = V(0.55 / (0.806 * 0.806), (-0.32 + 0.25) / (0.527 * 0.527), 0.38 / (0.527 * 0.527)).normalize();
      sigilMesh = B.plate(stex, 0.34, 0.34, V(0.55, -0.32, 0.38), n, true);
      break;
    }
    case 'dagger': {
      const shape = new THREE.Shape();
      shape.moveTo(-0.13, 0);
      shape.lineTo(-0.12, 1.5);
      shape.lineTo(0, 1.9);
      shape.lineTo(0.12, 1.5);
      shape.lineTo(0.13, 0);
      shape.closePath();
      const blade = new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.04, bevelSegments: 2 });
      blade.translate(0, 0, -0.015);
      B.mesh(blade, B.metal('steel', 0.18), [0, -0.3, 0]);
      for (const z of [0.05, -0.05]) {
        const runes = B.mesh(new THREE.PlaneGeometry(0.1, 0.9), new THREE.MeshBasicMaterial({
          map: canvasTex(runeCanvas(B.glow, B.shoddy)), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
        }), [0, 0.45, z], [0, z < 0 ? Math.PI : 0, 0]);
        runes.userData.part = 'runes';
      }
      const guard = B.mesh(new THREE.BoxGeometry(0.9, 0.1, 0.16), gold, [0, -0.32, 0]);
      guard.userData.part = 'guard';
      for (const x of [0.48, -0.48]) B.mesh(new THREE.SphereGeometry(0.09, 16, 12), gold, [x, -0.32, 0]);
      B.mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.62, 16), B.mat(0x4a2a14, { roughness: 0.8 }), [0, -0.68, 0]);
      for (let i = 0; i < 5; i++) B.mesh(new THREE.TorusGeometry(0.088, 0.012, 6, 16), gold, [0, -0.45 - i * 0.11, 0], [Math.PI / 2, 0, 0.3]);
      B.mesh(new THREE.SphereGeometry(0.15, 24, 16), gold, [0, -1.05, 0]);
      B.mesh(new THREE.SphereGeometry(0.075, 16, 12), B.glowMat(1.8), [0, -1.05, 0.12]);
      // Runs along the blade (text up = towards the edge), between the guard and the runes.
      hallmarkMesh = B.plate(htex, 0.24, 0.085, V(0, -0.13, back ? -0.046 : 0.046), V(0, 0, back ? -1 : 1), false, V(back ? 1 : -1, 0, 0));
      sigilMesh = B.plate(stex, 0.16, 0.16, V(0, 1.12, back ? 0.047 : -0.047), V(0, 0, back ? 1 : -1), true);
      B.group.rotation.z = -0.25;
      break;
    }
    case 'goggles': {
      const leather = B.mat(0x5a341a, { roughness: 0.85 });
      const strap = new THREE.CatmullRomCurve3([V(-1.0, 0, 0), V(-1.15, 0, -0.5), V(-0.6, 0, -1.0), V(0.6, 0, -1.0), V(1.15, 0, -0.5), V(1.0, 0, 0)]);
      B.mesh(new THREE.TubeGeometry(strap, 40, 0.09, 8, false), leather).scale.set(1, 2.2, 1);
      for (const x of [-0.56, 0.56]) {
        B.mesh(new THREE.CylinderGeometry(0.46, 0.5, 0.36, 48), gold, [x, 0, 0], [Math.PI / 2, 0, 0]);
        B.mesh(new THREE.TorusGeometry(0.44, 0.06, 12, 48), gold, [x, 0, 0.18]);
        const lens = B.mesh(new THREE.CircleGeometry(0.4, 48), new THREE.MeshStandardMaterial({
          color: new THREE.Color(0x2a6070).lerp(new THREE.Color(B.glow), 0.4), metalness: 0.2, roughness: 0.05,
          emissive: B.glow, emissiveIntensity: B.shoddy ? 0.05 : 0.25, transparent: true, opacity: 0.85,
        }), [x, 0, 0.19]);
        lens.userData.part = 'lens';
      }
      B.mesh(new THREE.BoxGeometry(0.24, 0.12, 0.14), gold, [0, 0, 0.05]);
      if (item.rarity >= 1) B.mesh(new THREE.TorusGeometry(0.16, 0.04, 8, 24), gold, [1.0, 0.45, 0.15]);
      // On the back of the eyecups, below and above the head strap (which crosses their middle).
      hallmarkMesh = B.plate(htex, 0.42, 0.15, V(back ? -0.56 : 0.56, -0.31, -0.185), V(0, 0, -1), false);
      sigilMesh = B.plate(stex, 0.26, 0.26, V(back ? 0.56 : -0.56, 0.32, -0.185), V(0, 0, -1), true);
      break;
    }
    case 'flask': {
      B.mesh(new THREE.SphereGeometry(0.82, 48, 32), B.glass(), [0, -0.25, 0]);
      const liquidMat = B.glowMat(1.2);
      liquidMat.transparent = true;
      liquidMat.opacity = 0.9;
      B.mesh(new THREE.SphereGeometry(0.76, 48, 24, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.58), liquidMat, [0, -0.25, 0]);
      B.mesh(new THREE.CircleGeometry(0.75, 48), liquidMat, [0, -0.06, 0], [-Math.PI / 2, 0, 0]);
      B.coreLight([0, -0.35, 0], 2.5);
      B.mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.62, 32, 1, true), B.glass(), [0, 0.8, 0]);
      B.mesh(new THREE.CylinderGeometry(0.2, 0.18, 0.28, 24), B.mat(0x9a6b3e, { roughness: 0.9 }), [0, 1.2, 0]);
      B.mesh(new THREE.SphereGeometry(0.17, 16, 12), B.mat(0xa82a20, { roughness: 0.4 }), [0, 1.36, 0]).scale.set(1.2, 0.6, 1.2);
      B.mesh(new THREE.TorusGeometry(0.24, 0.05, 10, 32), gold, [0, 0.52, 0], [Math.PI / 2, 0, 0]);
      for (let i = 0; i < 3; i++) B.mesh(new THREE.TorusGeometry(0.86, 0.03, 8, 64, Math.PI), gold, [0, -0.25, 0], [0, (i / 3) * Math.PI, Math.PI]);
      // A brass plaque on the lower curve of the bowl, 35 degrees below the equator.
      const pn = V(0, -Math.sin(0.6), back ? -Math.cos(0.6) : Math.cos(0.6));
      const plaque = B.mesh(new THREE.BoxGeometry(0.6, 0.24, 0.04), gold);
      plaque.position.set(0, -0.25, 0).addScaledVector(pn, 0.8);
      plaque.lookAt(plaque.position.clone().add(pn));
      hallmarkMesh = B.plate(htex, 0.54, 0.19, plaque.position.clone().addScaledVector(pn, 0.02), pn, false);
      sigilMesh = B.plate(stex, 0.5, 0.5, V(0, -0.15, back ? 0.82 : -0.82), V(0, 0, back ? 1 : -1), true);
      break;
    }
    case 'musicbox': {
      const wood = B.mat(0x6a2e12, { roughness: 0.35, metalness: 0.05 });
      const velvet = B.mat(0x7a1422, { roughness: 0.95 });
      B.mesh(new THREE.BoxGeometry(1.7, 0.8, 1.1), wood, [0, -0.45, 0]);
      B.mesh(new THREE.BoxGeometry(1.56, 0.04, 0.96), velvet, [0, -0.04, 0]);
      // The pinned cylinder and comb, showing over the open top
      B.mesh(new THREE.CylinderGeometry(0.13, 0.13, 1.1, 24), gold, [0, 0.05, 0.12], [0, 0, Math.PI / 2]);
      B.mesh(new THREE.BoxGeometry(1.0, 0.05, 0.22), B.metal('steel'), [0, -0.02, 0.36]);
      // Lid, hinged along the back edge and thrown open
      const lid = new THREE.Group();
      lid.add(new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.1, 1.1).translate(0, 0.05, 0.55), wood));
      lid.add(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.02, 0.95).translate(0, -0.01, 0.55), velvet));
      lid.position.set(0, -0.05, -0.55);
      lid.rotation.x = -1.9;
      B.group.add(lid);
      for (const x of [-0.85, 0.85]) for (const z of [-0.55, 0.55]) B.mesh(new THREE.BoxGeometry(0.1, 0.82, 0.1), gold, [x, -0.45, z]);
      // Wind-up key on the right
      B.mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.25, 8), gold, [0.97, -0.45, 0], [0, 0, Math.PI / 2]);
      B.mesh(new THREE.TorusGeometry(0.12, 0.035, 8, 20), gold, [1.15, -0.45, 0], [0, Math.PI / 2, 0]);
      if (item.rarity >= 2) {
        B.mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 8), gold, [0, 0.25, -0.15]);
        B.mesh(new THREE.SphereGeometry(0.09, 16, 12), B.glowMat(2), [0, 0.45, -0.15]);
        B.coreLight([0, 0.45, -0.15], 1.5);
      }
      hallmarkMesh = B.plate(htex, 0.62, 0.22, V(0, -0.62, back ? -0.55 : 0.55), V(0, 0, back ? -1 : 1), false);
      sigilMesh = B.plate(stex, 0.4, 0.4, V(back ? 0.86 : -0.86, -0.4, 0), V(back ? 1 : -1, 0, 0), true);
      break;
    }
    case 'telescope': {
      const leather = B.mat(0x4a2a14, { roughness: 0.85 });
      const along = (r: number, len: number, x: number, mat: THREE.Material) =>
        B.mesh(new THREE.CylinderGeometry(r, r, len, 40), mat, [x, 0, 0], [0, 0, Math.PI / 2]);
      along(0.2, 0.8, -0.85, gold);
      along(0.26, 0.85, -0.15, gold);
      along(0.265, 0.36, -0.15, leather);
      along(0.32, 0.8, 0.6, gold);
      for (const [x, r] of [[-1.25, 0.23], [-0.45, 0.29], [0.2, 0.35], [1.0, 0.36]] as const) {
        B.mesh(new THREE.TorusGeometry(r, 0.035, 10, 40), gold, [x, 0, 0], [0, Math.PI / 2, 0]);
      }
      B.mesh(new THREE.CircleGeometry(0.3, 40), B.glass(0x9fd8ff), [1.005, 0, 0], [0, Math.PI / 2, 0]);
      B.mesh(new THREE.CircleGeometry(0.12, 24), B.mat(0x1a120a), [-1.26, 0, 0], [0, -Math.PI / 2, 0]);
      if (item.rarity >= 1) {
        along(0.06, 0.6, 0.55, gold).position.y = 0.42;
        for (const x of [0.35, 0.75]) B.mesh(new THREE.BoxGeometry(0.05, 0.1, 0.05), gold, [x, 0.35, 0]);
      }
      if (item.rarity >= 2) B.coreLight([0.6, 0, 0.4], 1.2);
      // Hallmark along the wide draw (flat plate on a gentle curve), sigil on the narrow draw
      hallmarkMesh = B.plate(htex, 0.5, 0.17, V(0.6, 0, back ? -0.322 : 0.322), V(0, 0, back ? -1 : 1), false);
      sigilMesh = B.plate(stex, 0.26, 0.26, V(-0.85, 0, back ? 0.202 : -0.202), V(0, 0, back ? 1 : -1), true);
      B.group.rotation.z = 0.35;
      break;
    }
    case 'pistol': {
      const steel = B.metal('steel', 0.22);
      const walnut = B.mat(0x5a2a10, { roughness: 0.55 });
      B.mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.5, 24), steel, [0.45, 0.28, 0], [0, 0, Math.PI / 2]);
      B.mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.7, 40), gold, [-0.35, 0.2, 0], [0, 0, Math.PI / 2]);
      for (const x of [-0.7, 0]) B.mesh(new THREE.TorusGeometry(0.29, 0.03, 8, 32), gold, [x, 0.2, 0], [0, Math.PI / 2, 0]);
      // The grip rakes back and down from the frame.
      const grip = B.mesh(new THREE.BoxGeometry(0.34, 0.95, 0.26), walnut, [-0.78, -0.38, 0]);
      grip.rotation.z = -0.45;
      B.mesh(new THREE.BoxGeometry(0.08, 0.3, 0.08), steel, [-0.78, 0.55, 0], [0, 0, 0.6]);
      B.mesh(new THREE.TorusGeometry(0.17, 0.03, 8, 20, Math.PI), gold, [-0.35, -0.15, 0], [0, 0, Math.PI]);
      B.mesh(new THREE.BoxGeometry(0.04, 0.18, 0.04), steel, [-0.38, -0.12, 0], [0, 0, 0.3]);
      if (item.rarity >= 1) {
        const vial = B.mesh(new THREE.CapsuleGeometry(0.08, 0.25, 6, 12), B.glowMat(1.8), [-0.35, 0.56, 0], [0, 0, Math.PI / 2]);
        vial.userData.part = 'vial';
        B.coreLight([-0.35, 0.6, 0], 1.6);
      }
      // Hallmark on the side of the boiler; sigil on the grip
      hallmarkMesh = B.plate(htex, 0.5, 0.17, V(-0.35, 0.2, back ? -0.292 : 0.292), V(0, 0, back ? -1 : 1), false);
      sigilMesh = B.plate(stex, 0.2, 0.2, V(-0.8, -0.42, back ? 0.135 : -0.135), V(0, 0, back ? 1 : -1), true);
      break;
    }
  }

  if (item.rarity >= 2 && !B.shoddy) B.coreLight([0, 0, 1.2], item.rarity === 3 ? 2 : 1);
  B.group.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return { group: B.group, hallmark: hallmarkMesh, sigil: sigilMesh, lights: B.lights, hallmarkCanvas: hcan };
}
