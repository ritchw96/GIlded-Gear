import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { BloomEffect, EffectComposer, EffectPass, RenderPass, ToneMappingEffect, ToneMappingMode, VignetteEffect } from 'postprocessing';
import type { Item } from '../game/items';
import { buildItemModel, type ItemModel } from './models';

export type Hotspot = 'hallmark' | 'sigil' | 'item';

/** The close-up appraisal stage: one item, lit like a jeweller's bench, that the player turns over. */
export class Inspector {
  active = false;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 50);
  private readonly composer: EffectComposer;
  private readonly pivot = new THREE.Group();
  private readonly lights: { light: THREE.Light; base: number }[] = [];
  private readonly lampLight: THREE.PointLight;
  private readonly bokeh: THREE.Sprite[] = [];
  private model?: ItemModel;
  private yaw = 0.35;
  private pitch = 0.12;
  private targetYaw = 0.35;
  private targetPitch = 0.12;
  private dist = 7;
  private targetDist = 7;
  /** Shifts the model so a focused hotspot sits at the centre of the view (it turns about that point). */
  private offset = new THREE.Vector3();
  private targetOffset = new THREE.Vector3();
  private lamp = 0;
  private lampOn = false;
  private time = 0;
  private idle = 0;
  private w = 1280;
  private h = 720;

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    this.scene.background = new THREE.Color(0x0e080c);

    // Backdrop: deep velvet gradient with warm bokeh
    const bg = document.createElement('canvas');
    bg.width = bg.height = 256;
    const g = bg.getContext('2d')!;
    const grad = g.createRadialGradient(128, 110, 10, 128, 128, 180);
    grad.addColorStop(0, '#4a1c28');
    grad.addColorStop(0.55, '#24101a');
    grad.addColorStop(1, '#0c060a');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    const bgTex = new THREE.CanvasTexture(bg);
    bgTex.colorSpace = THREE.SRGBColorSpace;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(30, 18), new THREE.MeshBasicMaterial({ map: bgTex }));
    back.position.z = -8;
    this.scene.add(back);
    const dot = document.createElement('canvas');
    dot.width = dot.height = 64;
    const d = dot.getContext('2d')!;
    const dg = d.createRadialGradient(32, 32, 0, 32, 32, 32);
    dg.addColorStop(0, 'rgba(255,255,255,0.9)');
    dg.addColorStop(0.6, 'rgba(255,255,255,0.35)');
    dg.addColorStop(1, 'rgba(255,255,255,0)');
    d.fillStyle = dg;
    d.fillRect(0, 0, 64, 64);
    const dotTex = new THREE.CanvasTexture(dot);
    for (let i = 0; i < 16; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: dotTex, color: [0xffb060, 0xffd890, 0xff8a50, 0x90a0ff][i % 4], transparent: true, opacity: 0.18 + Math.random() * 0.2,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      s.position.set((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 9, -6 + Math.random() * 2);
      s.scale.setScalar(0.6 + Math.random() * 1.6);
      s.userData.phase = Math.random() * 10;
      this.scene.add(s);
      this.bokeh.push(s);
    }

    // Jeweller's bench lighting
    const key = new THREE.DirectionalLight(0xfff0d8, 2.4);
    key.position.set(-3, 4, 5);
    const rim = new THREE.DirectionalLight(0xff9a60, 2.2);
    rim.position.set(4, 2, -4);
    const fill = new THREE.HemisphereLight(0x8090c0, 0x3a2014, 0.6);
    for (const [light, base] of [[key, 2.4], [rim, 2.2], [fill, 0.6]] as const) {
      this.scene.add(light);
      this.lights.push({ light, base });
    }
    this.lampLight = new THREE.PointLight(0x9a70ff, 0, 10, 1.2);
    this.lampLight.position.set(1.5, 1.5, 3);
    this.scene.add(this.lampLight);
    this.scene.add(this.pivot);

    this.composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(new EffectPass(
      this.camera,
      new BloomEffect({ luminanceThreshold: 0.75, intensity: 1.2, mipmapBlur: true, radius: 0.65 }),
      new VignetteEffect({ darkness: 0.65, offset: 0.25 }),
      new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }),
    ));
  }

  setSize(w: number, h: number): void {
    this.w = w;
    this.h = h;
    this.composer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Keep the item clear of the ledger on the right.
    this.camera.setViewOffset(w, h, w * 0.16, 0, w, h);
    this.camera.updateProjectionMatrix();
  }

  open(item: Item): ItemModel {
    this.close();
    this.model = buildItemModel(item);
    this.pivot.add(this.model.group);
    this.yaw = this.targetYaw = 0.35;
    this.pitch = this.targetPitch = 0.12;
    this.dist = 11;
    this.targetDist = 7;
    this.offset.set(0, 0, 0);
    this.targetOffset.set(0, 0, 0);
    this.lampOn = false;
    this.lamp = 0;
    this.active = true;
    this.setSize(this.w, this.h);
    return this.model;
  }

  close(): void {
    if (this.model) {
      this.pivot.remove(this.model.group);
      this.model.group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.geometry.dispose();
        const mat = m.material as THREE.MeshStandardMaterial;
        mat.map?.dispose();
        mat.dispose();
      });
    }
    this.model = undefined;
    this.active = false;
  }

  rotate(dx: number, dy: number): void {
    this.targetYaw += dx;
    this.targetPitch = Math.max(-1.4, Math.min(1.4, this.targetPitch + dy));
    this.idle = 0;
  }

  /** Re-centres the item (after a focus). */
  recentre(): void {
    this.targetOffset.set(0, 0, 0);
  }

  zoom(delta: number): void {
    this.targetDist = Math.max(2.2, Math.min(10, this.targetDist * (1 + delta)));
    // Zooming back out returns to the whole piece.
    if (this.targetDist > 5.5) this.recentre();
    this.idle = 0;
  }

  /** Turns the item so a hotspot faces the camera and moves in close. */
  focus(spot: 'hallmark' | 'sigil'): void {
    const m = spot === 'hallmark' ? this.model?.hallmark : this.model?.sigil;
    if (!m) return;
    const n = new THREE.Vector3(0, 0, 1).applyQuaternion(m.getWorldQuaternion(new THREE.Quaternion()));
    // Undo the current pivot rotation to get the normal in model space, then aim it at the camera.
    n.applyQuaternion(this.pivot.quaternion.clone().invert());
    this.targetYaw = -Math.atan2(n.x, n.z);
    this.targetPitch = Math.max(-1.4, Math.min(1.4, Math.asin(Math.max(-1, Math.min(1, n.y)))));
    this.targetDist = 3.8;
    // The hotspot's position inside the model (its centre, for curved bands too).
    const box = new THREE.Box3().setFromObject(m);
    const c = box.getCenter(new THREE.Vector3());
    this.model!.group.worldToLocal(c);
    c.applyQuaternion(this.model!.group.quaternion);
    this.targetOffset.copy(c).multiplyScalar(-1);
    this.idle = 0;
  }

  setLamp(on: boolean): void {
    this.lampOn = on;
  }

  pick(clientX: number, clientY: number): Hotspot | null {
    if (!this.model) return null;
    const r = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const targets: THREE.Object3D[] = [];
    this.model.group.traverse((o) => {
      if (!(o as THREE.Mesh).isMesh) return;
      const mat = (o as THREE.Mesh).material as THREE.Material;
      // The sigil only exists while the aether lamp is on; transparent glass never blocks.
      if (o.userData.hotspot === 'sigil' && this.lamp < 0.5) return;
      if (mat.transparent && !o.userData.hotspot) return;
      targets.push(o);
    });
    const hit = ray.intersectObjects(targets, false)[0];
    if (!hit) return null;
    return (hit.object.userData.hotspot as Hotspot | undefined) ?? 'item';
  }

  render(dt: number): void {
    this.time += dt;
    this.idle += dt;
    const k = 1 - Math.pow(0.0015, dt);
    // Gentle sway when left alone
    const sway = this.idle > 2.5 ? Math.sin(this.time * 0.6) * 0.25 : 0;
    this.yaw += (this.targetYaw + sway - this.yaw) * k;
    this.pitch += (this.targetPitch - this.pitch) * k;
    this.dist += (this.targetDist - this.dist) * k;
    this.pivot.rotation.set(this.pitch, this.yaw, 0, 'XYZ');
    this.offset.lerp(this.targetOffset, k);
    if (this.model) this.model.group.position.copy(this.offset);
    this.pivot.position.y = Math.sin(this.time * 1.2) * 0.03;
    this.camera.position.set(0, 0.15, this.dist);
    this.camera.lookAt(0, 0, 0);

    this.lamp += ((this.lampOn ? 1 : 0) - this.lamp) * (1 - Math.pow(0.002, dt));
    for (const { light, base } of this.lights) light.intensity = base * (1 - 0.8 * this.lamp);
    this.lampLight.intensity = 6 * this.lamp;
    this.scene.environmentIntensity = 0.55 * (1 - 0.7 * this.lamp);
    if (this.model) {
      const sm = this.model.sigil.material as THREE.MeshBasicMaterial;
      sm.opacity = this.lamp * (0.75 + Math.sin(this.time * 4) * 0.25);
    }
    for (const b of this.bokeh) b.position.y += Math.sin(this.time * 0.3 + b.userData.phase) * dt * 0.05;
    this.composer.render(dt);
  }
}
