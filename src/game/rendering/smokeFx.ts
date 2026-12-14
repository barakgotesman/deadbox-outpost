import { Color, DynamicDrawUsage, InstancedMesh, MeshBasicMaterial, Object3D, PlaneGeometry, type Quaternion, type Scene } from 'three';
import { STRUCTURE_VIEW } from '../../../shared/config/render';
import type { Disposables } from './disposables';
import { createSmokeTexture } from './textures';

/** What a puff is: light smoke, thick dark smoke, flame, a dust cloud, or white steam. */
export type PuffKind = 'smoke' | 'dark' | 'fire' | 'dust' | 'steam';

/** Per-kind look and motion. `grow` is the size multiplier reached at the end of its life. */
interface PuffStyle {
  color: Color;
  size: number;
  grow: number;
  life: number;
  rise: number;
}

const STYLES: Readonly<Record<PuffKind, PuffStyle>> = {
  smoke: { color: new Color(0x9a9a9a), size: 0.55, grow: 2.4, life: 1.9, rise: 1.1 },
  dark: { color: new Color(0x2a2826), size: 0.75, grow: 2.8, life: 2.4, rise: 1.4 },
  fire: { color: new Color(0xff7a1a), size: 0.5, grow: 0.5, life: 0.55, rise: 2.2 },
  dust: { color: new Color(0xcdbd9c), size: 0.8, grow: 2.2, life: 0.8, rise: 0.6 },
  steam: { color: new Color(0xeaf3f7), size: 0.35, grow: 2.6, life: 0.9, rise: 1.9 },
};

const dummy = new Object3D();
const tint = new Color();

/**
 * Pooled soft puffs that rise and fade: smoke from damaged buildings, flames on the house, dust when
 * something is built or destroyed. One InstancedMesh of camera-facing quads, so it costs one draw call.
 * Puffs shrink out at the end of their life instead of fading, because instances share one opacity.
 */
export class SmokeFx {
  private readonly mesh: InstancedMesh;
  private readonly cap = STRUCTURE_VIEW.smokeCapacity;
  private readonly pos = new Float32Array(this.cap * 3);
  private readonly vel = new Float32Array(this.cap * 3);
  private readonly age = new Float32Array(this.cap);
  private readonly life = new Float32Array(this.cap);
  private readonly kind: PuffKind[] = [];
  private next = 0;

  /**
   * @param scene Scene to add the mesh to.
   * @param d Disposal registry.
   */
  constructor(scene: Scene, d: Disposables) {
    const tex = d.track(createSmokeTexture());
    const mat = d.track(new MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.8, depthWrite: false }));
    this.mesh = new InstancedMesh(d.track(new PlaneGeometry(1, 1)), mat, this.cap);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    for (let i = 0; i < this.cap; i++) {
      this.kind.push('smoke');
      this.life[i] = 0;
      this.mesh.setColorAt(i, tint.set(0xffffff));
      this.hide(i);
    }
    scene.add(this.mesh);
  }

  /**
   * Collapses an instance to nothing.
   * @param i Instance index.
   */
  private hide(i: number): void {
    dummy.position.set(0, -10, 0);
    dummy.scale.set(0, 0, 0);
    dummy.quaternion.identity();
    dummy.updateMatrix();
    this.mesh.setMatrixAt(i, dummy.matrix);
  }

  /** Removes every puff (new run). */
  clear(): void {
    for (let i = 0; i < this.cap; i++) {
      this.life[i] = 0;
      this.hide(i);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /**
   * Emits one puff, recycling the oldest when the pool is full.
   * @param x World x.
   * @param y World height.
   * @param z World z.
   * @param kind What kind of puff.
   */
  emit(x: number, y: number, z: number, kind: PuffKind): void {
    const i = this.next;
    this.next = (this.next + 1) % this.cap;
    const st = STYLES[kind];
    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = y;
    this.pos[i * 3 + 2] = z;
    // Drift sideways a little so a column of smoke is not a perfectly straight line.
    this.vel[i * 3] = (Math.random() - 0.5) * 0.6;
    this.vel[i * 3 + 1] = st.rise * (0.8 + Math.random() * 0.4);
    this.vel[i * 3 + 2] = (Math.random() - 0.5) * 0.6;
    this.age[i] = 0;
    this.life[i] = st.life * (0.8 + Math.random() * 0.4);
    this.kind[i] = kind;
    this.mesh.setColorAt(i, tint.copy(st.color).multiplyScalar(0.85 + Math.random() * 0.3));
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  /**
   * Moves and sizes every live puff, turning each quad to face the camera.
   * @param dt Frame delta (s).
   * @param facing The camera's orientation, so the flat quads always face it.
   */
  update(dt: number, facing: Quaternion): void {
    for (let i = 0; i < this.cap; i++) {
      if (this.life[i] <= 0) continue;
      this.age[i] += dt;
      if (this.age[i] >= this.life[i]) {
        this.life[i] = 0;
        this.hide(i);
        continue;
      }
      const u = this.age[i] / this.life[i];
      const st = STYLES[this.kind[i]];
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      // Grow while young, then shrink away over the last third of life.
      const grow = 1 + (st.grow - 1) * u;
      const fade = u < 0.66 ? 1 : 1 - (u - 0.66) / 0.34;
      dummy.position.set(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]);
      dummy.quaternion.copy(facing);
      dummy.scale.setScalar(st.size * grow * Math.max(0, fade));
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
