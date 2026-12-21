import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, MeshBasicMaterial, PlaneGeometry, type Scene } from 'three';
import type { WeaponDef } from '../../../shared/config/game';
import type { AimResult } from '../../../shared/engine/aim';
import type { Disposables } from './disposables';

/** Height above the ground; clear of the ground plane and blood decals so nothing z-fights. */
const LIFT = 0.09;
/** Width of the centre line (m). */
const LINE_WIDTH = 0.16;
const CLEAR_COLOR = new Color(0xfff2b0);
const BLOCKED_COLOR = new Color(0xff7a1a);

/**
 * The ground aim guide, in the spirit of a twin-stick brawler: a line from the barrel to the end of the
 * weapon's reach, plus a wedge showing the spread of scattergun weapons. The line is cut short where a tree,
 * rock or barrel stops the shot and turns orange there. All geometry is unit-sized and only scaled/rotated
 * per frame, so the guide allocates nothing while playing.
 */
export class AimGuide {
  private readonly line: Mesh;
  private readonly wedge: Mesh;
  private readonly lineMat: MeshBasicMaterial;
  private readonly wedgeMat: MeshBasicMaterial;

  /**
   * @param scene Scene to add the guide to.
   * @param d Disposal registry.
   */
  constructor(scene: Scene, d: Disposables) {
    // Unit line: 1 wide, 1 long, lying on the ground with its start edge at the origin and pointing +Z.
    const lineGeo = d.track(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5));
    // Unit wedge: apex at the origin, far edge at z=1 spanning x in [-1, 1] (scaled to the spread angle).
    const wedgeGeo = d.track(new BufferGeometry());
    wedgeGeo.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0, -1, 0, 1, 1, 0, 1]), 3));
    wedgeGeo.setIndex([0, 2, 1]);
    /**
     * Tracked flat material for the aim guide.
     * @param opacity Material opacity.
     */
    const make = (opacity: number): MeshBasicMaterial =>
      d.track(new MeshBasicMaterial({ color: CLEAR_COLOR, transparent: true, opacity, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
    this.lineMat = make(0.55);
    this.wedgeMat = make(0.2);
    this.line = new Mesh(lineGeo, this.lineMat);
    this.wedge = new Mesh(wedgeGeo, this.wedgeMat);
    for (const m of [this.line, this.wedge]) {
      m.frustumCulled = false;
      m.renderOrder = 4;
      m.visible = false;
      scene.add(m);
    }
  }

  /** Hides the guide (menus open, player down, touch play). */
  hide(): void {
    this.line.visible = false;
    this.wedge.visible = false;
  }

  /**
   * Places the guide for this frame's shot.
   * @param aim Shot geometry from `resolveAim`.
   * @param def The equipped weapon (its spread sizes the wedge).
   */
  update(aim: AimResult, def: WeaponDef): void {
    // Direction (dirX, dirZ) -> yaw about Y, with 0 = +Z like the characters.
    const yaw = Math.atan2(aim.dirX, aim.dirZ);
    const color = aim.blocked ? BLOCKED_COLOR : CLEAR_COLOR;
    this.lineMat.color.copy(color);
    this.wedgeMat.color.copy(color);

    this.line.visible = true;
    this.line.position.set(aim.originX, LIFT, aim.originZ);
    this.line.rotation.set(0, yaw, 0);
    this.line.scale.set(LINE_WIDTH, 1, aim.reach);

    const showWedge = def.spread > 0.05;
    this.wedge.visible = showWedge;
    if (showWedge) {
      // The far corners sit at +-spread/2 off the centre line, so the wedge edge matches where outer pellets fly.
      const half = Math.tan(def.spread / 2) * aim.reach;
      this.wedge.position.set(aim.originX, LIFT - 0.01, aim.originZ);
      this.wedge.rotation.set(0, yaw, 0);
      this.wedge.scale.set(half, 1, aim.reach);
    }
  }
}
