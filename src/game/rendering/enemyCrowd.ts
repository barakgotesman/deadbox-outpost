import {
  BoxGeometry,
  DynamicDrawUsage,
  Euler,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
  type Scene,
} from 'three';
import { ENEMY_STRIKE, CROWD_CAPACITY } from '../../../shared/config/render';
import { ENEMIES, type EnemyKind } from '../../../shared/config/game';
import type { Zombie } from '../../../shared/state/types';
import type { Disposables } from './disposables';
import type { BlobShadows } from './effects';
import { ENEMY_RIGS, type Pose, type RigSpec } from './enemyRigs';
import { applyStrike } from './enemyStrike';

// Scratch objects shared by every crowd so the per-enemy hot path allocates nothing.
const pos = new Vector3();
const quat = new Quaternion();
const euler = new Euler();
const one = new Vector3(1, 1, 1);
const bodyM = new Matrix4();
const hipsM = new Matrix4();
const localM = new Matrix4();
const outM = new Matrix4();
const pose: Pose = { lean: 0, roll: 0, bob: 0, wobble: 0, headPitch: 0, headRoll: 0, armL: 0, armR: 0, legL: 0, legR: 0 };

/** All enemies of one kind, drawn with one InstancedMesh per rig part. */
class KindCrowd {
  private readonly meshes: InstancedMesh[] = [];
  private n = 0;

  /**
   * @param scene Scene to add meshes to.
   * @param d Disposal registry.
   * @param rig Rig (parts, pose animation, colours) of this kind.
   */
  constructor(
    scene: Scene,
    d: Disposables,
    private readonly rig: RigSpec,
  ) {
    for (const part of rig.parts) {
      const geo = new BoxGeometry(part.size[0], part.size[1], part.size[2]);
      // Bake the box offset into the geometry so the instance transform rotates about the joint.
      geo.translate(part.offset[0], part.offset[1], part.offset[2]);
      // Tinted parts start white and take their colour per instance.
      const mat = new MeshLambertMaterial({ color: part.tint ? 0xffffff : part.color });
      const mesh = new InstancedMesh(d.track(geo), d.track(mat), rig.capacity);
      mesh.count = 0;
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      // Instance bounds are computed once at the origin; culling would drop the whole crowd.
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      scene.add(mesh);
      this.meshes.push(mesh);
    }
  }

  /** Number of enemies of this kind drawn this frame. */
  get count(): number {
    return this.n;
  }

  /** Starts a frame: forgets last frame's instances. */
  begin(): void {
    this.n = 0;
  }

  /**
   * Poses one enemy and writes its instance transforms. Enemies past the capacity are not drawn.
   * @param z Enemy.
   * @param x Interpolated world x.
   * @param zz Interpolated world z.
   * @param yaw Facing angle.
   * @param time Render time in seconds.
   * @param shadows Shared blob shadows.
   * @param near True when the watched player is close enough for a wind-up to show.
   */
  add(z: Zombie, x: number, zz: number, yaw: number, time: number, shadows: BlobShadows, near: boolean): void {
    const { rig } = this;
    if (this.n >= rig.capacity) return;
    rig.animate(pose, time, z.id, z.telegraph);
    // Melee strike: wind-up, then the impact the instant the simulation lands a hit. The lunge shifts the body along its facing.
    const lunge = applyStrike(pose, ENEMIES[z.kind].attackCooldown, z.attackCooldown, near);
    if (lunge !== 0) {
      x += Math.sin(yaw) * lunge;
      zz += Math.cos(yaw) * lunge;
    }
    const hip = rig.hipY;

    // The upper body leans, sways and bobs about the hips; the legs only turn with the facing.
    euler.set(pose.lean, yaw + pose.wobble, pose.roll, 'YXZ');
    quat.setFromEuler(euler);
    pos.set(x, hip + pose.bob, zz);
    bodyM.compose(pos, quat, one);
    euler.set(0, yaw, 0, 'YXZ');
    quat.setFromEuler(euler);
    pos.set(x, hip, zz);
    hipsM.compose(pos, quat, one);

    for (let p = 0; p < rig.parts.length; p++) {
      const part = rig.parts[p];
      let pitch = 0;
      let roll = 0;
      switch (part.role) {
        case 'head':
          pitch = pose.headPitch;
          roll = pose.headRoll;
          break;
        case 'armL':
          pitch = pose.armL;
          break;
        case 'armR':
          pitch = pose.armR;
          break;
        case 'legL':
          pitch = pose.legL;
          break;
        case 'legR':
          pitch = pose.legR;
          break;
        default:
          break;
      }
      // Pivots are in rig space; the parent matrices sit at the hips, so express them relative to it.
      pos.set(part.pivot[0], part.pivot[1] - hip, part.pivot[2]);
      euler.set(pitch, 0, roll, 'XYZ');
      quat.setFromEuler(euler);
      localM.compose(pos, quat, one);
      outM.multiplyMatrices(part.attach === 'body' ? bodyM : hipsM, localM);
      this.meshes[p].setMatrixAt(this.n, outM);
      if (part.tint && rig.torsoTints) this.meshes[p].setColorAt(this.n, rig.torsoTints[z.id % rig.torsoTints.length]);
    }
    shadows.add(x, zz, rig.shadow);
    this.n++;
  }

