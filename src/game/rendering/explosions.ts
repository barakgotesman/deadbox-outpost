import {
  CircleGeometry,
  Color,
  DynamicDrawUsage,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  RingGeometry,
  type Scene,
} from 'three';
import { EXPLOSION } from '../../../shared/config/render';
import type { Disposables } from './disposables';

const dummy = new Object3D();
const tmp = new Color();
const WHITE_HOT = new Color(0xfff2b0);
const ORANGE = new Color(0xff7a1a);
const EMBER = new Color(0x401800);

/** One pooled flash or shockwave. `age` < 0 means idle. */
interface Pooled {
  mesh: Mesh;
  material: MeshBasicMaterial;
  age: number;
  radius: number;
}

/**
 * Explosion visuals: a pooled fireball and ground shockwave per blast, plus scorch marks that stay
 * on the ground (a ring buffer, oldest recycled). No per-explosion light: the fireball is unlit and
 * additive, which keeps many blasts cheap.
 */
export class ExplosionFx {
  private readonly flashes: Pooled[] = [];
  private readonly rings: Pooled[] = [];
  private readonly scorch: InstancedMesh;
  private nextSlot = 0;
  private nextScorch = 0;
  private scorchCount = 0;

  /**
   * @param scene Scene to add the effects to.
   * @param d Disposal registry.
   */
  constructor(scene: Scene, d: Disposables) {
    const flashGeo = d.track(new IcosahedronGeometry(1, 1));
    const ringGeo = d.track(new RingGeometry(0.82, 1, 40).rotateX(-Math.PI / 2));
    for (let i = 0; i < EXPLOSION.pool; i++) {
      this.flashes.push(this.makePooled(scene, d, flashGeo, 0xfff2b0, 0.8));
      this.rings.push(this.makePooled(scene, d, ringGeo, 0xffcf70, 0.07));
    }

    const scorchGeo = d.track(new CircleGeometry(0.5, 16).rotateX(-Math.PI / 2));
    const scorchMat = d.track(
      new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: EXPLOSION.scorchOpacity, depthWrite: false }),
    );
    this.scorch = new InstancedMesh(scorchGeo, scorchMat, EXPLOSION.scorchCapacity);
    this.scorch.instanceMatrix.setUsage(DynamicDrawUsage);
    this.scorch.frustumCulled = false;
    this.scorch.count = 0;
    scene.add(this.scorch);
  }

  /**
   * Creates one hidden pooled mesh.
   * @param scene Scene to add it to.
   * @param d Disposal registry.
   * @param geo Shared geometry.
   * @param hex Starting colour.
   * @param y Height above the ground.
   */
  private makePooled(scene: Scene, d: Disposables, geo: IcosahedronGeometry | RingGeometry, hex: number, y: number): Pooled {
    const material = d.track(
      new MeshBasicMaterial({ color: hex, transparent: true, depthWrite: false }),
    );
    const mesh = new Mesh(geo, material);
    mesh.position.y = y;
    mesh.visible = false;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { mesh, material, age: -1, radius: 1 };
  }

  /**
   * Starts a blast: fireball, shockwave and a permanent scorch mark.
   * @param x World x.
   * @param z World z.
   * @param radius Blast radius in meters (sets the size of everything).
   */
  spawn(x: number, z: number, radius: number): void {
    const slot = this.nextSlot;
    this.nextSlot = (this.nextSlot + 1) % EXPLOSION.pool;
    for (const p of [this.flashes[slot], this.rings[slot]]) {
      p.age = 0;
      p.radius = radius;
      p.mesh.position.x = x;
      p.mesh.position.z = z;
      p.mesh.visible = true;
    }

    // A slightly squashed, randomly turned disc so repeated scorches do not look stamped.
    const i = this.nextScorch;
    this.nextScorch = (this.nextScorch + 1) % EXPLOSION.scorchCapacity;
    this.scorchCount = Math.min(EXPLOSION.scorchCapacity, this.scorchCount + 1);
    const size = radius * (1.1 + Math.random() * 0.3);
    dummy.position.set(x, 0.025, z);
    dummy.rotation.set(0, Math.random() * 6.28, 0);
    dummy.scale.set(size, 1, size * (0.8 + Math.random() * 0.25));
    dummy.updateMatrix();
    this.scorch.setMatrixAt(i, dummy.matrix);
    this.scorch.count = this.scorchCount;
    this.scorch.instanceMatrix.needsUpdate = true;
  }

  /**
   * Advances every active flash and shockwave.
   * @param dt Frame delta seconds.
   */
  update(dt: number): void {
    for (const f of this.flashes) {
      if (f.age < 0) continue;
      f.age += dt;
      const u = f.age / EXPLOSION.flashSeconds;
      if (u >= 1) {
        f.age = -1;
        f.mesh.visible = false;
        continue;
      }
      // Fast ease-out growth, white-hot to orange to dying ember while fading.
      const grow = 1 - (1 - u) ** 3;
      f.mesh.scale.setScalar(0.15 + f.radius * 0.5 * grow);
      if (u < 0.4) tmp.lerpColors(WHITE_HOT, ORANGE, u / 0.4);
      else tmp.lerpColors(ORANGE, EMBER, (u - 0.4) / 0.6);
      f.material.color.copy(tmp);
      f.material.opacity = 1 - u * u;
    }
    for (const r of this.rings) {
      if (r.age < 0) continue;
      r.age += dt;
      const u = r.age / EXPLOSION.ringSeconds;
      if (u >= 1) {
        r.age = -1;
        r.mesh.visible = false;
        continue;
      }
      r.mesh.scale.setScalar(0.3 + r.radius * (1 - (1 - u) ** 2));
      r.material.opacity = 0.8 * (1 - u);
    }
  }

  /** Removes every effect and scorch mark (new run). */
  clear(): void {
    for (const p of [...this.flashes, ...this.rings]) {
      p.age = -1;
      p.mesh.visible = false;
    }
    this.nextScorch = 0;
    this.scorchCount = 0;
    this.scorch.count = 0;
  }
}
