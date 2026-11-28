import * as THREE from 'three';
import type { Look } from '../game/customers';
import { ANIMS, CHAR_PX, FH, FRAME_COUNT, FW, characterSheet } from './characters';
import { pixelTexture } from './textures';

/** A pixel-art character standing in the 3D world, always turned toward the camera. */
export class Actor {
  readonly mesh: THREE.Mesh;
  private readonly tex: THREE.CanvasTexture;
  private readonly blob: THREE.Mesh;
  facing: 1 | -1 = 1;
  private walking = false;
  private t = Math.random() * 3;
  private target?: THREE.Vector3;
  private onArrive?: () => void;
  hop = 0;

  constructor(scene: THREE.Scene, look: Look, pos: THREE.Vector3, readonly speed = 1.7) {
    this.tex = pixelTexture(characterSheet(look));
    this.tex.repeat.set(1 / FRAME_COUNT, 1);
    const mat = new THREE.MeshStandardMaterial({
      map: this.tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1, metalness: 0,
      emissive: 0xffffff, emissiveMap: this.tex, emissiveIntensity: 0.2,
    });
    const geo = new THREE.PlaneGeometry(FW * CHAR_PX, FH * CHAR_PX);
    geo.translate(0, (FH * CHAR_PX) / 2 - 2 * CHAR_PX, 0);
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.castShadow = true;
    this.mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: this.tex, alphaTest: 0.5 });
    this.mesh.position.copy(pos);
    this.blob = new THREE.Mesh(
      new THREE.CircleGeometry(0.3, 16).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }),
    );
    this.blob.scale.set(1, 1, 0.55);
    scene.add(this.mesh, this.blob);
  }

  walkTo(target: THREE.Vector3, onArrive?: () => void): void {
    this.target = target.clone();
    this.onArrive = onArrive;
  }

  update(dt: number, cam: THREE.Camera): void {
    const p = this.mesh.position;
    if (this.target) {
      const dx = this.target.x - p.x, dz = this.target.z - p.z;
      const dist = Math.hypot(dx, dz);
      if (Math.abs(dx) > 0.01) this.facing = dx > 0 ? 1 : -1;
      if (dist <= this.speed * dt) {
        p.x = this.target.x;
        p.z = this.target.z;
        this.target = undefined;
        this.walking = false;
        const cb = this.onArrive;
        this.onArrive = undefined;
        cb?.();
      } else {
        p.x += (dx / dist) * this.speed * dt;
        p.z += (dz / dist) * this.speed * dt;
        this.walking = true;
      }
    }
    this.t += dt;
    const frames = this.walking ? ANIMS.walk : ANIMS.idle;
    const fps = this.walking ? 9 : 1.4;
    this.tex.offset.x = frames[Math.floor(this.t * fps) % frames.length] / FRAME_COUNT;
    this.hop = Math.max(0, this.hop - dt);
    p.y = this.hop > 0 ? Math.abs(Math.sin(this.hop * 24)) * 0.08 : 0;
    this.mesh.rotation.y = Math.atan2(cam.position.x - p.x, cam.position.z - p.z);
    this.mesh.scale.x = this.facing;
    this.blob.position.set(p.x, 0.01, p.z);
  }

  dispose(scene: THREE.Scene): void {
    scene.remove(this.mesh, this.blob);
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.blob.geometry.dispose();
    (this.blob.material as THREE.Material).dispose();
    this.tex.dispose();
  }
}
