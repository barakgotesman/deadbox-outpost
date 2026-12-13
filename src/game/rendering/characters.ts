import {
  BoxGeometry,
  Color,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Mesh,
  MeshLambertMaterial,
  Object3D,
  RingGeometry,
  MeshBasicMaterial,
  type Scene,
} from 'three';
import { WEAPONS, type WeaponId } from '../../../shared/config/game';
import { CROWD_CAPACITY } from '../../../shared/config/render';
import type { Zombie } from '../../../shared/state/types';
import type { Disposables } from './disposables';
import type { BlobShadows } from './effects';
import { createWeaponModels, type WeaponModel } from './weaponModels';

const dummy = new Object3D();

/** Description of one box part of a blocky character rig. */
interface PartSpec {
  /** Box size (w, h, d). */
  size: readonly [number, number, number];
  /** Pivot position in character-local space (x, y, z). */
  pivot: readonly [number, number, number];
  /** If true the box hangs below its pivot (limbs); otherwise it is centred on it. */
  hang: boolean;
  color: number;
  /** Which animation drives this part. */
  role: 'static' | 'armL' | 'armR' | 'legL' | 'legR';
}

/** Zombie rig: dark box head, pale limbs, tinted torso. Original look: pale + dark heads per art direction. */
const ZOMBIE_PARTS: readonly PartSpec[] = [
  { size: [0.52, 0.62, 0.3], pivot: [0, 0.9, 0], hang: false, color: 0xffffff, role: 'static' },
  { size: [0.42, 0.42, 0.42], pivot: [0, 1.42, 0], hang: false, color: 0xffffff, role: 'static' },
  { size: [0.16, 0.56, 0.16], pivot: [-0.34, 1.16, 0], hang: true, color: 0xcfd8cf, role: 'armL' },
  { size: [0.16, 0.56, 0.16], pivot: [0.34, 1.16, 0], hang: true, color: 0xcfd8cf, role: 'armR' },
  { size: [0.2, 0.6, 0.22], pivot: [-0.14, 0.6, 0], hang: true, color: 0x59606b, role: 'legL' },
  { size: [0.2, 0.6, 0.22], pivot: [0.14, 0.6, 0], hang: true, color: 0x59606b, role: 'legR' },
];

/** Head tints: walkers have dark heads, sprinters blood-red ones so the two read apart instantly. */
const HEAD_WALKER = new Color(0x2a2a33);
const HEAD_RUNNER = new Color(0x8a1414);
/** Sprinter torso tint: saturated red-orange against the pale walkers. */
const TORSO_RUNNER = new Color(0xd9482b);
/** Crateback: near-black head over a crate-brown torso; big and dark so it reads as the tank. */
const HEAD_HEAVY = new Color(0x1c1410);
const TORSO_HEAVY = new Color(0x8a5a2b);

/** Torso tints; chosen per zombie id so a crowd is not one flat colour. */
const TORSO_TINTS = [0xdfe6df, 0xc9d6cc, 0xe8e2d2, 0xbfcfd6, 0xd6dccb, 0xe2d6d6].map((c) => new Color(c));

/**
 * Renders the whole horde with one InstancedMesh per body part (6 draw calls for any crowd size).
 * Procedural walk cycle: arms raised and swaying, legs swinging.
 */
