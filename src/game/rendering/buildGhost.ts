import { BoxGeometry, Color, Mesh, MeshBasicMaterial, RingGeometry, type Scene } from 'three';
import { DEFENCE, STRUCTURES, type StructureKind } from '../../../shared/config/defence';
import type { BuildTool, GhostInfo } from '../session/types';
import type { Disposables } from './disposables';
import type { SmokeFx } from './smokeFx';
import { STRUCTURE_VIEW } from '../../../shared/config/render';

/** Footprint and height of the translucent preview block of each structure (m). */
const GHOST_SIZE: Readonly<Record<StructureKind, readonly [number, number, number]>> = {
  barricade: [1.8, 0.9, 1.8],
  mgTurret: [1.2, 1.9, 1.2],
  rocketTurret: [1.3, 2.1, 1.3],
};

/** A thing the repair or sell tool is pointing at. */
export interface GhostFocus {
  x: number;
  z: number;
  radius: number;
}

const VALID = new Color(0x5dff7a);
const INVALID = new Color(0xff4a3a);
const REPAIR = new Color(0xa3e635);
const SELL = new Color(0xff7a1a);

/**
 * The build preview on the ground: a translucent block of the chosen structure (green where it can go, red
 * where it cannot), the turret's firing range, and the area around the base where building is allowed. For the
 * repair and sell tools it just rings the structure under the pointer. Everything is unit geometry that is only
 * scaled and moved, so it allocates nothing while playing.
 */
export class BuildGhost {
  private readonly block: Mesh;
  private readonly blockMat: MeshBasicMaterial;
  private readonly rangeRing: Mesh;
  private readonly areaRing: Mesh;
  private readonly focusRing: Mesh;
  private readonly focusMat: MeshBasicMaterial;

  /**
   * @param scene Scene to add the preview to.
   * @param d Disposal registry.
   */
  constructor(scene: Scene, d: Disposables) {
    const box = d.track(new BoxGeometry(1, 1, 1));
    const ring = d.track(new RingGeometry(0.975, 1, 64).rotateX(-Math.PI / 2));
    const mat = (color: number, opacity: number): MeshBasicMaterial =>
      d.track(new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    this.blockMat = mat(0x5dff7a, 0.5);
    this.block = new Mesh(box, this.blockMat);
    this.rangeRing = new Mesh(ring, mat(0xffffff, 0.45));
    this.areaRing = new Mesh(ring, mat(0xffe27a, 0.28));
    this.focusMat = mat(0xa3e635, 0.9);
    this.focusRing = new Mesh(ring, this.focusMat);
    for (const m of [this.block, this.rangeRing, this.areaRing, this.focusRing]) {
      m.frustumCulled = false;
      m.renderOrder = 5;
      m.visible = false;
      scene.add(m);
    }
  }

  /** Hides the whole preview. */
  hide(): void {
    this.block.visible = false;
    this.rangeRing.visible = false;
    this.areaRing.visible = false;
    this.focusRing.visible = false;
  }

  /**
   * Updates the preview for this frame.
   * @param tool The active build tool, or null (nothing shown).
   * @param ghost Where the structure would go and whether that is allowed (placing tools only).
   * @param baseX Base centre x (the build area is a circle around it).
   * @param baseZ Base centre z.
   * @param focus The structure under the pointer (repair and sell tools only).
   */
  update(tool: BuildTool, ghost: GhostInfo | null, baseX: number, baseZ: number, focus: GhostFocus | null): void {
    if (!tool) {
      this.hide();
      return;
    }
    if (tool === 'repair' || tool === 'sell') {
      this.block.visible = false;
      this.rangeRing.visible = false;
      this.areaRing.visible = false;
      this.focusRing.visible = focus !== null;
      if (focus) {
        this.focusMat.color.copy(tool === 'repair' ? REPAIR : SELL);
        this.focusRing.position.set(focus.x, 0.12, focus.z);
        this.focusRing.scale.set(focus.radius + 0.35, 1, focus.radius + 0.35);
      }
      return;
    }
    this.focusRing.visible = false;
    this.areaRing.visible = true;
    this.areaRing.position.set(baseX, 0.1, baseZ);
    this.areaRing.scale.set(DEFENCE.buildRadius, 1, DEFENCE.buildRadius);
    if (!ghost) {
      this.block.visible = false;
      this.rangeRing.visible = false;
      return;
    }
    const [w, h, d] = GHOST_SIZE[tool];
    this.block.visible = true;
    this.block.position.set(ghost.x, h / 2, ghost.z);
    this.block.scale.set(w, h, d);
    this.blockMat.color.copy(ghost.valid ? VALID : INVALID);
    const range = STRUCTURES[tool].range;
    this.rangeRing.visible = range > 0;
    if (range > 0) {
      this.rangeRing.position.set(ghost.x, 0.11, ghost.z);
      this.rangeRing.scale.set(range, 1, range);
    }
  }
}

/** Short-lived glowing rocket streaks, plus a smoke trail along each. */
export class RocketTrails {
  private readonly meshes: Mesh[] = [];
  private readonly life: number[] = [];
  private next = 0;

  /**
   * @param scene Scene to add the meshes to.
   * @param d Disposal registry.
   */
  constructor(scene: Scene, d: Disposables) {
    const geo = d.track(new BoxGeometry(0.16, 0.16, 1));
    const mat = d.track(new MeshBasicMaterial({ color: 0xffa040 }));
    for (let i = 0; i < STRUCTURE_VIEW.rocketPool; i++) {
      const m = new Mesh(geo, mat);
      m.visible = false;
      m.frustumCulled = false;
      scene.add(m);
      this.meshes.push(m);
      this.life.push(0);
    }
  }

  /**
   * Draws a rocket flying from the turret to its target, leaving a puff trail.
   * @param fromX Launch x.
   * @param fromZ Launch z.
   * @param toX Impact x.
   * @param toZ Impact z.
   * @param smoke Shared smoke effect for the trail.
   */
  spawn(fromX: number, fromZ: number, toX: number, toZ: number, smoke: SmokeFx): void {
    const i = this.next;
    this.next = (this.next + 1) % this.meshes.length;
    const m = this.meshes[i];
    const dx = toX - fromX;
    const dz = toZ - fromZ;
    const len = Math.hypot(dx, dz);
    m.position.set(fromX + dx / 2, 1.75, fromZ + dz / 2);
    m.rotation.set(0, Math.atan2(dx, dz), 0);
    m.scale.set(1, 1, Math.max(0.01, len));
    m.visible = true;
    this.life[i] = STRUCTURE_VIEW.rocketSeconds;
    const puffs = Math.min(10, Math.max(2, Math.round(len / 2)));
    for (let k = 0; k < puffs; k++) {
      const t = k / puffs;
      smoke.emit(fromX + dx * t, 1.75, fromZ + dz * t, 'smoke');
    }
  }

  /**
   * Ages trails and hides expired ones.
   * @param dt Frame delta in seconds.
   */
  update(dt: number): void {
    for (let i = 0; i < this.meshes.length; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) this.meshes[i].visible = false;
    }
  }
}
