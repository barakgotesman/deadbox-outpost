import {
  BoxGeometry,
  Group,
  Mesh,
  MeshLambertMaterial,
  RingGeometry,
  CircleGeometry,
  MeshBasicMaterial,
  type Scene,
} from 'three';
import { REVIVE, WEAPONS, type WeaponId } from '../../../shared/config/game';
import { reviveLook } from './reviveRing';

/** Height (m) of the revive zone above the ground: clear of the terrain and the blood decals so nothing flickers through it. */
const ZONE_LIFT = 0.1;
import type { PlayerColors } from '../../../shared/config/render';
import type { Disposables } from './disposables';
import { createWeaponModels, type WeaponModel } from './weaponModels';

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
  /** Ground marker of the revive zone: outline, progress fill and rising "+" motes (shown only while downed). */
  private readonly zonePad: Mesh;
  private readonly zoneOutline: Mesh;
  private readonly zoneRing: Mesh;
  private readonly zoneFill: Mesh;
  private readonly motes: Mesh[] = [];
  private downed = false;
  private reviveProgress = 0;
  /** Share of the bleed-out time still left, 0..1 (drives the ring colour). */
  private bleedFraction = 1;

  /**
   * @param scene Scene to add the rig to.
   * @param d Disposal registry.
   * @param colors Body and cap colours of this player's slot.
   * @param withRing True for the local player: a bright ring under them keeps them findable in a crowd.
   */
  constructor(
    scene: Scene,
    d: Disposables,
    colors: PlayerColors,
    private readonly withRing: boolean,
  ) {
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
    const torso = box(0.56, 0.64, 0.32, colors.torso);
    torso.position.y = 0.92;
    const head = box(0.44, 0.44, 0.44, 0xf2c48d);
    head.position.y = 1.46;
    const cap = box(0.48, 0.16, 0.48, colors.cap);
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
    ring.visible = withRing;

    this.group.add(torso, head, cap, this.legL, this.legR, armL, armR);
    for (const m of Object.values(this.models)) this.group.add(m.root);
    this.group.traverse((o) => {
      o.castShadow = true;
    });
    scene.add(this.group, ring);
    this.ring = ring;

    // Revive zone, the size of the real one. It has to read on bright grass, so it is a dark pad (the area), a thick
    // bright ring (amber, red when time is short, green while reviving), a black outline for contrast, and a bright
    // disc that fills as the revive progresses. Lifted clear of the ground and the blood decals.
    this.zonePad = new Mesh(
      d.track(new CircleGeometry(REVIVE.radius, 48).rotateX(-Math.PI / 2)),
      d.track(new MeshBasicMaterial({ color: 0x0b0f0a, transparent: true, opacity: 0.38, depthWrite: false })),
    );
    this.zoneOutline = new Mesh(
      d.track(new RingGeometry(REVIVE.radius + 0.02, REVIVE.radius + 0.16, 48).rotateX(-Math.PI / 2)),
      d.track(new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.6, depthWrite: false })),
    );
    this.zoneRing = new Mesh(
      d.track(new RingGeometry(REVIVE.radius - 0.24, REVIVE.radius, 48).rotateX(-Math.PI / 2)),
      d.track(new MeshBasicMaterial({ color: 0xffb02e, transparent: true, opacity: 0.9, depthWrite: false })),
    );
    this.zoneFill = new Mesh(
      d.track(new CircleGeometry(REVIVE.radius - 0.24, 48).rotateX(-Math.PI / 2)),
      d.track(new MeshBasicMaterial({ color: 0xc8ffd2, transparent: true, opacity: 0.5, depthWrite: false })),
    );
    this.zonePad.position.y = ZONE_LIFT;
    this.zoneFill.position.y = ZONE_LIFT + 0.005;
    this.zoneOutline.position.y = ZONE_LIFT + 0.01;
    this.zoneRing.position.y = ZONE_LIFT + 0.015;
    for (const m of [this.zonePad, this.zoneOutline, this.zoneRing, this.zoneFill]) {
      m.visible = false;
      m.renderOrder = 2;
    }
    scene.add(this.zonePad, this.zoneOutline, this.zoneRing, this.zoneFill);
    const moteGeo = d.track(new BoxGeometry(0.14, 0.14, 0.14));
    const moteMat = d.track(new MeshBasicMaterial({ color: 0xb6ffc8 }));
    for (let i = 0; i < 4; i++) {
      const mote = new Mesh(moteGeo, moteMat);
      mote.visible = false;
      this.motes.push(mote);
      scene.add(mote);
    }
    // Yaw first, then tip forward: lets a downed player curl over without the pitch following the aim.
    this.group.rotation.order = 'YXZ';
  }

  private readonly ring: Mesh;

  /**
   * Shows or hides the whole character (a downed player disappears from the field).
   * @param visible True to show.
   */
  setVisible(visible: boolean): void {
    this.group.visible = visible;
    this.ring.visible = visible && this.withRing;
    if (!visible) this.setDowned(false, 0);
  }

  /**
   * Switches between standing and the curled-up "downed" pose, and drives the revive-zone marker.
   * @param downed True while the player is down and waiting for a revive.
   * @param progress Revive progress 0..1 (fills the zone and starts the healing motes when above 0).
   * @param bleedFraction Share of the bleed-out time still left, 0..1 (the ring turns red when it runs low).
   */
  setDowned(downed: boolean, progress: number, bleedFraction = 1): void {
    this.downed = downed;
    this.reviveProgress = progress;
    this.bleedFraction = bleedFraction;
    this.zonePad.visible = downed;
    this.zoneOutline.visible = downed;
    this.zoneRing.visible = downed;
    this.zoneFill.visible = downed && progress > 0;
    if (!downed || progress <= 0) for (const m of this.motes) m.visible = false;
  }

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
    // Downed: curled forward and squashed low to the ground, no walking or gun recoil.
    const curl = this.downed;
    this.group.rotation.x = curl ? 1.25 : 0;
    this.group.scale.y = curl ? 0.7 : 1;
    this.group.position.y = curl ? 0.15 : 0;
    this.updateRevivePose(x, z, time);
    const moving = !curl && speed > 0.3;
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

  /**
   * Animates the revive-zone marker: the outline pulses, the fill grows with progress and the motes rise.
   * @param x Player world x.
   * @param z Player world z.
   * @param time Render time seconds.
   */
  private updateRevivePose(x: number, z: number, time: number): void {
    if (!this.downed) return;
    this.zonePad.position.set(x, ZONE_LIFT, z);
    this.zoneFill.position.set(x, ZONE_LIFT + 0.005, z);
    this.zoneOutline.position.set(x, ZONE_LIFT + 0.01, z);
    this.zoneRing.position.set(x, ZONE_LIFT + 0.015, z);
    const look = reviveLook(this.reviveProgress, this.bleedFraction, time);
    const mat = this.zoneRing.material as MeshBasicMaterial;
    mat.color.setHex(look.color);
    mat.opacity = look.opacity;
    this.zoneFill.scale.setScalar(Math.max(0.001, this.reviveProgress));
    if (this.reviveProgress <= 0) return;
    // Each mote rises from the player's body, offset in phase so there is always one in the air.
    this.motes.forEach((m, i) => {
      const t = (time * 0.9 + i / this.motes.length) % 1;
      const a = i * 1.7 + time;
      m.visible = true;
      m.position.set(x + Math.cos(a) * 0.4, 0.3 + t * 1.6, z + Math.sin(a) * 0.4);
      m.scale.setScalar(1 - t * 0.6);
    });
  }
}
