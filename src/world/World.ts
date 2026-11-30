import * as THREE from 'three';
import {
  BloomEffect, EffectComposer, EffectPass, HueSaturationEffect, KernelSize, RenderPass, TiltShiftEffect, ToneMappingEffect,
  ToneMappingMode, VignetteEffect,
} from 'postprocessing';
import type { Look } from '../game/customers';
import type { Item } from '../game/items';
import { paintTrophy } from '../art/uiArt';
import { Actor } from './actor';
import type { RaidWorld } from '../raid/RaidWorld';
import type { ExpeditionWorld } from '../expedition/ExpeditionWorld';
import type { AuctionWorld } from '../market/AuctionWorld';
import { Inspector } from './Inspector';
import { ICON, itemIcon } from './sprites';
import {
  barrelTexture, counterFront, crateTexture, doorTexture, floorPlanks, gearTexture, lampTexture, pixelTexture, rug, shelfWood,
  velvet, wainscot, wallpaper, windowScene, woodTop,
} from './textures';

/** World units per sprite pixel. */
const PX = 1 / 32;
const STAND = new THREE.Vector3(-0.2, 0, 0.7);
const KEEPER = new THREE.Vector3(1.5, 0, 0.7);
const OUTSIDE = new THREE.Vector3(-5.9, 0, 0.7);
const COUNTER = { x: 0.65, z: 0.45, w: 0.7, d: 2.4, h: 0.95 };
const BACK_Z = -3;

interface Tween {
  t: number;
  dur: number;
  step: (p: number) => void;
  done?: () => void;
}

/** The HD-2D shop: a lit 3D diorama with pixel-art characters and items. */
/** How many trophies fit along the window sill. */
export const TROPHY_SLOTS = 7;