export class ZombieCrowd {
  private readonly meshes: InstancedMesh[] = [];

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
    for (const part of ZOMBIE_PARTS) {
      const geo = new BoxGeometry(part.size[0], part.size[1], part.size[2]);
      // Hanging limbs rotate about their top, so move the geometry origin there.
      if (part.hang) geo.translate(0, -part.size[1] / 2, 0);
      const mesh = new InstancedMesh(
        d.track(geo),
        d.track(new MeshLambertMaterial({ color: part.color })),
        CROWD_CAPACITY,
      );
      mesh.count = 0;
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      // Instance bounds are computed once at the origin; culling would drop the whole crowd.
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      scene.add(mesh);
      this.meshes.push(mesh);
    }
  }

  /** Number of zombies drawn last frame. */
  get count(): number {
    return this.meshes[0].count;
  }

  /**
   * Writes instance transforms for every zombie, interpolated between ticks.
   * @param zombies Simulation zombies.
   * @param alpha Interpolation factor 0..1 between previous and current tick.
   * @param time Elapsed render time in seconds (drives animation phase).
   * @param targetX Player x (zombies face the player).
   * @param targetZ Player z.
   */
  update(zombies: readonly Zombie[], alpha: number, time: number, targetX: number, targetZ: number): void {
    const n = Math.min(zombies.length, CROWD_CAPACITY);
    for (let i = 0; i < n; i++) {
      const z = zombies[i];
      const x = z.prevX + (z.x - z.prevX) * alpha;
      const zz = z.prevZ + (z.z - z.prevZ) * alpha;
      const yaw = Math.atan2(targetX - x, targetZ - zz);
      // Phase offset by id so the horde does not step in unison.
      const runner = z.kind === 'runner';
      const heavy = z.kind === 'heavy';
      // Sprinters cycle their gait almost twice as fast; Cratebacks lumber with a slow, short stride.
      const phase = time * (runner ? 10 : heavy ? 3 : 5) + z.id * 1.7;
      const limb = runner ? 1.0 : heavy ? 0.35 : 0.6;
      const armSway = runner ? 0.55 : heavy ? 0.06 : 0.12;
      const size = runner ? 0.92 : heavy ? 1.7 : 1;
      // Cratebacks are also wider than they are tall, for a hulking silhouette.
      const wide = heavy ? 1.3 : 1;
      const swing = Math.sin(phase);
      const bob = Math.abs(swing) * 0.06;
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);

      for (let p = 0; p < ZOMBIE_PARTS.length; p++) {
        const part = ZOMBIE_PARTS[p];
        let pitch = 0;
        switch (part.role) {
          // Arms stretched forward (-90deg about X) with a small sway.
          case 'armL':
            pitch = -Math.PI / 2 + swing * armSway;
            break;
          case 'armR':
            pitch = -Math.PI / 2 - swing * armSway;
            break;
          case 'legL':
            pitch = swing * limb;
            break;
          case 'legR':
            pitch = -swing * limb;
            break;
          default:
            break;
        }
        // Rotate the local pivot offset about Y by yaw to get its world position.
        const lx = part.pivot[0] * size * wide;
        const lz = part.pivot[2] * size * wide;
        dummy.position.set(x + lx * cos + lz * sin, part.pivot[1] * size + (part.role === 'static' ? bob : 0), zz - lx * sin + lz * cos);
        dummy.rotation.set(pitch, yaw, 0, 'YXZ');
        dummy.scale.set(size * wide, size, size * wide);
        dummy.updateMatrix();
        this.meshes[p].setMatrixAt(i, dummy.matrix);
      }
      this.meshes[0].setColorAt(i, runner ? TORSO_RUNNER : heavy ? TORSO_HEAVY : TORSO_TINTS[z.id % TORSO_TINTS.length]);
      this.meshes[1].setColorAt(i, runner ? HEAD_RUNNER : heavy ? HEAD_HEAVY : HEAD_WALKER);
      this.shadows.add(x, zz, 0.95 * size * wide);
    }
    for (const m of this.meshes) {
      m.count = n;
      m.instanceMatrix.needsUpdate = true;
    }
    if (this.meshes[0].instanceColor) this.meshes[0].instanceColor.needsUpdate = true;
    if (this.meshes[1].instanceColor) this.meshes[1].instanceColor.needsUpdate = true;
  }
}

/** The player's blocky rig: warm orange torso, skin-tone head with a dark cap, and the held gun (one model per weapon). */
export class PlayerRig {
  readonly group = new Group();
  private readonly legL: Mesh;
  private readonly legR: Mesh;
  private readonly models: Record<WeaponId, WeaponModel>;
  private weapon: WeaponId = 'pistol';
  private spin = 0;
  private recoil = 0;
  private readonly flash: Mesh;
  private flashTime = 0;

