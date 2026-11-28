import * as THREE from 'three';
import {
  BloomEffect, EffectComposer, EffectPass, KernelSize, RenderPass, TiltShiftEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect,
} from 'postprocessing';
import type { Look } from '../game/customers';
import { DEPTHS, type MonsterKind, type Room } from '../game/expedition';
import type { Item } from '../game/items';
import { flagstones, runeCircle, softDisc } from '../raid/arena';
import { monsterSheet } from '../raid/monsters';
import { Actor } from '../world/actor';
import { ICON, itemIcon } from '../world/sprites';
import { pixelTexture } from '../world/textures';
import { chestSprite, plinthTop, salvageSprite, shrineSprite, spikesSprite, stairsSprite, stoneWall } from './dungeonArt';

const PX = 1 / 32;
const BACK_Z = -2.2;
const START = new THREE.Vector3(-6.2, 0, 0.9);
const STAND = new THREE.Vector3(-1.6, 0, 0.9);
const PROP = new THREE.Vector3(1.5, 0, 0.7);
export const DOORS = [new THREE.Vector3(-2.7, 0, BACK_Z + 0.05), new THREE.Vector3(2.7, 0, BACK_Z + 0.05)];

interface Tween { t: number; dur: number; step: (p: number) => void; done?: () => void }

