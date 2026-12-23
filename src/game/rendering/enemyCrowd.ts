import {
  BoxGeometry,
  Color,
  DynamicDrawUsage,
  Euler,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
  type Scene,
} from 'three';
import { CORPSES, ENEMY_HIT_FX } from '../../../shared/config/combatFx';
import { CROWD_CAPACITY, ENEMY_STRIKE } from '../../../shared/config/render';
import { ENEMIES, type EnemyKind } from '../../../shared/config/game';
import type { Zombie } from '../../../shared/state/types';
import type { Disposables } from './disposables';
import type { BlobShadows } from './effects';
import { corpsePose, type CorpsePose } from './enemyDeath';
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
const tint = new Color();
const pose: Pose = { lean: 0, roll: 0, bob: 0, wobble: 0, headPitch: 0, headRoll: 0, armL: 0, armR: 0, legL: 0, legR: 0 };
const fallen: CorpsePose = { tilt: 0, drop: 0, slide: 0 };

/** How one enemy is placed this frame (everything except its animated pose, which is in `pose`). */
interface Placement {
  /** Enemy id (varies the torso tint). */
  id: number;
  x: number;
  z: number;
  yaw: number;
  /** Extra body tilt (a falling corpse), about the hips. */
  tilt: number;
  /** Metres the hips are lowered. */
  drop: number;
  /** Hit flash strength 0..1. */
  flash: number;
}
const place: Placement = { id: 0, x: 0, z: 0, yaw: 0, tilt: 0, drop: 0, flash: 0 };

/** All enemies of one kind, drawn with one InstancedMesh per rig part. */
class KindCrowd {
  private readonly meshes: InstancedMesh[] = [];
  private n = 0;
  /** Set once an enemy has flashed: from then on every instance writes its colour, so none keeps a stale flash. */
  private colorsOn = false;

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

  /** Standing height of this rig's hip pivot (m). */
  get hipY(): number {
    return this.rig.hipY;
  }

  /** Runs this kind's walk animation into the shared pose. */
  animate(time: number, id: number, charge: number): void {
    this.rig.animate(pose, time, id, charge);
  }

  /** Starts a frame: forgets last frame's instances. */
  begin(): void {
    this.n = 0;
  }

  /**
   * Writes one enemy's instance transforms from the shared `pose` and `place`. Enemies past the capacity are not drawn.
   * @param shadows Shared blob shadows, or null for a body that casts none (a corpse).
   */
  draw(shadows: BlobShadows | null): void {
    const { rig } = this;
    if (this.n >= rig.capacity) return;
    const { x, z: zz, yaw, tilt, drop } = place;
    const hip = rig.hipY;
    if (place.flash > 0) this.colorsOn = true;

    // The upper body leans, sways and bobs about the hips; the legs only turn with the facing. A falling corpse
    // tips both about the hips, so the whole body lies down together.
    euler.set(pose.lean + tilt, yaw + pose.wobble, pose.roll, 'YXZ');
    quat.setFromEuler(euler);
    pos.set(x, hip + pose.bob - drop, zz);
    bodyM.compose(pos, quat, one);
    euler.set(tilt, yaw, 0, 'YXZ');
    quat.setFromEuler(euler);
    pos.set(x, hip - drop, zz);
    hipsM.compose(pos, quat, one);

    const brightness = 1 + (ENEMY_HIT_FX.flashBrightness - 1) * place.flash;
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
      if (part.tint && rig.torsoTints) {
        tint.copy(rig.torsoTints[place.id % rig.torsoTints.length]);
        this.meshes[p].setColorAt(this.n, brightness === 1 ? tint : tint.multiplyScalar(brightness));
      } else if (this.colorsOn) {
        // Untinted parts keep their material colour; the instance colour only brightens it for a flash.
        tint.setScalar(brightness);
        this.meshes[p].setColorAt(this.n, tint);
      }
    }
    if (shadows) shadows.add(x, zz, rig.shadow);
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

/** A dead enemy lying on the ground for a moment. */
interface Corpse {
  id: number;
  kind: EnemyKind;
  x: number;
  z: number;
  /** Direction of the killing shot (unit); the body is thrown along it. */
  dirX: number;
  dirZ: number;
  /** Render time of death; NaN until the next frame sets it, -Infinity once expired. */
  born: number;
}

/** Seconds between sweeps of the hit and attack records of enemies that are gone. */
const PRUNE_EVERY = 3;
/** Records older than this many seconds are dropped by a sweep. */
const RECORD_LIFE = 4;

/**
 * Renders the whole horde: one crowd per enemy kind, each with its own rig, gait and colours. It also shows what
 * the gameplay events say happened to individual enemies: a flash and flinch when shot, a swing when they hit, and
 * a falling corpse when they die. Draw calls scale with the number of rig parts, not with the number of enemies.
 */
export class ZombieCrowd {
  private readonly crowds: Record<EnemyKind, KindCrowd>;
  /** Same crowds as a list, built once so `update` allocates nothing. */
  private readonly all: readonly KindCrowd[];
  /** Render time of each enemy's latest hit by a bullet, by enemy id. */
  private readonly hitAt = new Map<number, number>();
  /** Render time of each enemy's latest melee hit, by enemy id. */
  private readonly attackAt = new Map<number, number>();
  /** Corpses in a ring: once full, the oldest is replaced. */
  private readonly corpses: Corpse[] = [];
  private nextCorpse = 0;
  /** Render time of the latest `update`, used to stamp events that arrive between frames. */
  private time = 0;
  private lastPrune = 0;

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
   * Notes that a bullet hit an enemy: it flashes and flinches for a moment.
   * @param id Enemy id.
   */
  noteHit(id: number): void {
    this.hitAt.set(id, this.time);
  }