  /**
   * @param scene Scene to add the rig to.
   * @param d Disposal registry.
   */
  constructor(scene: Scene, d: Disposables) {
    /**
     * Creates a coloured box mesh.
     * @param w Width.
     * @param h Height.
     * @param hh Depth.
     * @param color Hex colour.
     * @param hang If true the box hangs below its origin (limb pivot at the top).
     */
    const box = (w: number, h: number, hh: number, color: number, hang = false): Mesh => {
      const geo = new BoxGeometry(w, h, hh);
      if (hang) geo.translate(0, -h / 2, 0);
      return new Mesh(d.track(geo), d.track(new MeshLambertMaterial({ color })));
    };
    const torso = box(0.56, 0.64, 0.32, 0xf08a24);
    torso.position.y = 0.92;
    const head = box(0.44, 0.44, 0.44, 0xf2c48d);
    head.position.y = 1.46;
    const cap = box(0.48, 0.16, 0.48, 0x7a1f1f);
    cap.position.y = 1.72;
    this.legL = box(0.2, 0.6, 0.22, 0x23324a, true);
    this.legL.position.set(-0.14, 0.6, 0);
    this.legR = box(0.2, 0.6, 0.22, 0x23324a, true);
    this.legR.position.set(0.14, 0.6, 0);
    const armL = box(0.16, 0.5, 0.16, 0xf2c48d, true);
    armL.position.set(-0.34, 1.16, 0);
    armL.rotation.x = -Math.PI / 2.2;
    const armR = box(0.16, 0.5, 0.16, 0xf2c48d, true);
    armR.position.set(0.34, 1.16, 0);
    armR.rotation.x = -Math.PI / 2.2;
    this.models = createWeaponModels(d);
    this.models.pistol.root.visible = true;

    // Muzzle flash: a bright box at the gun tip, shown for a few frames after each shot.
    this.flash = new Mesh(
      d.track(new BoxGeometry(0.3, 0.3, 0.3)),
      d.track(new MeshBasicMaterial({ color: 0xffe9a0 })),
    );
    this.flash.position.set(0.3, 1.12, 0.7);
    this.flash.visible = false;
    this.group.add(this.flash);

    // A bright ring under the player keeps them findable in a dense crowd.
    const ring = new Mesh(
      d.track(new RingGeometry(0.55, 0.7, 24).rotateX(-Math.PI / 2)),
      d.track(new MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: 0.85, depthWrite: false })),
    );
    ring.position.y = 0.06;

    this.group.add(torso, head, cap, this.legL, this.legR, armL, armR);
    for (const m of Object.values(this.models)) this.group.add(m.root);
    this.group.traverse((o) => {
      o.castShadow = true;
    });
    scene.add(this.group, ring);
    this.ring = ring;
  }

  private readonly ring: Mesh;

  /**
   * Shows the model of the equipped weapon and hides the others.
   * @param id Weapon to hold.
   */
  setWeapon(id: WeaponId): void {
    if (id === this.weapon) return;
    this.models[this.weapon].root.visible = false;
    this.models[id].root.visible = true;
    this.weapon = id;
  }

  /**
   * Kicks the gun backward and shows the muzzle flash at the barrel tip; both decay in `update`.
   * @param id Weapon that fired (sets flash position and size).
   */
  kick(id: WeaponId): void {
    const m = WEAPONS[id].muzzle;
    this.recoil = 1;
    this.flashTime = 0.05;
    this.spin = 1;
    // The flash sits just past the barrel tip, the same point the bullets spawn from.
    this.flash.position.set(m.side, m.height, m.forward + 0.08 * m.flash);
    this.flash.scale.setScalar(m.flash);
  }

  /**
   * Poses the rig.
   * @param x World x.
   * @param z World z.
   * @param dirX Aim direction x.
   * @param dirZ Aim direction z.
   * @param speed Current movement speed (drives the walk cycle).
   * @param time Render time seconds.
   * @param dt Real frame delta seconds.
   */
  update(x: number, z: number, dirX: number, dirZ: number, speed: number, time: number, dt: number): void {
    this.group.position.set(x, 0, z);
    this.group.rotation.y = Math.atan2(dirX, dirZ);
    const moving = speed > 0.3;
    const swing = moving ? Math.sin(time * 11) * 0.7 : 0;
    this.legL.rotation.x = swing;
    this.legR.rotation.x = -swing;
    this.recoil = Math.max(0, this.recoil - dt * 9);
    this.models[this.weapon].root.position.z = -this.recoil * 0.1;
    // Minigun barrels spin up on firing and wind down afterwards.
    this.spin = Math.max(0, this.spin - dt * 2.5);
    const spinner = this.models[this.weapon].spinner;
    if (spinner) spinner.rotation.z += this.spin * 40 * dt;
    this.flashTime = Math.max(0, this.flashTime - dt);
    this.flash.visible = this.flashTime > 0;
    this.ring.position.x = x;
    this.ring.position.z = z;
  }
}
