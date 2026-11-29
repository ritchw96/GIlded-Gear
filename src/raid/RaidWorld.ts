import { sfx } from '../audio/sfx';
import * as THREE from 'three';
import {
  BloomEffect, EffectComposer, EffectPass, KernelSize, RenderPass, TiltShiftEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect,
} from 'postprocessing';
import type { Look } from '../game/customers';
import { MATERIALS, type MaterialBag, type MaterialId } from '../game/materials';
import { ANIMS, CHAR_PX, FH, FRAME_COUNT, FW, characterSheet } from '../world/characters';
import { gearTexture, pixelTexture } from '../world/textures';
import { flagstones, ring, runeCircle, softDisc } from './arena';
import { monsterSheet, type MonsterKind } from './monsters';
import type { GearLevels } from '../game/workshop';
import { rollUpgrades, type Loadout, type Upgrade, type WeaponId } from './weapons';
import { TIERS, type Tier } from '../game/progression';

/** Seconds of horde before the boss arrives. */
export const RAID_LENGTH = 180;
export const BOSS_NAME = 'The Brass Behemoth';
const ARENA = 26;
const PX = 1 / 48;
/** Most monsters alive at once (was 230: the screen filled up faster than any build could clear it). */
const MAX_ENEMIES = 140;

interface Stats { hp: number; speed: number; dmg: number; xp: number; scale: number; drop: [MaterialId, number][] }
const MONSTERS: Record<MonsterKind, Stats> = {
  cogling: { hp: 10, speed: 1.9, dmg: 6, xp: 1, scale: 1, drop: [['cogs', 0.2]] },
  gremlin: { hp: 20, speed: 2.5, dmg: 8, xp: 2, scale: 1, drop: [['fang', 0.18]] },
  wisp: { hp: 14, speed: 3.0, dmg: 7, xp: 2, scale: 1, drop: [['aether', 0.22]] },
  golem: { hp: 70, speed: 1.15, dmg: 14, xp: 6, scale: 1.25, drop: [['core', 0.45], ['cogs', 0.4]] },
  behemoth: { hp: 2000, speed: 1.3, dmg: 20, xp: 0, scale: 1.9, drop: [] },
};

interface Enemy {
  kind: MonsterKind; mesh: THREE.Mesh; x: number; z: number; hp: number; maxHp: number; speed: number; dmg: number; xp: number;
  t: number; flash: number; gearHit: number; auraHit: number; dead: boolean; facing: number; radius: number;
}
interface Bolt { mesh: THREE.Mesh; x: number; z: number; vx: number; vz: number; life: number; dmg: number; pierce: number; hit: Set<Enemy> }
interface Pool { mesh: THREE.Mesh; x: number; z: number; r: number; life: number; tick: number; dmg: number }
interface Lob { mesh: THREE.Mesh; fx: number; fz: number; tx: number; tz: number; t: number; r: number; dmg: number; life: number }
interface Pickup { mesh: THREE.Mesh; x: number; z: number; xp: number; mat?: MaterialId; pulled: boolean; t: number }
interface Arc { line: THREE.Line; life: number }
interface Slam { mesh: THREE.Mesh; x: number; z: number; t: number }

export interface RaidEvents {
  levelUp(choices: Upgrade[]): void;
  hp(cur: number, max: number, hurt: boolean): void;
  xp(cur: number, need: number, level: number): void;
  loot(bag: MaterialBag): void;
  kills(n: number): void;
  time(t: number): void;
  boss(frac: number): void;
  end(victory: boolean): void;
}