/** Expedition Mode: an HD-2D dungeon chamber, rebuilt for each room of the Undercroft. */
export class ExpeditionWorld {
  active = false;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.1, 60);
  private readonly composer: EffectComposer;
  private readonly fog = new THREE.Fog(0x140c0a, 9, 20);
  private player?: Actor;
  private lantern!: THREE.PointLight;
  private readonly torches: { light: THREE.PointLight; flame: THREE.Sprite; phase: number }[] = [];
  private readonly hemi = new THREE.HemisphereLight(0x6a70c8, 0x1c1018, 0.8);
  private prop?: THREE.Object3D;
  private propParts: THREE.Object3D[] = [];
  private monster?: { mesh: THREE.Mesh; tex: THREE.CanvasTexture; frames: number; t: number; flash: number; kind: MonsterKind };
  private relic?: THREE.Mesh;
  private rune!: THREE.Mesh;
  private doors: THREE.Mesh[] = [];
  private readonly tweens: Tween[] = [];
  private time = 0;
  private readonly sheets = new Map<MonsterKind, ReturnType<typeof monsterSheet>>();

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    this.scene.background = new THREE.Color(0x0a0710);
    this.scene.fog = this.fog;
    this.camera.position.set(0, 2.9, 10.6);
    this.camera.lookAt(0, 1.25, 0);
    this.composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(new EffectPass(
      this.camera,
      new BloomEffect({ luminanceThreshold: 0.62, intensity: 1.2, mipmapBlur: true, radius: 0.65 }),
      new TiltShiftEffect({ focusArea: 0.45, feather: 0.3, offset: -0.12, kernelSize: KernelSize.MEDIUM }),
      new VignetteEffect({ darkness: 0.7, offset: 0.25 }),
      new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }),
    ));
    this.build();
  }

  // ------------------------------------------------------------------ construction

  private build(): void {
    const s = this.scene;
    s.add(this.hemi);
    const key = new THREE.DirectionalLight(0x9ab0ff, 0.45);
    key.position.set(-3, 6, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -8, right: 8, top: 6, bottom: -4, near: 1, far: 20 });
    key.shadow.bias = -0.001;
    s.add(key);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 8), new THREE.MeshStandardMaterial({ map: pixelTexture(flagstones(), 4.5, 2), roughness: 0.95 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, 1.6);
    floor.receiveShadow = true;
    s.add(floor);

    const wallMat = new THREE.MeshStandardMaterial({ map: pixelTexture(stoneWall(), 6, 2.2), roughness: 0.95 });
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(18, 6.5), wallMat);
    wall.position.set(0, 3.25, BACK_Z);
    wall.receiveShadow = true;
    s.add(wall);

    // Two arched doorways on the back wall
    const stone = new THREE.MeshStandardMaterial({ color: 0x6a6276, roughness: 0.9 });
    const dark = new THREE.MeshBasicMaterial({ color: 0x050308 });
    for (const d of DOORS) {
      const hole = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.1), dark);
      hole.position.set(d.x, 1.05, BACK_Z + 0.02);
      s.add(hole);
      const top = new THREE.Mesh(new THREE.CircleGeometry(0.65, 20, 0, Math.PI), dark);
      top.position.set(d.x, 2.1, BACK_Z + 0.02);
      s.add(top);
      for (const sx of [-0.78, 0.78]) {
        const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.2, 0.3), stone);
        jamb.position.set(d.x + sx, 1.1, BACK_Z + 0.12);
        jamb.castShadow = true;
        s.add(jamb);
      }
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.13, 6, 16, Math.PI), stone);
      arch.position.set(d.x, 2.2, BACK_Z + 0.12);
      s.add(arch);
      // A faint glow beyond each door, so they read as passages
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 2.6), new THREE.MeshBasicMaterial({
        map: new THREE.CanvasTexture(softDisc('rgba(255,170,100,0.5)', 'rgba(255,120,50,0)')), transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      glow.position.set(d.x, 1.0, BACK_Z + 0.03);
      s.add(glow);
      this.doors.push(glow);
    }

    // Pillars framing the chamber
    const pillarMat = new THREE.MeshStandardMaterial({ map: pixelTexture(stoneWall(0x5a5262), 1, 3), roughness: 0.9 });
    for (const [x, z] of [[-5.4, -1.2], [5.4, -1.2], [-6.2, 3.4], [6.4, 3.2]]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.8, 6, 0.8), pillarMat);
      p.position.set(x, 3, z);
      p.castShadow = true;
      p.receiveShadow = true;
      s.add(p);
    }

    // Torches: wall sconces with flickering flames
    const flameTex = new THREE.CanvasTexture(softDisc('rgba(255,210,120,1)', 'rgba(255,110,40,0.8)'));
    const iron = new THREE.MeshStandardMaterial({ color: 0x3a3430, metalness: 0.6, roughness: 0.5 });
    for (const x of [-4.4, 0, 4.4]) {
      const bracket = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.05, 0.35, 8), iron);
      bracket.position.set(x, 2.55, BACK_Z + 0.2);
      s.add(bracket);
      const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, blending: THREE.AdditiveBlending, depthWrite: false }));
      flame.position.set(x, 2.9, BACK_Z + 0.25);
      flame.scale.set(0.5, 0.75, 1);
      s.add(flame);
      const light = new THREE.PointLight(0xff9a50, 4, 7, 1.5);
      light.position.set(x, 2.8, BACK_Z + 0.6);
      s.add(light);
      this.torches.push({ light, flame, phase: Math.random() * 10 });
    }

    // The explorer's lantern
    this.lantern = new THREE.PointLight(0xffc888, 3.2, 6, 1.6);
    s.add(this.lantern);

    // Rune circle (lit under shrines)
    const runeTex = new THREE.CanvasTexture(runeCircle());
    runeTex.colorSpace = THREE.SRGBColorSpace;
    this.rune = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), new THREE.MeshBasicMaterial({ map: runeTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.6 }));
    this.rune.rotation.x = -Math.PI / 2;
    this.rune.position.set(PROP.x, 0.02, PROP.z);
    this.rune.visible = false;
    s.add(this.rune);

    // Rubble in the foreground (falls into the tilt-shift blur)
    for (const [x, z, r] of [[-3.8, 3.6, 0.35], [-3.3, 3.9, 0.22], [3.6, 3.7, 0.4], [4.2, 3.3, 0.25]]) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r), stone);
      rock.position.set(x, r * 0.6, z);
      rock.castShadow = true;
      s.add(rock);
    }
  }

  // ------------------------------------------------------------------ lifecycle

  start(look: Look): void {
    this.active = true;
    this.player?.dispose(this.scene);
    this.player = new Actor(this.scene, look, START, 2.4);
    this.clearProp();
  }

  stop(): void {
    this.active = false;
    this.clearProp();
    this.player?.dispose(this.scene);
    this.player = undefined;
    this.tweens.length = 0;
  }

  setDepth(depth: number): void {
    const d = DEPTHS[Math.min(depth, DEPTHS.length - 1)];
    this.fog.color.setHex(d.fog);
    (this.scene.background as THREE.Color).setHex(d.fog);
    for (const t of this.torches) t.light.color.setHex(d.tint);
    this.hemi.color.setHex(depth === 3 ? 0x8a60c8 : 0x6a70c8);
  }

  setSize(w: number, h: number): void {
    this.composer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ------------------------------------------------------------------ rooms

  /** Walks the explorer in from the left and sets out the room's contents. */
  enterRoom(room: Room | null, onArrive: () => void, relic?: Item): void {
    this.clearProp();
    if (room) this.buildProp(room, relic);
    const p = this.player!;
    p.mesh.position.copy(START);
    p.facing = 1;
    p.walkTo(STAND, () => {
      p.facing = 1;
      onArrive();
    });
  }

  walkToDoor(i: number, onDone: () => void): void {
    const d = DOORS[i];
    this.player?.walkTo(new THREE.Vector3(d.x, 0, d.z + 0.5), onDone);
  }

  /** Walks the explorer over to the room's contents (chest, shrine, stairs...). */
  approach(onDone: () => void): void {
    this.player?.walkTo(new THREE.Vector3(PROP.x - 0.9, 0, STAND.z), () => {
      if (this.player) this.player.facing = 1;
      onDone();
    });
  }

  setDoorsLit(on: boolean): void {
    for (const d of this.doors) d.visible = on;
  }

  private billboard(canvas: HTMLCanvasElement, px: number, pos: THREE.Vector3, glow = 0.25): THREE.Mesh {
    const tex = pixelTexture(canvas);
    const w = canvas.width * px, h = canvas.height * px;
    const geo = new THREE.PlaneGeometry(w, h);
    geo.translate(0, h / 2, 0);
    const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: glow });
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5 });
    m.position.copy(pos);
    this.scene.add(m);
    this.propParts.push(m);
    return m;
  }

  private buildProp(room: Room, relic?: Item): void {
    switch (room.kind) {
      case 'monster':
      case 'warden':
        this.spawnMonster(room.monster ?? 'cogling');
        break;
      case 'chest':
        this.prop = this.billboard(chestSprite(false), PX * 1.1, PROP);
        break;
      case 'shrine':
        this.prop = this.billboard(shrineSprite(), PX * 1.2, PROP, 0.5);
        this.rune.visible = true;
        break;
      case 'salvage':
        this.prop = this.billboard(salvageSprite(), PX * 1.2, PROP);
        break;
      case 'stairs':
        this.prop = this.billboard(stairsSprite(), PX * 1.5, new THREE.Vector3(PROP.x + 0.4, 0, PROP.z - 0.4), 0.15);
        break;
      case 'trap': {
        const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.7), new THREE.MeshStandardMaterial({ color: 0x4a4250, roughness: 0.6, metalness: 0.4 }));
        plate.rotation.x = -Math.PI / 2;
        plate.position.set(PROP.x - 0.4, 0.015, PROP.z + 0.2);
        this.scene.add(plate);
        this.propParts.push(plate);
        const spikes = this.billboard(spikesSprite(), PX * 1.3, new THREE.Vector3(PROP.x - 0.4, -0.7, PROP.z + 0.2));
        spikes.visible = false;
        this.prop = spikes;
        break;
      }
      case 'relic': {
        const top = new THREE.MeshStandardMaterial({ map: pixelTexture(plinthTop()), roughness: 0.6 });
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.9, 0.7), [top, top, top, top, top, top]);
        plinth.position.set(PROP.x, 0.45, PROP.z);
        plinth.castShadow = true;
        this.scene.add(plinth);
        this.propParts.push(plinth);
        if (relic) {
          this.relic = this.billboard(itemIcon(relic), 0.6 / ICON, new THREE.Vector3(PROP.x, 0.92, PROP.z), 0.8);
        }
        const beam = new THREE.SpotLight(0xffe0a0, 12, 6, 0.35, 0.6, 1.4);
        beam.position.set(PROP.x, 4.5, PROP.z + 0.5);
        beam.target.position.set(PROP.x, 0.9, PROP.z);
        this.scene.add(beam, beam.target);
        this.propParts.push(beam, beam.target);
        this.prop = plinth;
        break;
      }
    }
  }

  private spawnMonster(kind: MonsterKind): void {
    let sheet = this.sheets.get(kind);
    if (!sheet) this.sheets.set(kind, (sheet = monsterSheet(kind)));
    const tex = pixelTexture(sheet.canvas);
    tex.repeat.set(1 / sheet.frames, 1);
    const px = (1 / 48) * 1.4 * (kind === 'behemoth' ? 0.95 : kind === 'golem' ? 1.15 : 1);
    const w = sheet.fw * px, h = sheet.fh * px;
    const geo = new THREE.PlaneGeometry(w, h);
    geo.translate(0, h / 2 - 2 * px, 0);
    const mat = new THREE.MeshStandardMaterial({
      map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1, emissive: 0xffffff, emissiveMap: tex,
      emissiveIntensity: kind === 'wisp' ? 1.1 : 0.3,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5 });
    mesh.position.set(PROP.x + 0.3, kind === 'wisp' ? 0.35 : 0, PROP.z);
    mesh.scale.x = -1; // monsters face left, toward the explorer
    this.scene.add(mesh);
    this.propParts.push(mesh);
    this.monster = { mesh, tex, frames: sheet.frames, t: 0, flash: 0, kind };
    this.prop = mesh;
  }

  private clearProp(): void {
    for (const o of this.propParts) {
      this.scene.remove(o);
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          (m as THREE.MeshStandardMaterial).map?.dispose();
          m.dispose();
        }
      }
    }
    this.propParts = [];
    this.prop = this.monster = this.relic = undefined;
    this.rune.visible = false;
  }

  // ------------------------------------------------------------------ animation hooks

  private tween(dur: number, step: (p: number) => void, done?: () => void): void {
    this.tweens.push({ t: 0, dur, step, done });
  }

  /** The explorer lunges at the monster; onHit fires at the moment of impact. */
  playerLunge(onHit: () => void): void {
    const p = this.player;
    if (!p) return onHit();
    const from = p.mesh.position.x;
    const to = (this.monster?.mesh.position.x ?? PROP.x) - 0.85;
    let hit = false;
    this.tween(0.5, (t) => {
      const k = t < 0.45 ? t / 0.45 : 1 - (t - 0.45) / 0.55;
      p.mesh.position.x = from + (to - from) * Math.sin((k * Math.PI) / 2);
      if (!hit && t >= 0.45) {
        hit = true;
        onHit();
      }
    });
  }

  monsterLunge(onHit: () => void, heavy = false): void {
    const m = this.monster;
    if (!m) return onHit();
    const from = m.mesh.position.x;
    const to = (this.player?.mesh.position.x ?? STAND.x) + 0.9;
    let hit = false;
    this.tween(heavy ? 0.75 : 0.5, (t) => {
      const k = t < 0.5 ? t / 0.5 : 1 - (t - 0.5) / 0.5;
      m.mesh.position.x = from + (to - from) * k * k;
      if (heavy) m.mesh.position.y = (m.kind === 'wisp' ? 0.35 : 0) + Math.sin(Math.min(1, t * 2) * Math.PI) * 0.5;
      if (!hit && t >= 0.5) {
        hit = true;
        onHit();
      }
    });
  }

  monsterHurt(): void {
    if (this.monster) this.monster.flash = 0.25;
  }

  monsterDodge(): void {
    const m = this.monster;
    if (!m) return;
    const base = m.mesh.position.x;
    this.tween(0.4, (t) => { m.mesh.position.x = base + Math.sin(t * Math.PI) * 0.6; });
  }

  monsterDie(onDone: () => void): void {
    const m = this.monster;
    if (!m) return onDone();
    this.tween(0.6, (t) => {
      m.mesh.scale.set(-(1 + t * 0.3), 1 - t, 1);
      (m.mesh.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.3 + t * 3;
    }, () => {
      m.mesh.visible = false;
      onDone();
    });
  }

  playerHurt(): void {
    if (this.player) this.player.hop = 0.35;
  }

  openChest(): void {
    if (!this.prop || !(this.prop instanceof THREE.Mesh)) return;
    const mat = this.prop.material as THREE.MeshStandardMaterial;
    mat.map?.dispose();
    const tex = pixelTexture(chestSprite(true));
    mat.map = tex;
    mat.emissiveMap = tex;
    mat.emissiveIntensity = 0.6;
    mat.needsUpdate = true;
  }

  springTrap(): void {
    const sp = this.prop;
    if (!sp) return;
    sp.visible = true;
    this.tween(0.15, (t) => { sp.position.y = -0.7 + t * 0.7; });
  }

  /** Lifts the relic off its plinth (taken) or removes the room prop (salvage gathered). */
  takeProp(): void {
    const r = this.relic ?? this.prop;
    if (!r) return;
    const y0 = r.position.y;
    this.tween(0.5, (t) => {
      r.position.y = y0 + t * 0.8;
      r.scale.setScalar(Math.max(0.01, 1 - t));
    }, () => { r.visible = false; });
  }

  // ------------------------------------------------------------------ frame

  update(dt: number): void {
    this.time += dt;
    for (const t of this.torches) {
      const f = 1 + Math.sin(this.time * 9 + t.phase) * 0.08 + Math.sin(this.time * 23 + t.phase * 2) * 0.05;
      t.light.intensity = 4 * f;
      t.flame.scale.set(0.5 * f, 0.75 * (2 - f), 1);
    }
    for (const d of this.doors) ((d.material as THREE.MeshBasicMaterial).opacity = 0.22 + Math.sin(this.time * 2) * 0.08);
    (this.rune.material as THREE.MeshBasicMaterial).opacity = 0.45 + Math.sin(this.time * 2) * 0.2;
    const m = this.monster;
    if (m) {
      m.t += dt;
      m.tex.offset.x = (Math.floor(m.t * 3) % m.frames) / m.frames;
      m.flash = Math.max(0, m.flash - dt);
      (m.mesh.material as THREE.MeshStandardMaterial).emissiveIntensity = m.flash > 0 ? 2.5 : m.kind === 'wisp' ? 1.1 : 0.3;
      if (m.kind === 'wisp') m.mesh.position.y = 0.35 + Math.sin(m.t * 2.5) * 0.12;
    }
    if (this.relic) this.relic.rotation.y = 0;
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
    if (this.player) {
      this.player.update(dt, this.camera);
      const pp = this.player.mesh.position;
      this.lantern.position.set(pp.x + 0.3, 1.4, pp.z + 0.6);
    }
  }

  render(dt: number): void {
    this.composer.render(dt);
  }

  /** Screen position (0..1) of a world point, for floating UI. */
  project(v: THREE.Vector3): { x: number; y: number } {
    const p = v.clone().project(this.camera);
    return { x: (p.x + 1) / 2, y: (1 - p.y) / 2 };
  }

  anchor(what: 'player' | 'prop' | 'door0' | 'door1'): THREE.Vector3 {
    if (what === 'player') return (this.player?.mesh.position.clone() ?? STAND.clone()).add(new THREE.Vector3(0, 1.75, 0));
    if (what === 'prop') {
      const h = this.monster ? (this.monster.kind === 'behemoth' ? 2.95 : this.monster.kind === 'golem' ? 2.0 : 1.5) : 1.6;
      return new THREE.Vector3(this.monster?.mesh.position.x ?? PROP.x, h, PROP.z);
    }
    const d = DOORS[what === 'door0' ? 0 : 1];
    return new THREE.Vector3(d.x, 2.95, d.z);
  }
}
