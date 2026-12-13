import {
  BoxGeometry,
  CircleGeometry,
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  type Scene,
} from 'three';
import { DECALS, PARTICLES, TRACER_LIFE, TRACER_POOL } from '../../../shared/config/render';
import type { Disposables } from './disposables';
import { createSplatTexture } from './textures';

/** Scratch transform helper shared by instanced effects (no per-frame allocation). */
const dummy = new Object3D();

/** Ring-buffer of persistent blood decals drawn as one instanced mesh; oldest are recycled at the cap. */
export class BloodDecals {
  private readonly mesh: InstancedMesh;
  private readonly color = new Color();
  private next = 0;
  private filled = 0;

  /**
   * @param scene Scene to add the mesh to.
   * @param d Disposal registry.
   */
  constructor(scene: Scene, d: Disposables) {
    const geo = d.track(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
    const mat = d.track(
      new MeshBasicMaterial({
        map: d.track(createSplatTexture()),
        transparent: true,
        // No depth write: overlapping translucent decals must not z-fight each other.
        depthWrite: false,
      }),
    );
    this.mesh = new InstancedMesh(geo, mat, DECALS.capacity);
    this.mesh.count = 0;
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    // Bounds are computed once at identity, so culling would hide decals; they are cheap enough to always draw.
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.setColorAt(0, this.color.set(0x8a0f0f));
    scene.add(this.mesh);
  }

  /** Removes every decal (new run). */
  clear(): void {
    this.next = 0;
    this.filled = 0;
    this.mesh.count = 0;
  }

  /** Number of decals currently on the ground. */
  get count(): number {
    return this.filled;
  }

  /**
   * Stamps a splat.
   * @param x World x.
   * @param z World z.
   * @param size Splat diameter in meters.
   * @param rotation Spin about the vertical axis.
   * @param shade 0..1: darker (0) to brighter red (1).
   */
  add(x: number, z: number, size: number, rotation: number, shade: number): void {
    const i = this.next;
    this.next = (this.next + 1) % DECALS.capacity;
    this.filled = Math.min(DECALS.capacity, this.filled + 1);
    dummy.position.set(x, 0.03, z);
    dummy.rotation.set(0, rotation, 0);
    dummy.scale.set(size, 1, size);
    dummy.updateMatrix();
    this.mesh.setMatrixAt(i, dummy.matrix);
    this.mesh.setColorAt(i, this.color.setRGB(0.45 + shade * 0.4, 0.02 + shade * 0.04, 0.03));
    this.mesh.count = this.filled;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

/** Instanced dark discs under characters: cheap fake shadows. */
export class BlobShadows {
  private readonly mesh: InstancedMesh;
  private n = 0;

  /**
   * @param scene Scene to add the mesh to.
   * @param d Disposal registry.
   * @param capacity Max simultaneous shadows.
   */
  constructor(scene: Scene, d: Disposables, capacity: number) {
    const geo = d.track(new CircleGeometry(0.5, 16).rotateX(-Math.PI / 2));
    const mat = d.track(new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }));
    this.mesh = new InstancedMesh(geo, mat, capacity);
    this.mesh.count = 0;
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    scene.add(this.mesh);
  }

  /** Starts a frame; call `add` for each shadow, then `end`. */
  begin(): void {
    this.n = 0;
  }

  /**
   * Adds one shadow.
   * @param x World x.
   * @param z World z.
   * @param diameter Shadow diameter in meters.
   */
  add(x: number, z: number, diameter: number): void {
    if (this.n >= this.mesh.instanceMatrix.count) return;
    dummy.position.set(x, 0.05, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(diameter, 1, diameter);
    dummy.updateMatrix();
    this.mesh.setMatrixAt(this.n++, dummy.matrix);
  }

  /** Finishes the frame and uploads matrices. */
  end(): void {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Pool of short-lived bullet tracer boxes. */
export class Tracers {
  private readonly meshes: Mesh[] = [];
  private readonly life: number[] = [];
  private next = 0;

  /**
   * @param scene Scene to add meshes to.
   * @param d Disposal registry.
   */
  constructor(scene: Scene, d: Disposables) {
    const geo = d.track(new BoxGeometry(0.06, 0.06, 1));
    const mat = d.track(new MeshBasicMaterial({ color: 0xfff1a8 }));
    for (let i = 0; i < TRACER_POOL; i++) {
      const m = new Mesh(geo, mat);
      m.visible = false;
      m.frustumCulled = false;
      scene.add(m);
      this.meshes.push(m);
      this.life.push(0);
    }
  }

  /**
   * Fires a tracer, recycling the oldest when the pool is exhausted.
   * @param fromX Start x.
   * @param fromZ Start z.
   * @param toX End x.
   * @param toZ End z.
   * @param height Height of the shot above the ground (the barrel).
   */
  spawn(fromX: number, fromZ: number, toX: number, toZ: number, height: number): void {
    const i = this.next;
    this.next = (this.next + 1) % this.meshes.length;
    const m = this.meshes[i];
    const dx = toX - fromX;
    const dz = toZ - fromZ;
    const len = Math.hypot(dx, dz);
    m.position.set(fromX + dx / 2, height, fromZ + dz / 2);
    m.rotation.set(0, Math.atan2(dx, dz), 0);
    m.scale.set(1, 1, Math.max(0.01, len));
    m.visible = true;
    this.life[i] = TRACER_LIFE;
  }

  /**
   * Ages tracers and hides expired ones.
   * @param dt Real frame delta seconds.
   */
  update(dt: number): void {
    for (let i = 0; i < this.meshes.length; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) this.meshes[i].visible = false;
    }
  }
}

/** Pooled flying bits (blood droplets) drawn as one instanced mesh; recycles the oldest when full. */
export class Particles {
  private readonly mesh: InstancedMesh;
  private readonly pos = new Float32Array(PARTICLES.capacity * 3);
  private readonly vel = new Float32Array(PARTICLES.capacity * 3);
  private readonly life = new Float32Array(PARTICLES.capacity);
  private readonly color = new Color();
  private next = 0;

  /**
   * @param scene Scene to add the mesh to.
   * @param d Disposal registry.
   */
  constructor(scene: Scene, d: Disposables) {
    const geo = d.track(new BoxGeometry(0.13, 0.13, 0.13));
    const mat = d.track(new MeshBasicMaterial({ color: 0xffffff }));
    this.mesh = new InstancedMesh(geo, mat, PARTICLES.capacity);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = PARTICLES.capacity;
    for (let i = 0; i < PARTICLES.capacity; i++) {
      this.mesh.setColorAt(i, this.color.setRGB(0.7, 0.05, 0.05));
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
    dummy.updateMatrix();
    this.mesh.setMatrixAt(i, dummy.matrix);
  }

  /** Removes every live particle (new run). */
  clear(): void {
    for (let i = 0; i < PARTICLES.capacity; i++) {
      this.life[i] = 0;
      this.hide(i);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /**
   * Emits a burst of droplets moving mostly along a direction.
   * @param x Origin x.
   * @param z Origin z.
   * @param dirX Burst direction x.
   * @param dirZ Burst direction z.
   * @param count Number of droplets.
   * @param speed Base speed (m/s).
   * @param warm Orange/yellow embers instead of red droplets.
   */
  burst(x: number, z: number, dirX: number, dirZ: number, count: number, speed: number, warm = false): void {
    for (let n = 0; n < count; n++) {
      const i = this.next;
      this.next = (this.next + 1) % PARTICLES.capacity;
      const spread = 0.5 + Math.random() * 0.9;
      this.pos[i * 3] = x;
      this.pos[i * 3 + 1] = 0.9 + Math.random() * 0.4;
      this.pos[i * 3 + 2] = z;
      this.vel[i * 3] = dirX * speed * spread + (Math.random() - 0.5) * speed * 0.7;
      this.vel[i * 3 + 1] = 2 + Math.random() * 4;
      this.vel[i * 3 + 2] = dirZ * speed * spread + (Math.random() - 0.5) * speed * 0.7;
      this.life[i] = PARTICLES.life * (0.6 + Math.random() * 0.6);
      if (warm) this.color.setRGB(1, 0.45 + Math.random() * 0.45, 0.08);
      else this.color.setRGB(0.55 + Math.random() * 0.4, 0.02, 0.03);
      this.mesh.setColorAt(i, this.color);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  /**
   * Integrates live particles under gravity; they vanish when they hit the ground or expire.
   * @param dt Real frame delta seconds.
   */
  update(dt: number): void {
    for (let i = 0; i < PARTICLES.capacity; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      this.vel[i * 3 + 1] -= PARTICLES.gravity * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      if (this.life[i] <= 0 || this.pos[i * 3 + 1] < 0.05) {
        this.life[i] = 0;
        this.hide(i);
        continue;
      }
      dummy.position.set(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]);
      dummy.rotation.set(0, 0, 0);
      const s = Math.min(1, this.life[i] * 4);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