export class World {
  readonly renderer: THREE.WebGLRenderer;
  /** The close-up 3D appraisal stage, rendered instead of the shop while active. */
  readonly inspector: Inspector;
  // The night modes are loaded on demand (src/modes) and attached here; their scenes only run once attached.
  /** Raid Mode arena, rendered instead of the shop while a raid runs. */
  raid!: RaidWorld;
  /** Expedition Mode dungeon, rendered instead of the shop during a delve. */
  delve!: ExpeditionWorld;
  /** Market Events auction hall. */
  auction!: AuctionWorld;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 60);
  private readonly composer: EffectComposer;
  private keeper?: Actor;
  private customer?: Actor;
  private counterItem?: THREE.Mesh;
  private stock = new Map<string, THREE.Mesh>();
  private readonly slots: THREE.Vector3[] = [];
  private readonly slotScale: number[] = [];
  private shelfCap = 12;
  private trophyMeshes: THREE.Mesh[] = [];
  private trophyKey = '';
  private readonly billboards = new Set<THREE.Object3D>();
  private readonly spinners: [THREE.Object3D, number][] = [];
  private readonly lamps: { light: THREE.PointLight; base: number; phase: number }[] = [];
  private readonly tweens: Tween[] = [];
  private dust!: THREE.Points;
  private time = 0;
  private size = { w: 1280, h: 720 };

  constructor(parent: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    Object.assign(this.renderer.domElement.style, { position: 'fixed', left: '0px', top: '0px', zIndex: '0' });
    parent.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color(0x0c0810);
    this.scene.fog = new THREE.Fog(0x120a14, 11, 24);
    this.camera.position.set(0.6, 2.35, 6.1);
    this.camera.lookAt(0.6, 0.95, 0.3);

    this.composer = new EffectComposer(this.renderer, { frameBufferType: THREE.HalfFloatType });
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(new EffectPass(
      this.camera,
      new BloomEffect({ luminanceThreshold: 0.72, luminanceSmoothing: 0.2, intensity: 0.9, mipmapBlur: true, radius: 0.6 }),
      // Keep the counter band sharp; blur the back wall and the foreground clutter.
      new TiltShiftEffect({ focusArea: 0.42, feather: 0.3, offset: -0.2, kernelSize: KernelSize.MEDIUM }),
      new HueSaturationEffect({ saturation: -0.02 }),
      new VignetteEffect({ darkness: 0.6, offset: 0.28 }),
      new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }),
    ));

    this.inspector = new Inspector(this.renderer);
    this.buildLights();
    this.buildRoom();
    this.buildProps();
    this.buildDust();
  }

  // ------------------------------------------------------------------ construction

  private mat(tex: THREE.Texture, extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, metalness: 0, ...extra });
  }

  private plane(w: number, h: number, material: THREE.Material, pos: [number, number, number], rotY = 0, rotX = 0): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    m.position.set(...pos);
    m.rotation.set(rotX, rotY, 0);
    m.receiveShadow = true;
    this.scene.add(m);
    return m;
  }

  private box(size: [number, number, number], material: THREE.Material | THREE.Material[], pos: [number, number, number]): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
    m.position.set(...pos);
    m.castShadow = true;
    m.receiveShadow = true;
    this.scene.add(m);
    return m;
  }

  private buildLights(): void {
    this.scene.add(new THREE.HemisphereLight(0x6a78c0, 0x24140c, 0.75));
    const sun = new THREE.DirectionalLight(0xffb27a, 1.7);
    sun.position.set(-2.5, 6, -7);
    sun.target.position.set(0.5, 0, 1.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 20 });
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun, sun.target);
    const fill = new THREE.DirectionalLight(0x7a88d8, 0.6);
    fill.position.set(3, 4, 8);
    this.scene.add(fill);
    // Warm light spilling from the window and the door
    const win = new THREE.PointLight(0xff9a50, 3, 6, 1.6);
    win.position.set(0.35, 2.2, -2.3);
    this.scene.add(win);
    const door = new THREE.PointLight(0xffb070, 3.5, 5, 1.4);
    door.position.set(-4.6, 1.4, 0.7);
    this.scene.add(door);
  }

  private buildRoom(): void {
    // Floor
    this.plane(14, 9, this.mat(pixelTexture(floorPlanks(), 14, 9)), [0, 0, 0.5], 0, -Math.PI / 2);
    this.plane(2.9, 1.8, this.mat(pixelTexture(rug())), [-1.5, 0.006, 0.85], 0, -Math.PI / 2);
    // Back wall: wallpaper above, wainscot below
    this.plane(14, 3.3, this.mat(pixelTexture(wallpaper(), 28, 4.4)), [0, 2.85, BACK_Z]);
    this.plane(14, 1.2, this.mat(pixelTexture(wainscot(), 14, 1)), [0, 0.6, BACK_Z + 0.01]);
    // Left wall with an open doorway at z 0.2 .. 1.2
    const leftPaper = (len: number, z: number) => {
      this.plane(len, 3.3, this.mat(pixelTexture(wallpaper(), len * 2, 4.4)), [-5, 2.85, z], Math.PI / 2);
      this.plane(len, 1.2, this.mat(pixelTexture(wainscot(), len, 1)), [-4.99, 0.6, z], Math.PI / 2);
    };
    leftPaper(3.2, -1.4);
    leftPaper(2.8, 2.6);
    this.plane(1.0, 2.4, this.mat(pixelTexture(wallpaper(), 2, 3.2)), [-5, 3.3, 0.7], Math.PI / 2);
    // Bright street outside the door
    this.plane(1.2, 2.3, new THREE.MeshBasicMaterial({ color: 0xffc080 }), [-5.5, 1.1, 0.7], Math.PI / 2);
    const frameMat = this.mat(pixelTexture(woodTop(0x3a1a0c)));
    this.box([0.16, 2.3, 0.1], frameMat, [-4.95, 1.15, 0.15]);
    this.box([0.16, 2.3, 0.1], frameMat, [-4.95, 1.15, 1.25]);
    this.box([0.16, 0.12, 1.2], frameMat, [-4.95, 2.24, 0.7]);
    // Open door leaf
    const leaf = this.plane(1.0, 2.1, this.mat(pixelTexture(doorTexture()), { side: THREE.DoubleSide }), [-4.45, 1.05, 1.28]);
    leaf.castShadow = true;

    // Window on the back wall
    const wx = 0.35, wy = 2.3;
    const sky = this.plane(1.55, 2.3, new THREE.MeshBasicMaterial({ map: pixelTexture(windowScene()) }), [wx, wy, BACK_Z + 0.02]);
    sky.receiveShadow = false;
    const bronze = new THREE.MeshStandardMaterial({ color: 0x8a6430, metalness: 0.7, roughness: 0.4 });
    this.box([0.08, 2.3, 0.06], bronze, [wx, wy, BACK_Z + 0.05]);
    this.box([1.55, 0.07, 0.06], bronze, [wx, wy + 0.3, BACK_Z + 0.05]);
    this.box([1.55, 0.07, 0.06], bronze, [wx, wy - 0.5, BACK_Z + 0.05]);
    this.box([0.16, 2.6, 0.16], frameMat, [wx - 0.85, wy, BACK_Z + 0.06]);
    this.box([0.16, 2.6, 0.16], frameMat, [wx + 0.85, wy, BACK_Z + 0.06]);
    this.box([1.86, 0.18, 0.18], frameMat, [wx, wy + 1.22, BACK_Z + 0.07]);
    this.box([2.0, 0.1, 0.3], frameMat, [wx, wy - 1.2, BACK_Z + 0.12]);
    const brass = new THREE.MeshStandardMaterial({ color: 0xd8a845, metalness: 0.8, roughness: 0.35 });
    const key = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 12).rotateX(Math.PI / 2), brass);
    key.position.set(wx, wy + 1.22, BACK_Z + 0.17);
    this.scene.add(key);
  }

  private buildProps(): void {
    const brass = new THREE.MeshStandardMaterial({ color: 0xd8a845, metalness: 0.8, roughness: 0.35 });
    const copper = new THREE.MeshStandardMaterial({ color: 0xb8734a, metalness: 0.7, roughness: 0.4 });

    // Counter
    const front = this.mat(pixelTexture(counterFront()));
    const top = this.mat(pixelTexture(woodTop(), 2, 6), { roughness: 0.55 });
    this.box([COUNTER.w, COUNTER.h, COUNTER.d], [front, front, top, front, front, front], [COUNTER.x, COUNTER.h / 2, COUNTER.z]);
    this.box([COUNTER.w + 0.08, 0.05, COUNTER.d + 0.08], top, [COUNTER.x, COUNTER.h + 0.025, COUNTER.z]);
    this.box([0.04, 0.04, COUNTER.d + 0.1], brass, [COUNTER.x - COUNTER.w / 2 - 0.05, COUNTER.h + 0.02, COUNTER.z]);
    // Service bell
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), brass);
    bell.position.set(COUNTER.x - 0.1, COUNTER.h + 0.05, COUNTER.z + 1.0);
    bell.castShadow = true;
    this.scene.add(bell);

    // Shelf units on the back wall with velvet backs; 12 stock slots
    const shelf = this.mat(pixelTexture(shelfWood()));
    const back = this.mat(pixelTexture(velvet(), 3, 5));
    for (const ux of [-1.75, 2.45]) {
      const z = BACK_Z + 0.25;
      this.plane(1.5, 2.5, back, [ux, 1.3, BACK_Z + 0.03]);
      this.box([0.1, 2.6, 0.5], shelf, [ux - 0.8, 1.3, z]);
      this.box([0.1, 2.6, 0.5], shelf, [ux + 0.8, 1.3, z]);
      this.box([1.7, 0.12, 0.55], shelf, [ux, 2.62, z + 0.02]);
      for (const sy of [0.35, 1.05, 1.75]) {
        this.box([1.5, 0.06, 0.45], shelf, [ux, sy, z]);
        this.box([1.5, 0.03, 0.03], brass, [ux, sy + 0.02, z + 0.23]);
      }
    }
    this.layoutSlots();

    // Wall clockwork
    const gearTex = pixelTexture(gearTexture(12));
    const gearMat = new THREE.MeshStandardMaterial({ map: gearTex, alphaTest: 0.5, metalness: 0.5, roughness: 0.5, side: THREE.DoubleSide });
    for (const [x, y, s, speed] of [[-1.55, 3.45, 1.0, 0.25], [-0.95, 3.1, 0.62, -0.4], [-2.15, 3.85, 0.5, -0.5]] as const) {
      const g = this.plane(s, s, gearMat, [x, y, BACK_Z + 0.04]);
      g.castShadow = true;
      this.spinners.push([g, speed]);
    }
    // Pipes
    const pipeH = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 14, 10).rotateZ(Math.PI / 2), copper);
    pipeH.position.set(0, 4.15, BACK_Z + 0.12);
    this.scene.add(pipeH);
    const pipeV = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 4.2, 10), copper);
    pipeV.position.set(1.45, 2.1, BACK_Z + 0.12);
    pipeV.castShadow = true;
    this.scene.add(pipeV);
    for (const y of [1.2, 2.6]) {
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.1, 10), brass);
      collar.position.set(1.45, y, BACK_Z + 0.12);
      this.scene.add(collar);
    }

    // Hanging lamps (point lights with glowing pixel bulbs)
    const lampTex = pixelTexture(lampTexture());
    const cordMat = new THREE.MeshBasicMaterial({ color: 0x1a1008 });
    for (const [x, y, z] of [[0.35, 2.55, 0.6], [-1.7, 2.8, -1.1]] as const) {
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 4.6 - y, 4), cordMat);
      cord.position.set(x, y + (4.6 - y) / 2 + 0.2, z);
      this.scene.add(cord);
      const bulb = new THREE.Mesh(new THREE.PlaneGeometry(12 * PX * 1.4, 16 * PX * 1.4), new THREE.MeshBasicMaterial({ map: lampTex, alphaTest: 0.5, color: 0xd8c8b0 }));
      bulb.position.set(x, y, z);
      this.scene.add(bulb);
      this.billboards.add(bulb);
      const light = new THREE.PointLight(0xffc488, 4.5, 7, 1.6);
      light.position.set(x, y - 0.15, z);
      this.scene.add(light);
      this.lamps.push({ light, base: 4.5, phase: Math.random() * 10 });
    }

    // Foreground clutter (falls into the tilt-shift blur)
    const crate = this.mat(pixelTexture(crateTexture()));
    this.box([0.7, 0.7, 0.7], crate, [-3.5, 0.35, 3.0]);
    this.box([0.55, 0.55, 0.55], crate, [-3.45, 0.98, 3.05]).rotation.y = 0.3;
    this.box([0.5, 0.5, 0.5], crate, [-2.75, 0.25, 3.4]).rotation.y = -0.2;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.9, 14), this.mat(pixelTexture(barrelTexture(), 3, 1)));
    barrel.position.set(2.5, 0.45, 3.1);
    barrel.castShadow = true;
    this.scene.add(barrel);
  }

  private buildDust(): void {
    const n = 160;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = -3.5 + Math.random() * 5;
      pos[i * 3 + 1] = 0.2 + Math.random() * 3;
      pos[i * 3 + 2] = -2.6 + Math.random() * 4.5;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(geo, new THREE.PointsMaterial({
      color: 0xffd8a0, size: 0.035, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.scene.add(this.dust);
  }

  // ------------------------------------------------------------------ frame

  setRect(r: DOMRect): void {
    const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    Object.assign(this.renderer.domElement.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${w}px`, height: `${h}px` });
    this.size = { w, h };
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Shift the view left so the scene sits clear of the ledger on the right.
    this.camera.setViewOffset(w, h, w * 0.14, 0, w, h);
    this.camera.updateProjectionMatrix();
    this.inspector.setSize(w, h);
    this.raid?.setSize(w, h);
    this.delve?.setSize(w, h);
    this.auction?.setSize(w, h);
  }

  /** Plugs in a night mode's 3D world once its bundle has loaded. */
  attach<K extends 'raid' | 'delve' | 'auction'>(slot: K, mode: World[K]): void {
    (this as unknown as Record<K, World[K]>)[slot] = mode;
    mode.setSize(this.size.w, this.size.h);
  }

  frame(dtMs: number): void {
    const dt = Math.min(0.1, dtMs / 1000);
    if (this.auction?.active) {
      this.auction.update(dt);
      this.auction.render(dt);
      return;
    }
    if (this.delve?.active) {
      this.delve.update(dt);
      this.delve.render(dt);
      return;
    }
    if (this.raid?.active) {
      this.raid.update(dt);
      this.raid.render(dt);
      return;
    }
    this.time += dt;
    for (const [m, speed] of this.spinners) m.rotation.z += speed * dt;
    for (const l of this.lamps) {
      const flicker = Math.sin(this.time * 7 + l.phase) * 0.04 + (Math.sin(this.time * 31 + l.phase * 3) > 0.97 ? -0.25 : 0);
      l.light.intensity = l.base * (1 + flicker);
    }
    for (const b of this.billboards) b.rotation.y = Math.atan2(this.camera.position.x - b.position.x, this.camera.position.z - b.position.z);
    const pos = this.dust.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      let y = pos.getY(i) + dt * 0.05;
      if (y > 3.3) y = 0.2;
      pos.setY(i, y);
      pos.setX(i, pos.getX(i) + Math.sin(this.time * 0.5 + i) * dt * 0.03);
    }
    pos.needsUpdate = true;
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const tw = this.tweens[i];
      tw.t += dt;
      const p = Math.min(1, tw.t / tw.dur);
      tw.step(p);
      if (p >= 1) {
        this.tweens.splice(i, 1);
        tw.done?.();
      }
    }
    this.keeper?.update(dt, this.camera);
    this.customer?.update(dt, this.camera);
    if (this.inspector.active) this.inspector.render(dt);
    else this.composer.render(dt);
  }

  private tween(dur: number, step: (p: number) => void, done?: () => void): void {
    this.tweens.push({ t: 0, dur, step, done });
  }

  // ------------------------------------------------------------------ characters

  setKeeper(look: Look): void {
    this.keeper?.dispose(this.scene);
    this.keeper = new Actor(this.scene, look, KEEPER);
    this.keeper.facing = -1;
  }

  spawnCustomer(look: Look, onArrive: () => void): void {
    this.customer?.dispose(this.scene);
    this.customer = new Actor(this.scene, look, OUTSIDE);
    this.customer.walkTo(STAND, () => {
      if (this.customer) this.customer.facing = 1;
      onArrive();
    });
  }

  customerLeave(onGone: () => void): void {
    const c = this.customer;
    if (!c) {
      onGone();
      return;
    }
    c.walkTo(OUTSIDE, () => {
      c.dispose(this.scene);
      if (this.customer === c) this.customer = undefined;
      onGone();
    });
  }

  customerBounce(): void {
    if (this.customer) this.customer.hop = 0.4;
  }

  // ------------------------------------------------------------------ items

  private itemMesh(item: Item, size: number): THREE.Mesh {
    const tex = pixelTexture(itemIcon(item));
    const glow = item.rarity >= 2 ? 0.8 : 0.4;
    const mat = new THREE.MeshStandardMaterial({
      map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.2,
      emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: glow,
    });
    const geo = new THREE.PlaneGeometry(size, size);
    geo.translate(0, size / 2 - size / ICON, 0);
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5 });
    m.userData.itemId = item.id;
    this.scene.add(m);
    this.billboards.add(m);
    return m;
  }

  private removeMesh(m: THREE.Mesh): void {
    this.scene.remove(m);
    this.billboards.delete(m);
    m.geometry.dispose();
    const mat = m.material as THREE.MeshStandardMaterial;
    mat.map?.dispose();
    mat.dispose();
  }

  showCounterItem(item: Item): void {
    this.clearCounterItem();
    const m = this.itemMesh(item, 0.55);
    m.position.set(COUNTER.x, COUNTER.h + 0.05, STAND.z);
    this.counterItem = m;
    this.tween(0.45, (p) => {
      const s = p < 1 ? 1 + Math.sin(p * Math.PI) * 0.25 : 1;
      m.scale.setScalar(Math.max(0.01, p * s));
      m.position.y = COUNTER.h + 0.05 + Math.sin(p * Math.PI) * 0.25;
    });
  }

  clearCounterItem(): void {
    if (this.counterItem) this.removeMesh(this.counterItem);
    this.counterItem = undefined;
  }

  /** Flies the counter item onto its shelf slot. */
  stowCounterItem(slot: number, onDone: () => void): void {
    const m = this.counterItem;
    const target = this.slots[slot];
    if (!m || !target) {
      onDone();
      return;
    }
    this.counterItem = undefined;
    const from = m.position.clone();
    this.tween(0.8, (p) => {
      const e = p * p * (3 - 2 * p);
      m.position.lerpVectors(from, target, e);
      m.position.y += Math.sin(p * Math.PI) * 0.8;
      m.scale.setScalar(1 - 0.25 * e);
    }, () => {
      this.removeMesh(m);
      onDone();
    });
  }

/** Shelf positions: two per shelf, or three once display cases are fitted (left unit first). */
  private layoutSlots(): void {
    this.slots.length = 0;
    this.slotScale.length = 0;
    const z = BACK_Z + 0.25;
    [-1.75, 2.45].forEach((ux, unit) => {
      const three = this.shelfCap >= 15 + unit * 3;
      for (const sy of [1.75, 1.05, 0.35]) {
        for (const dx of three ? [-0.47, 0, 0.47] : [-0.38, 0.38]) {
          this.slots.push(new THREE.Vector3(ux + dx, sy + 0.03, z));
          this.slotScale.push(three ? 0.86 : 1);
        }
      }
    });
  }

  /** Rearranges the shelves for a new capacity (Glass Display Cases upgrade). */
  setShelfCapacity(n: number): void {
    if (n === this.shelfCap) return;
    this.shelfCap = n;
    this.layoutSlots();
  }

  /** Brighter chandeliers for each Gaslight upgrade. */
  setLampLevel(level: number): void {
    for (const l of this.lamps) l.base = 4.5 * (1 + 0.15 * level);
  }

  setStock(items: Item[]): void {
    const keep = new Set(items.map((i) => i.id));
    for (const [id, m] of this.stock) {
      if (!keep.has(id)) {
        this.removeMesh(m);
        this.stock.delete(id);
      }
    }
    items.forEach((item, i) => {
      const slot = this.slots[i];
      if (!slot) return;
      let m = this.stock.get(item.id);
      if (!m) {
        m = this.itemMesh(item, 0.5);
        this.stock.set(item.id, m);
      }
      m.position.copy(slot);
      m.scale.setScalar(this.slotScale[i] ?? 1);
    });
  }

  /** Trophies (1 bronze, 2 silver, 3 gold) along the window sill, finest in the middle. */
  setTrophies(tiers: number[]): void {
    const key = tiers.join('');
    if (key === this.trophyKey) return;
    this.trophyKey = key;
    for (const m of this.trophyMeshes) this.removeMesh(m);
    this.trophyMeshes = tiers.slice(0, TROPHY_SLOTS).map((tier, i) => {
      const c = document.createElement('canvas');
      c.width = c.height = 24;
      paintTrophy(c.getContext('2d')!, tier, 24);
      const tex = pixelTexture(c);
      const mat = new THREE.MeshStandardMaterial({
        map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.4, metalness: 0.4, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.35,
      });
      const geo = new THREE.PlaneGeometry(0.34, 0.34);
      geo.translate(0, 0.155, 0);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(0.35 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.27, 1.16, BACK_Z + 0.2);
      m.castShadow = true;
      this.scene.add(m);
      return m;
    });
  }

  setStockDimmed(id: string, dim: boolean): void {
    const m = this.stock.get(id);
    if (m) m.visible = !dim;
  }

  /** The stock item under a screen point, if any. */
  itemAt(clientX: number, clientY: number): string | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const hits = ray.intersectObjects([...this.stock.values()], false);
    for (const h of hits) {
      const uv = h.uv;
      const mat = (h.object as THREE.Mesh).material as THREE.MeshStandardMaterial;
      const img = mat.map?.image as HTMLCanvasElement | undefined;
      if (uv && img) {
        const px = img.getContext('2d')!.getImageData(Math.floor(uv.x * img.width), Math.floor((1 - uv.y) * img.height), 1, 1).data;
        if (px[3] < 128) continue;
      }
      return h.object.userData.itemId as string;
    }
    return null;
  }
}
