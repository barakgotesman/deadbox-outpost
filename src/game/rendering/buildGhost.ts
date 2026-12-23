import { BoxGeometry, Color, Group, Mesh, MeshBasicMaterial, RingGeometry, type Scene } from 'three';
import { STRUCTURES, type BuildKind, type StructureKind } from '../../../shared/config/defence';
import type { BuildTool, GhostInfo } from '../session/types';
import type { Disposables } from './disposables';
import type { GhostFocus } from './ghostTypes';
import type { SmokeFx } from './smokeFx';
import { STRUCTURE_VIEW } from '../../../shared/config/render';
import { BARREL_PARTS, STRUCTURE_PARTS, type StructPart } from './structureParts';

const VALID = new Color(0x5dff7a);
const INVALID = new Color(0xff4a3a);
const REPAIR = new Color(0xa3e635);
const SELL = new Color(0xff7a1a);

/**
 * The build preview on the ground: the real model of the chosen building as a translucent ghost (green where it
 * can go, red where it cannot) and the turret's firing range. For the repair and sell tools it just rings the
 * structure under the pointer. Models are built once from the same part tables as the real buildings and are only
 * moved while playing, so it allocates nothing per frame.
 */
export class BuildGhost {
  private readonly models = new Map<BuildKind, Group>();
  private readonly blockMat: MeshBasicMaterial;
  private readonly rangeRing: Mesh;
  private readonly focusRing: Mesh;
  private readonly focusMat: MeshBasicMaterial;
  private shown: Group | null = null;

  /**
   * @param scene Scene to add the preview to.
   * @param d Disposal registry.
   */
  constructor(scene: Scene, d: Disposables) {
    const box = d.track(new BoxGeometry(1, 1, 1));
    const ring = d.track(new RingGeometry(0.975, 1, 64).rotateX(-Math.PI / 2));
    /**
     * Tracked translucent material for the placement ghost.
     * @param color Hex colour.
     * @param opacity Material opacity.
     */
    const mat = (color: number, opacity: number): MeshBasicMaterial =>
      d.track(new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    this.blockMat = mat(0x5dff7a, 0.5);
    /**
     * Builds a ghost model out of translucent boxes that all share the valid/invalid tint.
     * @param parts The model's box table.
     * @returns A hidden group added to the scene.
     */
    const model = (parts: readonly StructPart[]): Group => {
      const g = new Group();
      for (const p of parts) {
        const m = new Mesh(box, this.blockMat);
        m.scale.set(p.size[0], p.size[1], p.size[2]);
        m.position.set(p.pos[0], p.pos[1], p.pos[2]);
        g.add(m);
      }
      g.visible = false;
      scene.add(g);
      return g;
    };
    for (const kind of Object.keys(STRUCTURE_PARTS) as StructureKind[]) this.models.set(kind, model(STRUCTURE_PARTS[kind]));
    this.models.set('barrel', model(BARREL_PARTS));
    this.rangeRing = new Mesh(ring, mat(0xffffff, 0.45));
    this.focusMat = mat(0xa3e635, 0.9);
    this.focusRing = new Mesh(ring, this.focusMat);
    for (const m of [this.rangeRing, this.focusRing]) {
      m.frustumCulled = false;
      m.renderOrder = 5;
      m.visible = false;
      scene.add(m);
    }
  }

  /** Hides the whole preview. */
  hide(): void {
    if (this.shown) this.shown.visible = false;
    this.shown = null;
    this.rangeRing.visible = false;
    this.focusRing.visible = false;
  }

  /**
   * Updates the preview for this frame.
   * @param tool The active build tool, or null (nothing shown).
   * @param ghost Where the building would go and whether that is allowed (placing tools only).
   * @param focus The structure under the pointer (repair and sell tools only).
   * @param aimYaw Yaw the ghost turret faces (toward the pointer side of the player), 0 = +Z.
   */
  update(tool: BuildTool, ghost: GhostInfo | null, focus: GhostFocus | null, aimYaw: number): void {
    if (!tool) {
      this.hide();
      return;
    }
    if (tool === 'repair' || tool === 'sell') {
      if (this.shown) this.shown.visible = false;
      this.shown = null;
      this.rangeRing.visible = false;
      this.focusRing.visible = focus !== null;
      if (focus) {
        this.focusMat.color.copy(tool === 'repair' ? REPAIR : SELL);
        this.focusRing.position.set(focus.x, 0.12, focus.z);
        this.focusRing.scale.set(focus.radius + 0.35, 1, focus.radius + 0.35);
      }
      return;
    }
    this.focusRing.visible = false;
    const model = this.models.get(tool) ?? null;
    if (this.shown && this.shown !== model) this.shown.visible = false;
    this.shown = model;
    if (!ghost || !model) {
      if (model) model.visible = false;
      this.rangeRing.visible = false;
      return;
    }
    model.visible = true;
    model.position.set(ghost.x, 0, ghost.z);
    // Flat traps, barrels and barricades do not turn with the player; only turrets face where you aim.
    model.rotation.y = tool === 'barrel' || tool === 'barricade' || tool === 'spikes' || tool === 'mine' ? 0 : aimYaw;
    this.blockMat.color.copy(ghost.valid ? VALID : INVALID);
    const range = tool === 'barrel' ? 0 : STRUCTURES[tool].range;
    this.rangeRing.visible = range > 0;
    if (range > 0) {
      this.rangeRing.position.set(ghost.x, 0.11, ghost.z);
      this.rangeRing.scale.set(range, 1, range);
    }
  }
}

/** Height (m) a rocket leaves the turret's launcher pod, and the height it lands at. */
const ROCKET_START_Y = 2.3;
const ROCKET_END_Y = 0.6;
/** Peak of the arc above the straight line between launch and impact (m per 10 m travelled, capped). */
const ROCKET_ARC = 0.18;

/**
 * Rockets in flight: a small missile (red nose, grey body, fins) that rises in an arc from the turret to its target,
 * trailing smoke and fire puffs. The blast itself is already resolved by the simulation, so this is purely visual and
 * lasts `STRUCTURE_VIEW.rocketSeconds`. Meshes are pooled and reused.
 */
export class RocketTrails {
  private readonly rockets: Group[] = [];
  private readonly age: number[] = [];
  private readonly path: { fx: number; fz: number; tx: number; tz: number; arc: number }[] = [];
  private smoke: SmokeFx | null = null;
  private next = 0;

