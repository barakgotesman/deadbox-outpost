import {
  Color,
  CylinderGeometry,
  DynamicDrawUsage,
  InstancedMesh,
  MeshLambertMaterial,
  Object3D,
  type Scene,
} from 'three';
import { BARRELS } from '../../../shared/config/game';
import type { Barrel } from '../../../shared/state/types';
import type { Disposables } from './disposables';
import type { BlobShadows } from './effects';

/** Max barrels drawn (the simulation keeps well below this). */
const CAPACITY = 24;
/** Barrel height (m). */
const HEIGHT = 1.0;

const dummy = new Object3D();
const color = new Color();
const FRESH = new Color(0x8f2a1c);
const DAMAGED = new Color(0xff8a2a);
const FLASH_A = new Color(0xffffff);
const FLASH_B = new Color(0xff5a14);

/**
 * Draws explosive barrels: a red drum with a hazard-yellow band and a dark lid. A damaged barrel
 * glows more orange; a lit one strobes white/orange until it goes off.
 */
export class BarrelView {
  private readonly body: InstancedMesh;
  private readonly band: InstancedMesh;
  private readonly lid: InstancedMesh;

  /**
   * @param scene Scene to add the meshes to.
   * @param d Disposal registry.
   */
  constructor(scene: Scene, d: Disposables) {
    /**
     * Creates one instanced layer.
     * @param geo Geometry (origin at its base).
     * @param hex Base colour (white for per-instance tinting).
     */
    const layer = (geo: CylinderGeometry, hex: number): InstancedMesh => {
      const m = new InstancedMesh(d.track(geo), d.track(new MeshLambertMaterial({ color: hex })), CAPACITY);
      m.instanceMatrix.setUsage(DynamicDrawUsage);
      m.frustumCulled = false;
      m.castShadow = true;
      m.count = 0;
      scene.add(m);
      return m;
    };
    const r = BARRELS.radius;
    this.body = layer(new CylinderGeometry(r, r, HEIGHT, 12).translate(0, HEIGHT / 2, 0), 0xffffff);
    this.band = layer(new CylinderGeometry(r * 1.03, r * 1.03, 0.16, 12).translate(0, HEIGHT * 0.55, 0), 0xf2c230);
    this.lid = layer(new CylinderGeometry(r * 0.85, r * 0.85, 0.05, 12).translate(0, HEIGHT, 0), 0x3a3a3a);
  }

  /**
   * Writes instance transforms and colours for every barrel.
   * @param barrels Simulation barrels.
   * @param shadows Shared blob shadows (begin/end owned by the caller).
   * @param time Render time in seconds (drives the lit strobe).
   */
  update(barrels: readonly Barrel[], shadows: BlobShadows, time: number): void {
    const n = Math.min(barrels.length, CAPACITY);
    for (let i = 0; i < n; i++) {
      const b = barrels[i];
      dummy.position.set(b.x, 0, b.z);
      dummy.updateMatrix();
      this.body.setMatrixAt(i, dummy.matrix);
      this.band.setMatrixAt(i, dummy.matrix);
      this.lid.setMatrixAt(i, dummy.matrix);
      if (b.fuse >= 0) {
        color.copy(Math.floor(time * 18) % 2 === 0 ? FLASH_A : FLASH_B);
      } else {
        // Redder when fresh, more orange the more damaged it is.
        color.lerpColors(FRESH, DAMAGED, 1 - Math.max(0, Math.min(1, b.hp / BARRELS.hp)));
      }
      this.body.setColorAt(i, color);
      shadows.add(b.x, b.z, 1.4);
    }
    for (const m of [this.body, this.band, this.lid]) {
      m.count = n;
      m.instanceMatrix.needsUpdate = true;
    }
    if (this.body.instanceColor) this.body.instanceColor.needsUpdate = true;
  }
}