  /**
   * Notes that an enemy's melee hit just landed: it swings.
   * @param id Enemy id.
   */
  noteAttack(id: number): void {
    this.attackAt.set(id, this.time);
  }

  /**
   * Lays down a corpse where an enemy died. The oldest corpse is replaced once the pool is full.
   * @param id Enemy id (varies its tint).
   * @param kind Enemy kind.
   * @param x World x.
   * @param z World z.
   * @param dirX Unit x of the killing shot.
   * @param dirZ Unit z of the killing shot.
   */
  addCorpse(id: number, kind: EnemyKind, x: number, z: number, dirX: number, dirZ: number): void {
    const c: Corpse = { id, kind, x, z, dirX, dirZ, born: Number.NaN };
    if (this.corpses.length < CORPSES.max) this.corpses.push(c);
    else this.corpses[this.nextCorpse] = c;
    this.nextCorpse = (this.nextCorpse + 1) % CORPSES.max;
    // The dead enemy's other records are no longer needed.
    this.hitAt.delete(id);
    this.attackAt.delete(id);
  }

  /** Forgets every record and corpse (a new run starts). */
  clear(): void {
    this.hitAt.clear();
    this.attackAt.clear();
    this.corpses.length = 0;
    this.nextCorpse = 0;
  }

  /**
   * Writes instance transforms for every enemy and corpse, interpolated between ticks.
   * @param zombies Simulation enemies.
   * @param alpha Interpolation factor 0..1 between previous and current tick.
   * @param time Elapsed render time in seconds (drives animation phase).
   * @param targetX Player x (enemies face the player).
   * @param targetZ Player z.
   */
  update(zombies: readonly Zombie[], alpha: number, time: number, targetX: number, targetZ: number): void {
    this.time = time;
    for (const c of this.all) c.begin();
    const n = Math.min(zombies.length, CROWD_CAPACITY);
    for (let i = 0; i < n; i++) {
      const z = zombies[i];
      // A charging teleporter strobes: it is drawn on alternate ~40 ms slices, a clear warning.
      if (z.kind === 'flicker' && z.telegraph > 0 && Math.floor(time * 24) % 2 === 0) continue;
      const x = z.prevX + (z.x - z.prevX) * alpha;
      const zz = z.prevZ + (z.z - z.prevZ) * alpha;
      const crowd = this.crowds[z.kind];
      crowd.animate(time, z.id, z.telegraph);

      // Melee strike: wind-up before the next hit (only with a player close), impact when the hit lands.
      const near = Math.hypot(targetX - x, targetZ - zz) < ENEMY_STRIKE.windupRange;
      const attacked = this.attackAt.get(z.id);
      const cooldown = ENEMIES[z.kind].attackCooldown;
      const lunge = applyStrike(pose, cooldown, attacked === undefined ? 0 : cooldown - (time - attacked), near);

      // Shot: a short flash and a rock backward.
      const shot = this.hitAt.get(z.id);
      let flash = 0;
      if (shot !== undefined && time - shot < ENEMY_HIT_FX.seconds) {
        flash = 1 - (time - shot) / ENEMY_HIT_FX.seconds;
        pose.lean += ENEMY_HIT_FX.flinchLean * flash;
      }

      const yaw = Math.atan2(targetX - x, targetZ - zz);
      place.id = z.id;
      place.x = x + Math.sin(yaw) * lunge;
      place.z = zz + Math.cos(yaw) * lunge;
      place.yaw = yaw;
      place.tilt = 0;
      place.drop = 0;
      place.flash = flash;
      crowd.draw(this.shadows);
    }
    this.drawCorpses(time);
    if (time - this.lastPrune > PRUNE_EVERY) this.prune(time);
    for (const c of this.all) c.end();
  }

  /**
   * Draws every corpse and recycles the ones that have finished sinking. Drawn after the living so a full
   * crowd never loses a live enemy to a body.
   * @param time Render time in seconds.
   */
  private drawCorpses(time: number): void {
    for (const c of this.corpses) {
      if (Number.isNaN(c.born)) c.born = time;
      const crowd = this.crowds[c.kind];
      if (!corpsePose(time - c.born, crowd.hipY, fallen)) {
        c.born = -Infinity;
        continue;
      }
      // Limbs flung out, no walking: the walk animation only supplies the rig's resting numbers.
      crowd.animate(0, c.id, 0);
      pose.lean = 0;
      pose.roll = 0;
      pose.bob = 0;
      pose.wobble = 0;
      pose.armL = -2.3;
      pose.armR = -1.7;
      pose.legL = 0.25;
      pose.legR = -0.2;
      // Face the shooter and fall onto the back, away from them.
      place.id = c.id;
      place.x = c.x + c.dirX * CORPSES.slide * fallen.slide;
      place.z = c.z + c.dirZ * CORPSES.slide * fallen.slide;
      place.yaw = Math.atan2(-c.dirX, -c.dirZ);
      place.tilt = fallen.tilt;
      place.drop = fallen.drop;
      place.flash = 0;
      crowd.draw(null);
    }
  }

  /**
   * Drops hit and attack records of enemies that are long gone (their ids never come back).
   * @param time Render time in seconds.
   */
  private prune(time: number): void {
    this.lastPrune = time;
    for (const map of [this.hitAt, this.attackAt]) {
      for (const [id, at] of map) if (time - at > RECORD_LIFE) map.delete(id);
    }
  }
}
