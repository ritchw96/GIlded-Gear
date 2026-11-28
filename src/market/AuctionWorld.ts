import * as THREE from 'three';
import {
  BloomEffect, EffectComposer, EffectPass, KernelSize, RenderPass, TiltShiftEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect,
} from 'postprocessing';
import type { Look } from '../game/customers';
import type { Item } from '../game/items';
import { Actor } from '../world/actor';
import { ICON, itemIcon } from '../world/sprites';
import { floorPlanks, lampTexture, pixelTexture, rug, velvet, wainscot, wallpaper, woodTop } from '../world/textures';

const BACK_Z = -2.6;
const PEDESTAL = new THREE.Vector3(1.3, 0, 0.2);
const PODIUM = new THREE.Vector3(2.9, 0, -0.4);
/** Bidder seats: two rows on the left, facing the stage. */
const SEATS = [[-1.0, 1.5], [-2.2, 1.5], [-3.4, 1.5], [-1.6, 0.3], [-2.8, 0.3], [-4.0, 0.3]].map(([x, z]) => new THREE.Vector3(x, 0, z));

/** Market Events: the auction hall of the Grand Aether Fair, an HD-2D diorama. */
export class AuctionWorld {
  active = false;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.1, 60);
  private readonly composer: EffectComposer;
  private actors: Actor[] = [];
  private auctioneer?: Actor;
  private lot?: THREE.Mesh;
  private spot!: THREE.SpotLight;
  private gavelT = 0;
  private time = 0;
  private readonly chandeliers: THREE.PointLight[] = [];

  constructor(renderer: THREE.WebGLRenderer) {
    this.scene.background = new THREE.Color(0x0c0810);
    this.scene.fog = new THREE.Fog(0x120a12, 12, 26);
    this.camera.position.set(-0.5, 3.3, 10.2);
    this.camera.lookAt(-0.5, 0.45, 0);
    this.composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(new EffectPass(
      this.camera,
      new BloomEffect({ luminanceThreshold: 0.7, intensity: 1.0, mipmapBlur: true, radius: 0.6 }),
      new TiltShiftEffect({ focusArea: 0.5, feather: 0.3, offset: -0.12, kernelSize: KernelSize.MEDIUM }),
      new VignetteEffect({ darkness: 0.6, offset: 0.28 }),
      new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }),
    ));
    this.build();
  }

  private mat(tex: THREE.Texture, extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, ...extra });
  }

  private build(): void {
    const s = this.scene;
    s.add(new THREE.HemisphereLight(0x8a90c8, 0x2a180e, 1.0));
    const key = new THREE.DirectionalLight(0xffc890, 0.9);
    key.position.set(-3, 7, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -8, right: 8, top: 6, bottom: -4, near: 1, far: 22 });
    key.shadow.bias = -0.001;
    s.add(key);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 9), this.mat(pixelTexture(floorPlanks(), 18, 9)));
    floor.rotation.x = -Math.PI / 2;
    floor.position.z = 1.5;
    floor.receiveShadow = true;
    s.add(floor);
    const carpet = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 3), this.mat(pixelTexture(rug())));
    carpet.rotation.x = -Math.PI / 2;
    carpet.position.set(-2.4, 0.006, 0.9);
    carpet.receiveShadow = true;
    s.add(carpet);

    const paper = new THREE.Mesh(new THREE.PlaneGeometry(18, 4), this.mat(pixelTexture(wallpaper(), 36, 5.3)));
    paper.position.set(0, 3.2, BACK_Z);
    paper.receiveShadow = true;
    s.add(paper);
    const wain = new THREE.Mesh(new THREE.PlaneGeometry(18, 1.2), this.mat(pixelTexture(wainscot(), 18, 1)));
    wain.position.set(0, 0.6, BACK_Z + 0.01);
    s.add(wain);

    // Stage: a raised platform with red velvet curtains behind
    const wood = this.mat(pixelTexture(woodTop(0x5a2412), 4, 2), { roughness: 0.6 });
    const stage = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.3, 3.2), wood);
    stage.position.set(2.2, 0.15, -0.6);
    stage.castShadow = stage.receiveShadow = true;
    s.add(stage);
    const curtainMat = this.mat(pixelTexture(velvet(), 3, 4), { side: THREE.DoubleSide, color: 0xd04050 });
    for (const [x, w] of [[0.5, 1.4], [3.9, 1.4]]) {
      const c = new THREE.Mesh(new THREE.PlaneGeometry(w, 4.2, 8, 1), curtainMat);
      const pos = c.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 9) * 0.08);
      c.geometry.computeVertexNormals();
      c.position.set(x, 2.1, BACK_Z + 0.2);
      c.castShadow = true;
      s.add(c);
    }
    const valance = new THREE.Mesh(new THREE.BoxGeometry(5, 0.6, 0.2), curtainMat);
    valance.position.set(2.2, 4.0, BACK_Z + 0.25);
    s.add(valance);
    const brass = new THREE.MeshStandardMaterial({ color: 0xd8a845, metalness: 0.8, roughness: 0.35 });
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 5.2, 8).rotateZ(Math.PI / 2), brass);
    rail.position.set(2.2, 4.32, BACK_Z + 0.3);
    s.add(rail);

    // Pedestal for the lot, and the auctioneer's podium
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.44, 1.0, 16), new THREE.MeshStandardMaterial({ color: 0x3a2a3a, roughness: 0.5 }));
    pedestal.position.set(PEDESTAL.x, 0.8, PEDESTAL.z);
    pedestal.castShadow = true;
    s.add(pedestal);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 16), brass);
    cap.position.set(PEDESTAL.x, 1.32, PEDESTAL.z);
    s.add(cap);
    const podium = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.8, 0.6), wood);
    podium.position.set(PODIUM.x, 0.7, PODIUM.z + 0.45);
    podium.castShadow = true;
    s.add(podium);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.06, 0.66), brass);
    trim.position.set(PODIUM.x, 1.12, PODIUM.z + 0.45);
    s.add(trim);

    this.spot = new THREE.SpotLight(0xffe2b0, 7, 8, 0.32, 0.5, 1.2);
    this.spot.position.set(PEDESTAL.x - 0.4, 5.5, PEDESTAL.z + 1.8);
    this.spot.target.position.set(PEDESTAL.x, 1.3, PEDESTAL.z);
    this.spot.castShadow = true;
    s.add(this.spot, this.spot.target);

    const stageLight = new THREE.PointLight(0xffb070, 3, 6, 1.5);
    stageLight.position.set(2.4, 2.6, 1.0);
    s.add(stageLight);

    // Chandeliers
    const lampTex = pixelTexture(lampTexture());
    for (const x of [-3.2, -0.6]) {
      const bulb = new THREE.Sprite(new THREE.SpriteMaterial({ map: lampTex, color: 0xffe0b0 }));
      bulb.position.set(x, 3.4, 0.6);
      bulb.scale.set(0.55, 0.7, 1);
      s.add(bulb);
      const l = new THREE.PointLight(0xffc488, 4, 7, 1.6);
      l.position.set(x, 3.1, 0.7);
      s.add(l);
      this.chandeliers.push(l);
    }
  }

  start(keeper: Look, bidders: Look[]): void {
    this.stop();
    this.active = true;
    bidders.slice(0, SEATS.length).forEach((look, i) => {
      const a = new Actor(this.scene, look, SEATS[i]);
      a.facing = 1;
      this.actors.push(a);
    });
    const me = new Actor(this.scene, keeper, new THREE.Vector3(0.1, 0, 1.7));
    me.facing = 1;
    this.actors.push(me);
    this.auctioneer = new Actor(this.scene, { ...keeper, species: 'human', outfit: 'frock', hat: 'top', coat: 0x2a2a34, trim: 0xc9a14a, monocle: true, mustache: true, beard: false, shifty: false, hair: 0x9a9a9a }, new THREE.Vector3(PODIUM.x - 0.8, 0.3, PODIUM.z + 0.3));
    this.auctioneer.facing = -1;
  }

  stop(): void {
    this.active = false;
    for (const a of this.actors) a.dispose(this.scene);
    this.actors = [];
    this.auctioneer?.dispose(this.scene);
    this.auctioneer = undefined;
    this.clearLot();
  }

  showLot(item: Item | null): void {
    this.clearLot();
    if (!item) return;
    const tex = pixelTexture(itemIcon(item));
    const size = 0.8;
    const geo = new THREE.PlaneGeometry(size, size);
    geo.translate(0, size / 2 - size / ICON, 0);
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      map: tex, alphaTest: 0.5, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: item.rarity >= 2 ? 0.45 : 0.25,
    }));
    m.castShadow = true;
    m.position.set(PEDESTAL.x, 1.36, PEDESTAL.z);
    this.scene.add(m);
    this.lot = m;
  }

  private clearLot(): void {
    if (!this.lot) return;
    this.scene.remove(this.lot);
    this.lot.geometry.dispose();
    const m = this.lot.material as THREE.MeshStandardMaterial;
    m.map?.dispose();
    m.dispose();
    this.lot = undefined;
  }

  /** A bidder raises their paddle. */
  bid(i: number): void {
    const a = this.actors[i];
    if (a) a.hop = 0.35;
  }

  gavel(): void {
    this.gavelT = 0.35;
    if (this.auctioneer) this.auctioneer.hop = 0.3;
  }

  setSize(w: number, h: number): void {
    this.composer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  update(dt: number): void {
    this.time += dt;
    for (const a of this.actors) a.update(dt, this.camera);
    this.auctioneer?.update(dt, this.camera);
    if (this.auctioneer) this.auctioneer.mesh.position.y += 0.3;
    if (this.lot) this.lot.position.y = 1.36 + Math.sin(this.time * 2) * 0.04;
    this.gavelT = Math.max(0, this.gavelT - dt);
    this.spot.intensity = 7 + (this.gavelT > 0 ? 14 : 0);
    this.chandeliers.forEach((l, i) => (l.intensity = 4 * (1 + Math.sin(this.time * 7 + i * 3) * 0.04)));
  }

  render(dt: number): void {
    this.composer.render(dt);
  }

  /** Screen position (0..1) above a bidder (index) or the lot ('lot') or the auctioneer ('podium'). */
  anchor(what: number | 'lot' | 'podium'): { x: number; y: number } {
    const v = what === 'lot' ? new THREE.Vector3(PEDESTAL.x, 2.4, PEDESTAL.z)
      : what === 'podium' ? new THREE.Vector3(PODIUM.x, 2.4, PODIUM.z)
        : (SEATS[what] ?? SEATS[0]).clone().add(new THREE.Vector3(0, 1.8, 0));
    const p = v.project(this.camera);
    return { x: (p.x + 1) / 2, y: (1 - p.y) / 2 };
  }
}