  /** Ends a frame: publishes the instance counts and uploads the buffers. */
  end(): void {
    for (const m of this.meshes) {
      m.count = this.n;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
}

/**
 * Renders the whole horde: one crowd per enemy kind, each with its own rig, gait and colours.
 * Draw calls scale with the number of rig parts, not with the number of enemies.
 */
export class ZombieCrowd {
  private readonly crowds: Record<EnemyKind, KindCrowd>;
  /** Same crowds as a list, built once so `update` allocates nothing. */
  private readonly all: readonly KindCrowd[];

  /**
   * @param scene Scene to add meshes to.
   * @param d Disposal registry.
   * @param shadows Shared blob shadows.
   */
  constructor(
    scene: Scene,
    d: Disposables,
    private readonly shadows: BlobShadows,
  ) {
    this.crowds = {
      walker: new KindCrowd(scene, d, ENEMY_RIGS.walker),
      runner: new KindCrowd(scene, d, ENEMY_RIGS.runner),
      heavy: new KindCrowd(scene, d, ENEMY_RIGS.heavy),
      flicker: new KindCrowd(scene, d, ENEMY_RIGS.flicker),
      lobber: new KindCrowd(scene, d, ENEMY_RIGS.lobber),
    };
    this.all = [this.crowds.walker, this.crowds.runner, this.crowds.heavy, this.crowds.flicker, this.crowds.lobber];
  }

  /** Number of enemies drawn last frame. */
  get count(): number {
    return this.all.reduce((sum, c) => sum + c.count, 0);
  }

  /**
   * Writes instance transforms for every enemy, interpolated between ticks.
   * @param zombies Simulation enemies.
   * @param alpha Interpolation factor 0..1 between previous and current tick.
   * @param time Elapsed render time in seconds (drives animation phase).
   * @param targetX Player x (enemies face the player).
   * @param targetZ Player z.
   */
  update(zombies: readonly Zombie[], alpha: number, time: number, targetX: number, targetZ: number): void {
    for (const c of this.all) c.begin();
    const n = Math.min(zombies.length, CROWD_CAPACITY);
    for (let i = 0; i < n; i++) {
      const z = zombies[i];
      // A charging teleporter strobes: it is drawn on alternate ~40 ms slices, a clear warning.
      if (z.kind === 'flicker' && z.telegraph > 0 && Math.floor(time * 24) % 2 === 0) continue;
      const x = z.prevX + (z.x - z.prevX) * alpha;
      const zz = z.prevZ + (z.z - z.prevZ) * alpha;
      const yaw = Math.atan2(targetX - x, targetZ - zz);
      const near = Math.hypot(targetX - x, targetZ - zz) < ENEMY_STRIKE.windupRange;
      this.crowds[z.kind].add(z, x, zz, yaw, time, this.shadows, near);
    }
    for (const c of this.all) c.end();
  }
}