  /**
   * @param scene Scene to add the meshes to.
   * @param d Disposal registry.
   */
  constructor(scene: Scene, d: Disposables) {
    const box = d.track(new BoxGeometry(1, 1, 1));
    const body = d.track(new MeshBasicMaterial({ color: 0xb8bcc0 }));
    const nose = d.track(new MeshBasicMaterial({ color: 0xd23a2a }));
    const flame = d.track(new MeshBasicMaterial({ color: 0xffa040 }));
    /**
     * Adds one box to a rocket group.
     * @param g Rocket group.
     * @param mat Material.
     * @param size Box size.
     * @param pos Box centre.
     */
    const part = (g: Group, mat: MeshBasicMaterial, size: readonly [number, number, number], pos: readonly [number, number, number]): void => {
      const m = new Mesh(box, mat);
      m.scale.set(size[0], size[1], size[2]);
      m.position.set(pos[0], pos[1], pos[2]);
      g.add(m);
    };
    for (let i = 0; i < STRUCTURE_VIEW.rocketPool; i++) {
      const g = new Group();
      part(g, body, [0.2, 0.2, 0.7], [0, 0, 0]);
      part(g, nose, [0.14, 0.14, 0.22], [0, 0, 0.44]);
      part(g, body, [0.5, 0.05, 0.2], [0, 0, -0.25]);
      part(g, body, [0.05, 0.5, 0.2], [0, 0, -0.25]);
      part(g, flame, [0.14, 0.14, 0.3], [0, 0, -0.5]);
      g.rotation.order = 'YXZ';
      g.visible = false;
      g.frustumCulled = false;
      scene.add(g);
      this.rockets.push(g);
      this.age.push(-1);
      this.path.push({ fx: 0, fz: 0, tx: 0, tz: 0, arc: 0 });
    }
  }

  /**
   * Launches a rocket from the turret to its target.
   * @param fromX Launch x.
   * @param fromZ Launch z.
   * @param toX Impact x.
   * @param toZ Impact z.
   * @param smoke Shared smoke effect for the trail.
   */
  spawn(fromX: number, fromZ: number, toX: number, toZ: number, smoke: SmokeFx): void {
    this.smoke = smoke;
    const i = this.next;
    this.next = (this.next + 1) % this.rockets.length;
    const len = Math.hypot(toX - fromX, toZ - fromZ);
    const p = this.path[i];
    p.fx = fromX;
    p.fz = fromZ;
    p.tx = toX;
    p.tz = toZ;
    p.arc = Math.min(4, len * ROCKET_ARC);
    this.age[i] = 0;
    this.rockets[i].visible = true;
    this.place(i, 0);
  }

  /**
   * Puts rocket `i` at flight fraction `t` (0 = launch, 1 = impact), pointing along its path.
   * @param i Pool index.
   * @param t Flight fraction.
   */
  private place(i: number, t: number): void {
    const p = this.path[i];
    /**
     * Height of the rocket along its arc.
     * @param u Progress along the flight, 0..1.
     */
    const height = (u: number): number => ROCKET_START_Y + (ROCKET_END_Y - ROCKET_START_Y) * u + p.arc * 4 * u * (1 - u);
    const x = p.fx + (p.tx - p.fx) * t;
    const z = p.fz + (p.tz - p.fz) * t;
    const y = height(t);
    const g = this.rockets[i];
    g.position.set(x, y, z);
    // Point along the velocity: the horizontal heading, tilted by the slope of the arc at this moment.
    const horiz = Math.hypot(p.tx - p.fx, p.tz - p.fz) || 1;
    const dy = height(Math.min(1, t + 0.02)) - height(Math.max(0, t - 0.02));
    g.rotation.y = Math.atan2(p.tx - p.fx, p.tz - p.fz);
    g.rotation.x = -Math.atan2(dy, horiz * 0.04);
    this.smoke?.emit(x, y, z, t > 0.9 ? 'fire' : 'smoke');
  }

  /**
   * Flies the rockets and hides the ones that have landed.
   * @param dt Frame delta in seconds.
   */
  update(dt: number): void {
    for (let i = 0; i < this.rockets.length; i++) {
      if (this.age[i] < 0) continue;
      this.age[i] += dt;
      const t = this.age[i] / STRUCTURE_VIEW.rocketSeconds;
      if (t >= 1) {
        this.age[i] = -1;
        this.rockets[i].visible = false;
        continue;
      }
      this.place(i, t);
    }
  }
}