/** Raid Mode: an HD-2D horde-survivor arena with auto-firing steampunk weapons. */
export class RaidWorld {
  active = false;
  paused = false;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 80);
  private readonly composer: EffectComposer;
  private events!: RaidEvents;

  // Shared render resources
  private readonly monsterMats = new Map<MonsterKind, { frames: THREE.Material[]; flash: THREE.Material; geo: THREE.PlaneGeometry }>();
  private readonly pools = new Map<MonsterKind, THREE.Mesh[]>();
  private readonly boltGeo = new THREE.SphereGeometry(0.1, 8, 6);
  private readonly boltMat = new THREE.MeshBasicMaterial({ color: 0xffe0a0 });
  private readonly gemGeo = new THREE.OctahedronGeometry(0.13);
  private readonly matGeo = new THREE.OctahedronGeometry(0.2);
  private readonly gemMats = [0x6fe0ff, 0x8cf07a, 0xffd060].map((c) => new THREE.MeshBasicMaterial({ color: c }));
  private readonly lootMats = new Map<MaterialId, THREE.Material>();
  private readonly poolTex = new THREE.CanvasTexture(softDisc('rgba(120,255,110,0.55)', 'rgba(60,200,60,0.9)'));
  private readonly slamTex = new THREE.CanvasTexture(softDisc('rgba(255,70,40,0.35)', 'rgba(255,60,30,0.9)'));
  private readonly gearTex = pixelTexture(gearTexture(10));

  // Player
  private player!: THREE.Mesh;
  private playerTex?: THREE.CanvasTexture;
  private lantern!: THREE.PointLight;
  private px = 0;
  private pz = 0;
  private facing = 1;
  private input = new THREE.Vector2();
  private walkT = 0;
  private hp = 100;
  private maxHp = 100;
  private invuln = 0;
  private hurtFlash = 0;

  // Run state
  private loadout: Loadout = { weapons: {}, passives: {} };
  private cds: Partial<Record<WeaponId, number>> = {};
  private enemies: Enemy[] = [];
  private bolts: Bolt[] = [];
  private poolsFx: Pool[] = [];
  private lobs: Lob[] = [];
  private pickups: Pickup[] = [];
  private arcs: Arc[] = [];
  private slams: Slam[] = [];
  private gears: THREE.Mesh[] = [];
  private aura!: THREE.Mesh;
  private grid = new Map<number, Enemy[]>();
  private time = 0;
  private spawnAcc = 0;
  private level = 1;
  private xp = 0;
  private kills = 0;
  private loot: MaterialBag = {};
  private boss?: Enemy;
  private bossSpawned = false;
  private bossSlam = 4;
  private bossSummon = 6;
  private ending = -1;
  private lastTimeEvent = -1;
  private pendingLevels = 0;
  private ambient: THREE.Object3D[] = [];
  private gear: GearLevels = {};
  /** The night's danger tier (chosen at closing time). */
  private tier: Tier = TIERS[0];

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    this.scene.background = new THREE.Color(0x0c0812);
    this.scene.fog = new THREE.Fog(0x100a16, 12, 30);
    this.composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(new EffectPass(
      this.camera,
      new BloomEffect({ luminanceThreshold: 0.6, intensity: 1.4, mipmapBlur: true, radius: 0.7 }),
      new TiltShiftEffect({ focusArea: 0.55, feather: 0.3, offset: 0.0, kernelSize: KernelSize.SMALL }),
      new VignetteEffect({ darkness: 0.6, offset: 0.3 }),
      new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }),
    ));
    for (const t of [this.poolTex, this.slamTex]) t.colorSpace = THREE.SRGBColorSpace;
    for (const id of Object.keys(MATERIALS) as MaterialId[]) {
      this.lootMats.set(id, new THREE.MeshStandardMaterial({ color: MATERIALS[id].color, emissive: MATERIALS[id].color, emissiveIntensity: 1.1, metalness: 0.4, roughness: 0.3 }));
    }
    for (const kind of Object.keys(MONSTERS) as MonsterKind[]) this.buildMonsterMats(kind);
    this.buildArena();
  }

  // ------------------------------------------------------------------ setup

  private buildMonsterMats(kind: MonsterKind): void {
    const sheet = monsterSheet(kind);
    const s = MONSTERS[kind].scale;
    const frames: THREE.Material[] = [];
    let first!: THREE.CanvasTexture;
    for (let f = 0; f < sheet.frames; f++) {
      const tex = pixelTexture(sheet.canvas);
      tex.repeat.set(1 / sheet.frames, 1);
      tex.offset.x = f / sheet.frames;
      if (f === 0) first = tex;
      frames.push(new THREE.MeshStandardMaterial({
        map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1,
        emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: kind === 'wisp' ? 1.1 : 0.32,
      }));
    }
    const flash = new THREE.MeshStandardMaterial({ map: first, alphaTest: 0.5, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: first, emissiveIntensity: 3 });
    const geo = new THREE.PlaneGeometry(sheet.fw * PX * s, sheet.fh * PX * s);
    geo.translate(0, (sheet.fh * PX * s) / 2 - 2 * PX * s, 0);
    this.monsterMats.set(kind, { frames, flash, geo });
    this.pools.set(kind, []);
  }

  private buildArena(): void {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(ARENA * 2 + 24, ARENA * 2 + 24),
      new THREE.MeshStandardMaterial({ map: pixelTexture(flagstones(), (ARENA * 2 + 24) / 4, (ARENA * 2 + 24) / 4), roughness: 0.95 }),
    );
    floor.rotation.x = -Math.PI / 2;
    this.scene.add(floor);

    this.scene.add(new THREE.HemisphereLight(0x6a70c8, 0x1c1018, 0.75));
    const moon = new THREE.DirectionalLight(0x9ab0ff, 0.7);
    moon.position.set(-5, 10, 4);
    this.scene.add(moon);
    this.lantern = new THREE.PointLight(0xffc070, 7, 9, 1.4);
    this.scene.add(this.lantern);

    // Glowing rune circles on the floor
    const runeTex = new THREE.CanvasTexture(runeCircle());
    runeTex.colorSpace = THREE.SRGBColorSpace;
    for (const [x, z, s] of [[0, 0, 6], [-14, -10, 4], [15, 9, 5], [12, -16, 3.5], [-16, 14, 4.5]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ map: runeTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55 }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.02, z);
      m.userData.pulse = Math.random() * 6;
      this.scene.add(m);
      this.ambient.push(m);
    }

    // Ruined pillars and braziers
    const stone = new THREE.MeshStandardMaterial({ color: 0x5a5262, roughness: 0.9 });
    const iron = new THREE.MeshStandardMaterial({ color: 0x3a3430, metalness: 0.7, roughness: 0.5 });
    const flameTex = new THREE.CanvasTexture(softDisc('rgba(255,200,110,1)', 'rgba(255,110,40,0.8)'));
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + 0.2;
      const r = ARENA - 1 + (i % 3);
      const h = 1.5 + ((i * 37) % 10) / 3;
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, h, 10), stone);
      p.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r);
      this.scene.add(p);
    }
    for (const [x, z] of [[-8, -6], [9, -7], [-9, 8], [8, 9], [0, -15], [0, 15]]) {
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.2, 0.9, 10), iron);
      bowl.position.set(x, 0.45, z);
      this.scene.add(bowl);
      const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, blending: THREE.AdditiveBlending, depthWrite: false }));
      flame.position.set(x, 1.15, z);
      flame.scale.set(0.9, 1.2, 1);
      flame.userData.flame = Math.random() * 6;
      this.scene.add(flame);
      this.ambient.push(flame);
      const light = new THREE.PointLight(0xff8a40, 4, 7, 1.6);
      light.position.set(x, 1.4, z);
      this.scene.add(light);
    }

    // Aether aura ring (shown once the weapon is owned)
    this.aura = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(ring('rgba(190,140,255,0.9)')), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.aura.rotation.x = -Math.PI / 2;
    this.aura.visible = false;
    this.scene.add(this.aura);
  }

  setSize(w: number, h: number): void {
    this.composer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }

  // ------------------------------------------------------------------ run lifecycle

  start(look: Look, events: RaidEvents, gear: GearLevels = {}, tier = 0): void {
    this.stop();
    this.tier = TIERS[tier] ?? TIERS[0];
    this.events = events;
    this.active = true;
    this.paused = false;
    this.time = 0;
    this.spawnAcc = 0;
    this.level = 1;
    this.xp = 0;
    this.kills = 0;
    this.loot = {};
    this.gear = gear;
    this.hp = this.maxHp = 120 + 15 * (gear.coat ?? 0);
    this.invuln = 0;
    this.px = 0;
    this.pz = 0;
    this.boss = undefined;
    this.bossSpawned = false;
    this.ending = -1;
    this.pendingLevels = 0;
    this.loadout = { weapons: { pistol: 1 }, passives: {} };
    if (gear.holster) {
      const extra: WeaponId[] = ['gears', 'tesla', 'flask', 'aura'];
      this.loadout.weapons[extra[Math.floor(Math.random() * extra.length)]] = 1;
    }
    this.cds = {};

    this.playerTex = pixelTexture(characterSheet(look));
    this.playerTex.repeat.set(1 / FRAME_COUNT, 1);
    const geo = new THREE.PlaneGeometry(FW * CHAR_PX, FH * CHAR_PX);
    geo.translate(0, (FH * CHAR_PX) / 2 - 2 * CHAR_PX, 0);
    this.player = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      map: this.playerTex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1, emissive: 0xffffff, emissiveMap: this.playerTex, emissiveIntensity: 0.35,
    }));
    this.scene.add(this.player);
    this.syncGears();
    this.events.hp(this.hp, this.maxHp, false);
    this.events.xp(0, this.xpNeed(), 1);
    this.events.loot(this.loot);
    this.events.kills(0);
  }

  stop(): void {
    for (const e of this.enemies) this.scene.remove(e.mesh);
    for (const list of [this.bolts, this.poolsFx, this.lobs, this.pickups, this.slams]) for (const o of list) this.scene.remove(o.mesh);
    for (const a of this.arcs) {
      this.scene.remove(a.line);
      a.line.geometry.dispose();
    }
    for (const g of this.gears) this.scene.remove(g);
    this.enemies = [];
    this.bolts = [];
    this.poolsFx = [];
    this.lobs = [];
    this.pickups = [];
    this.arcs = [];
    this.slams = [];
    this.gears = [];
    if (this.player) {
      this.scene.remove(this.player);
      this.player.geometry.dispose();
      (this.player.material as THREE.Material).dispose();
    }
    this.playerTex?.dispose();
    this.aura.visible = false;
    this.active = false;
  }

  setInput(x: number, y: number): void {
    this.input.set(x, y);
    if (this.input.lengthSq() > 1) this.input.normalize();
  }

  choose(u: Upgrade): void {
    if (u.kind === 'heal') this.heal(40);
    else if (u.kind === 'weapon') this.loadout.weapons[u.id] = u.level;
    else {
      this.loadout.passives[u.id] = u.level;
      if (u.id === 'vigour') {
        this.maxHp += 20;
        this.heal(20);
      }
    }
    this.syncGears();
    this.pendingLevels--;
    if (this.pendingLevels > 0) this.events.levelUp(rollUpgrades(this.loadout));
    else this.paused = false;
    this.events.xp(this.xp, this.xpNeed(), this.level);
  }

  get stats(): { level: number; kills: number; time: number; loot: MaterialBag; loadout: Loadout } {
    return { level: this.level, kills: this.kills, time: this.time, loot: this.loot, loadout: this.loadout };
  }

  // ------------------------------------------------------------------ helpers

  private xpNeed(): number {
    // Early levels come quickly so the first upgrades arrive before the horde builds up.
    return 3 + this.level * 3 + Math.max(0, this.level - 6) * 2;
  }

  private heal(n: number): void {
    this.hp = Math.min(this.maxHp, this.hp + n);
    this.events.hp(this.hp, this.maxHp, false);
  }

  private lv(id: WeaponId): number {
    return this.loadout.weapons[id] ?? 0;
  }

  private get might(): number {
    return (1 + 0.12 * (this.loadout.passives.might ?? 0)) * (1 + 0.08 * (this.gear.edge ?? 0));
  }

  private get haste(): number {
    return 1 - 0.08 * (this.loadout.passives.haste ?? 0);
  }

  private get magnet(): number {
    return 1.6 * (1 + 0.35 * (this.loadout.passives.magnet ?? 0)) * (1 + 0.2 * (this.gear.lodestone ?? 0));
  }

  private get speed(): number {
    return 4.2 * (1 + 0.1 * (this.loadout.passives.boots ?? 0)) * (1 + 0.06 * (this.gear.boots ?? 0));
  }

  private syncGears(): void {
    const lv = this.lv('gears');
    const n = lv ? 2 + (lv >= 2 ? 1 : 0) + (lv >= 4 ? 1 : 0) + (lv >= 5 ? 2 : 0) : 0;
    while (this.gears.length < n) {
      const g = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.75), new THREE.MeshBasicMaterial({ map: this.gearTex, alphaTest: 0.5, color: 0xffe0a0, side: THREE.DoubleSide }));
      this.scene.add(g);
      this.gears.push(g);
    }
    this.aura.visible = this.lv('aura') > 0;
  }

  private cell(x: number, z: number): number {
    return (Math.floor(x / 1.5) + 200) * 1000 + (Math.floor(z / 1.5) + 200);
  }

  private near(x: number, z: number, r: number, fn: (e: Enemy) => void): void {
    const c = Math.ceil(r / 1.5);
    const cx = Math.floor(x / 1.5), cz = Math.floor(z / 1.5);
    for (let i = -c; i <= c; i++) for (let j = -c; j <= c; j++) {
      const list = this.grid.get((cx + i + 200) * 1000 + (cz + j + 200));
      if (!list) continue;
      for (const e of list) {
        if (e.dead) continue;
        const dx = e.x - x, dz = e.z - z;
        if (dx * dx + dz * dz <= (r + e.radius) * (r + e.radius)) fn(e);
      }
    }
  }

  private nearest(x: number, z: number, max: number, exclude?: Set<Enemy>): Enemy | undefined {
    let best: Enemy | undefined, bd = max * max;
    for (const e of this.enemies) {
      if (e.dead || exclude?.has(e)) continue;
      const d = (e.x - x) ** 2 + (e.z - z) ** 2;
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  // ------------------------------------------------------------------ enemies

  private spawn(kind: MonsterKind, x: number, z: number): Enemy {
    const st = MONSTERS[kind];
    const mats = this.monsterMats.get(kind)!;
    const mesh = this.pools.get(kind)!.pop() ?? new THREE.Mesh(mats.geo, mats.frames[0]);
    mesh.material = mats.frames[0];
    mesh.scale.set(1, 1, 1);
    this.scene.add(mesh);
    // Monsters toughen as the night goes on (x1.8 by the boss, down from x2.4).
    const scale = (kind === 'behemoth' ? 1 + (this.tier.hp - 1) * 0.7 : 1 + this.time / 220) * (kind === 'behemoth' ? 1 : this.tier.hp);
    const e: Enemy = {
      kind, mesh, x, z, hp: st.hp * scale, maxHp: st.hp * scale, speed: st.speed * (0.9 + Math.random() * 0.2), dmg: Math.round(st.dmg * this.tier.dmg), xp: st.xp,
      t: Math.random(), flash: 0, gearHit: 0, auraHit: 0, dead: false, facing: 1, radius: 0.35 * st.scale,
    };
    this.enemies.push(e);
    return e;
  }

  private spawnWave(dt: number): void {
    const t = this.time;
    // Spawns per second: 0.7 at the start, ~4.3 by the boss (was 1.1 rising to 9.2; ~450 monsters a run instead of ~930).
    const rate = this.bossSpawned ? 0.6 : 0.7 + t * 0.02;
    this.spawnAcc += dt * rate;
    while (this.spawnAcc >= 1 && this.enemies.length < MAX_ENEMIES) {
      this.spawnAcc -= 1;
      const weights: [MonsterKind, number][] = [
        ['cogling', 10], ['gremlin', t > 25 ? 6 : 0], ['wisp', t > 45 ? 5 : 0], ['golem', t > 90 ? 1.5 + t / 90 : 0],
      ];
      const total = weights.reduce((s, [, w]) => s + w, 0);
      let r = Math.random() * total;
      let kind: MonsterKind = 'cogling';
      for (const [k, w] of weights) if ((r -= w) < 0) {
        kind = k;
        break;
      }
      const a = Math.random() * Math.PI * 2, d = 13 + Math.random() * 3;
      this.spawn(kind, THREE.MathUtils.clamp(this.px + Math.cos(a) * d, -ARENA, ARENA), THREE.MathUtils.clamp(this.pz + Math.sin(a) * d, -ARENA, ARENA));
    }
    if (this.spawnAcc > 1) this.spawnAcc = 1;
  }

  private damage(e: Enemy, dmg: number): void {
    if (e.dead) return;
    e.hp -= dmg;
    e.flash = 0.08;
    if (e === this.boss) this.events.boss(Math.max(0, e.hp / e.maxHp));
    if (e.hp <= 0) this.kill(e);
  }

  private kill(e: Enemy): void {
    e.dead = true;
    this.kills++;
    this.events.kills(this.kills);
    if (e.xp > 0) this.drop(e.x, e.z, e.xp);
    for (const [mat, p] of MONSTERS[e.kind].drop) if (Math.random() < p) this.drop(e.x + 0.2, e.z + 0.2, 0, mat);
    if (e === this.boss) {
      const bag: [MaterialId, number][] = [['heart', 1], ['cogs', 10], ['core', 4], ['aether', 4], ['fang', 3]];
      for (const [mat, n] of bag) for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, d = 0.5 + Math.random() * 2;
        this.drop(e.x + Math.cos(a) * d, e.z + Math.sin(a) * d, 0, mat);
      }
      for (const o of this.enemies) if (o !== e && !o.dead) this.kill(o);
      this.ending = 3;
    }
  }

  private drop(x: number, z: number, xp: number, mat?: MaterialId): void {
    const mesh = new THREE.Mesh(mat ? this.matGeo : this.gemGeo, mat ? this.lootMats.get(mat)! : this.gemMats[xp >= 6 ? 2 : xp >= 2 ? 1 : 0]);
    mesh.position.set(x, 0.3, z);
    this.scene.add(mesh);
    this.pickups.push({ mesh, x, z, xp, mat, pulled: false, t: Math.random() * 6 });
  }

  private hurt(dmg: number): void {
    if (this.invuln > 0 || this.ending >= 0) return;
    this.hp -= dmg;
    this.invuln = 0.8;
    this.hurtFlash = 0.25;
    this.events.hp(Math.max(0, this.hp), this.maxHp, true);
    if (this.hp <= 0) {
      this.ending = 1.2;
      this.paused = false;
    }
  }

  // ------------------------------------------------------------------ weapons

  private fireWeapons(dt: number): void {
    const might = this.might, haste = this.haste;
    const tick = (id: WeaponId, cd: number, fire: () => void) => {
      if (!this.lv(id)) return;
      this.cds[id] = (this.cds[id] ?? 0) - dt;
      if ((this.cds[id] ?? 0) <= 0) {
        fire();
        this.cds[id] = cd * haste;
      }
    };
    // Steam pistol
    const pl = this.lv('pistol');
    tick('pistol', pl >= 4 ? 0.45 : 0.62, () => {
      const n = 1 + (pl >= 3 ? 1 : 0) + (pl >= 5 ? 1 : 0);
      const used = new Set<Enemy>();
      for (let i = 0; i < n; i++) {
        const t = this.nearest(this.px, this.pz, 12, used) ?? this.nearest(this.px, this.pz, 12);
        if (!t) return;
        used.add(t);
        const dx = t.x - this.px, dz = t.z - this.pz, d = Math.hypot(dx, dz) || 1;
        const mesh = new THREE.Mesh(this.boltGeo, this.boltMat);
        mesh.scale.set(1, 1, 2.2);
        mesh.position.set(this.px, 0.8, this.pz);
        mesh.lookAt(this.px + dx, 0.8, this.pz + dz);
        this.scene.add(mesh);
        this.bolts.push({ mesh, x: this.px, z: this.pz, vx: (dx / d) * 16, vz: (dz / d) * 16, life: 1.2, dmg: 13 * (pl >= 2 ? 1.3 : 1) * might, pierce: pl >= 5 ? 3 : 1, hit: new Set() });
      }
    });
    // Tesla coil
    const tl = this.lv('tesla');
    tick('tesla', 1.5, () => {
      const strikes = tl >= 5 ? 2 : 1;
      for (let s = 0; s < strikes; s++) {
        const chain = 3 + (tl >= 2 ? 1 : 0) + (tl >= 4 ? 1 : 0);
        const reach = tl >= 4 ? 4 : 3.2;
        const hit = new Set<Enemy>();
        let from = { x: this.px, z: this.pz };
        let target = this.nearest(this.px, this.pz, 7, hit);
        const pts: THREE.Vector3[] = [new THREE.Vector3(this.px, 1, this.pz)];
        for (let i = 0; i < chain && target; i++) {
          hit.add(target);
          this.damage(target, 15 * (tl >= 3 ? 1.3 : 1) * might);
          const steps = 4;
          for (let k = 1; k <= steps; k++) {
            const f = k / steps;
            const jitter = k < steps ? 0.25 : 0;
            pts.push(new THREE.Vector3(from.x + (target.x - from.x) * f + (Math.random() - 0.5) * jitter, 0.9 + (Math.random() - 0.5) * jitter, from.z + (target.z - from.z) * f + (Math.random() - 0.5) * jitter));
          }
          from = { x: target.x, z: target.z };
          target = this.nearest(from.x, from.z, reach, hit);
        }
        if (pts.length > 1) {
          const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xc8f8ff }));
          this.scene.add(line);
          this.arcs.push({ line, life: 0.14 });
        }
      }
    });
    // Alchemist flask
    const fl = this.lv('flask');
    tick('flask', 2.8, () => {
      const n = 1 + (fl >= 3 ? 1 : 0) + (fl >= 5 ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const t = this.enemies.length ? this.enemies[Math.floor(Math.random() * this.enemies.length)] : undefined;
        const tx = t && Math.hypot(t.x - this.px, t.z - this.pz) < 9 ? t.x : this.px + (Math.random() - 0.5) * 8;
        const tz = t && Math.hypot(t.x - this.px, t.z - this.pz) < 9 ? t.z : this.pz + (Math.random() - 0.5) * 8;
        const mesh = new THREE.Mesh(this.boltGeo, new THREE.MeshBasicMaterial({ color: 0x9cff7a }));
        mesh.scale.setScalar(1.6);
        this.scene.add(mesh);
        this.lobs.push({ mesh, fx: this.px, fz: this.pz, tx, tz, t: 0, r: 1.3 * (fl >= 2 ? 1.35 : 1), dmg: 7 * (fl >= 4 ? 1.4 : 1) * might, life: fl >= 5 ? 4.5 : 3 });
      }
    });
    // Gear saws
    const gl = this.lv('gears');
    if (gl) {
      const radius = 1.7 + (gl >= 4 ? 0.5 : 0);
      const dmg = 8 * (gl >= 3 ? 1.3 : 1) * might;
      this.gears.forEach((g, i) => {
        const a = this.time * 3.2 + (i / this.gears.length) * Math.PI * 2;
        const gx = this.px + Math.cos(a) * radius, gz = this.pz + Math.sin(a) * radius;
        g.position.set(gx, 0.7, gz);
        g.quaternion.copy(this.camera.quaternion);
        g.rotateZ(this.time * 12);
        this.near(gx, gz, 0.45, (e) => {
          if (this.time - e.gearHit < 0.35) return;
          e.gearHit = this.time;
          this.damage(e, dmg);
        });
      });
    }
    // Aether aura
    const al = this.lv('aura');
    if (al) {
      const r = 1.7 * (al >= 2 ? 1.3 : 1) * (al >= 5 ? 1.4 : 1);
      const period = al >= 4 ? 0.35 : 0.5;
      this.aura.position.set(this.px, 0.05, this.pz);
      this.aura.scale.setScalar(r * 2 * (1 + Math.sin(this.time * 6) * 0.04));
      (this.aura.material as THREE.MeshBasicMaterial).opacity = 0.6 + Math.sin(this.time * 6) * 0.2;
      this.near(this.px, this.pz, r, (e) => {
        if (this.time - e.auraHit < period) return;
        e.auraHit = this.time;
        this.damage(e, 6 * (al >= 3 ? 1.4 : 1) * might);
      });
    }
  }

  // ------------------------------------------------------------------ frame

  update(dt: number): void {
    if (!this.active) return;
    dt = Math.min(dt, 0.05);
    if (!this.paused) this.simulate(dt);
    this.animate(dt);
  }

  private simulate(dt: number): void {
    if (this.ending >= 0) {
      this.ending -= dt;
      this.clearDead();
      this.collect(dt);
      if (this.ending < 0) {
        this.paused = true;
        this.events.end(this.hp > 0);
      }
      return;
    }
    this.time += dt;
    if (Math.floor(this.time * 4) !== this.lastTimeEvent) {
      this.lastTimeEvent = Math.floor(this.time * 4);
      this.events.time(this.time);
    }

    // Player movement
    this.px = THREE.MathUtils.clamp(this.px + this.input.x * this.speed * dt, -ARENA, ARENA);
    this.pz = THREE.MathUtils.clamp(this.pz - this.input.y * this.speed * dt, -ARENA, ARENA);
    if (Math.abs(this.input.x) > 0.1) this.facing = this.input.x > 0 ? 1 : -1;
    this.invuln -= dt;

    // Boss
    if (!this.bossSpawned && this.time >= RAID_LENGTH) {
      this.bossSpawned = true;
      const a = Math.random() * Math.PI * 2;
      this.boss = this.spawn('behemoth', this.px + Math.cos(a) * 10, this.pz + Math.sin(a) * 10);
      this.events.boss(1);
    }
    if (this.boss && !this.boss.dead) {
      this.bossSlam -= dt;
      this.bossSummon -= dt;
      if (this.bossSlam <= 0) {
        this.bossSlam = 4.5;
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.slamTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(this.px, 0.04, this.pz);
        this.scene.add(mesh);
        this.slams.push({ mesh, x: this.px, z: this.pz, t: 0 });
      }
      if (this.bossSummon <= 0) {
        this.bossSummon = 8;
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2;
          this.spawn('cogling', this.boss.x + Math.cos(a) * 2, this.boss.z + Math.sin(a) * 2);
        }
      }
    }
    for (let i = this.slams.length - 1; i >= 0; i--) {
      const s = this.slams[i];
      s.t += dt;
      const p = Math.min(1, s.t / 1.2);
      s.mesh.scale.setScalar(5 * p);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = 0.4 + p * 0.6;
      if (s.t >= 1.2) {
        if (Math.hypot(this.px - s.x, this.pz - s.z) < 2.5) this.hurt(20);
        this.scene.remove(s.mesh);
        this.slams.splice(i, 1);
      }
    }

    this.spawnWave(dt);

    // Enemies: chase, separate, hurt on contact
    this.grid.clear();
    for (const e of this.enemies) {
      const k = this.cell(e.x, e.z);
      let list = this.grid.get(k);
      if (!list) this.grid.set(k, (list = []));
      list.push(e);
    }
    for (const e of this.enemies) {
      if (e.dead) continue;
      const dx = this.px - e.x, dz = this.pz - e.z, d = Math.hypot(dx, dz) || 1;
      let vx = (dx / d) * e.speed, vz = (dz / d) * e.speed;
      if (e.kind === 'wisp') {
        vx += Math.cos(this.time * 3 + e.t * 9) * 1.2;
        vz += Math.sin(this.time * 3 + e.t * 9) * 1.2;
      }
      this.near(e.x, e.z, 0.4, (o) => {
        if (o === e) return;
        const ox = e.x - o.x, oz = e.z - o.z, od = Math.hypot(ox, oz) || 0.01;
        const push = (e.radius + o.radius - od) * 6;
        if (push > 0) {
          vx += (ox / od) * push;
          vz += (oz / od) * push;
        }
      });
      e.x += vx * dt;
      e.z += vz * dt;
      if (Math.abs(dx) > 0.1) e.facing = dx > 0 ? 1 : -1;
      if (d < e.radius + 0.35) this.hurt(e.dmg);
    }

    this.fireWeapons(dt);

    // Bolts
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      b.life -= dt;
      b.mesh.position.set(b.x, 0.8, b.z);
      this.near(b.x, b.z, 0.25, (e) => {
        if (b.pierce <= 0 || b.hit.has(e)) return;
        b.hit.add(e);
        b.pierce--;
        this.damage(e, b.dmg);
      });
      if (b.life <= 0 || b.pierce <= 0) {
        this.scene.remove(b.mesh);
        this.bolts.splice(i, 1);
      }
    }
    // Flasks in flight, then burning pools
    for (let i = this.lobs.length - 1; i >= 0; i--) {
      const l = this.lobs[i];
      l.t += dt / 0.6;
      const p = Math.min(1, l.t);
      l.mesh.position.set(l.fx + (l.tx - l.fx) * p, 0.6 + Math.sin(p * Math.PI) * 2.2, l.fz + (l.tz - l.fz) * p);
      if (p >= 1) {
        this.scene.remove(l.mesh);
        (l.mesh.material as THREE.Material).dispose();
        this.lobs.splice(i, 1);
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(l.r * 2, l.r * 2), new THREE.MeshBasicMaterial({ map: this.poolTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(l.tx, 0.03, l.tz);
        this.scene.add(mesh);
        this.poolsFx.push({ mesh, x: l.tx, z: l.tz, r: l.r, life: l.life, tick: 0, dmg: l.dmg });
      }
    }
    for (let i = this.poolsFx.length - 1; i >= 0; i--) {
      const p = this.poolsFx[i];
      p.life -= dt;
      p.tick -= dt;
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.min(1, p.life) * (0.75 + Math.sin(this.time * 10 + i) * 0.1);
      if (p.tick <= 0) {
        p.tick = 0.5;
        this.near(p.x, p.z, p.r, (e) => this.damage(e, p.dmg));
      }
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        p.mesh.geometry.dispose();
        this.poolsFx.splice(i, 1);
      }
    }

    this.clearDead();
    this.collect(dt);
  }

  /** Returns dead enemies' meshes to their pools. */
  private clearDead(): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.dead) continue;
      this.scene.remove(e.mesh);
      this.pools.get(e.kind)!.push(e.mesh);
      this.enemies.splice(i, 1);
    }
  }

  private collect(dt: number): void {
    const mag = this.magnet;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      const dx = this.px - p.x, dz = this.pz - p.z, d = Math.hypot(dx, dz);
      if (d < mag || this.ending >= 0) p.pulled = true;
      if (p.pulled) {
        const sp = 11 * dt;
        p.x += (dx / (d || 1)) * Math.min(d, sp);
        p.z += (dz / (d || 1)) * Math.min(d, sp);
      }
      if (d < 0.4) {
        this.scene.remove(p.mesh);
        this.pickups.splice(i, 1);
        sfx('pickup');
        if (p.mat) {
          // Richer tiers yield more per pickup (the fraction is a chance of one extra).
          const n = Math.floor(this.tier.loot) + (Math.random() < this.tier.loot % 1 ? 1 : 0);
          this.loot[p.mat] = (this.loot[p.mat] ?? 0) + n;
          this.events.loot(this.loot);
        } else {
          this.xp += p.xp;
          while (this.xp >= this.xpNeed()) {
            this.xp -= this.xpNeed();
            this.level++;
            this.pendingLevels++;
          }
          this.events.xp(this.xp, this.xpNeed(), this.level);
          if (this.pendingLevels > 0 && !this.paused && this.ending < 0) {
            this.paused = true;
            this.events.levelUp(rollUpgrades(this.loadout));
          }
        }
      }
    }
  }

  /** Visual updates that run even while paused (billboards, camera, glow). */
  private animate(dt: number): void {
    const cam = this.camera;
    const target = new THREE.Vector3(this.px, 0, this.pz);
    const want = new THREE.Vector3(this.px, 10.5, this.pz + 8.6);
    cam.position.lerp(want, this.paused ? 1 : 1 - Math.pow(0.002, dt));
    cam.lookAt(target.x, 0.6, target.z - 0.3);

    // Player sprite
    const moving = this.input.lengthSq() > 0.01 && !this.paused && this.ending < 0;
    this.walkT += dt;
    const frames = moving ? ANIMS.walk : ANIMS.idle;
    if (this.playerTex) this.playerTex.offset.x = frames[Math.floor(this.walkT * (moving ? 10 : 1.5)) % frames.length] / FRAME_COUNT;
    this.player.position.set(this.px, 0, this.pz);
    this.player.quaternion.copy(cam.quaternion);
    this.player.scale.x = this.facing;
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    const pm = this.player.material as THREE.MeshStandardMaterial;
    pm.emissive.setHex(this.hurtFlash > 0 ? 0xff4030 : 0xffffff);
    pm.emissiveIntensity = this.hurtFlash > 0 ? 1.2 : 0.35;
    this.player.visible = this.invuln > 0 && this.hp > 0 ? Math.floor(this.time * 20) % 2 === 0 || this.paused : true;
    this.lantern.position.set(this.px + 0.3 * this.facing, 1.4, this.pz + 0.3);

    for (const e of this.enemies) {
      const mats = this.monsterMats.get(e.kind)!;
      e.t += dt * (e.kind === 'golem' || e.kind === 'behemoth' ? 3 : 6);
      e.flash -= dt;
      e.mesh.material = e.flash > 0 ? mats.flash : mats.frames[Math.floor(e.t) % mats.frames.length];
      e.mesh.position.set(e.x, e.kind === 'wisp' ? 0.25 + Math.sin(e.t) * 0.1 : 0, e.z);
      e.mesh.quaternion.copy(cam.quaternion);
      e.mesh.scale.x = e.facing;
    }
    for (const p of this.pickups) {
      p.t += dt;
      p.mesh.position.set(p.x, 0.3 + Math.sin(p.t * 4) * 0.08, p.z);
      p.mesh.rotation.y += dt * 3;
    }
    for (let i = this.arcs.length - 1; i >= 0; i--) {
      const a = this.arcs[i];
      a.life -= dt;
      if (a.life <= 0) {
        this.scene.remove(a.line);
        a.line.geometry.dispose();
        (a.line.material as THREE.Material).dispose();
        this.arcs.splice(i, 1);
      }
    }
    for (const o of this.ambient) {
      if (o.userData.pulse !== undefined) ((o as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.4 + Math.sin(this.walkT * 1.5 + o.userData.pulse) * 0.2;
      if (o.userData.flame !== undefined) o.scale.set(0.9 + Math.sin(this.walkT * 14 + o.userData.flame) * 0.08, 1.2 + Math.sin(this.walkT * 11 + o.userData.flame) * 0.12, 1);
    }
  }

  render(dt: number): void {
    this.composer.render(dt);
  }

  /** Screen position (0..1) of a world point, for floating UI. */
  project(x: number, y: number, z: number): { x: number; y: number } {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return { x: (v.x + 1) / 2, y: (1 - v.y) / 2 };
  }
}
