import {
  BoxGeometry,
  CylinderGeometry,
  DynamicDrawUsage,
  InstancedMesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  type Scene,
} from 'three';
import { PICKUPS } from '../../../shared/config/game';
import { pickupAge } from '../../../shared/engine/pickups';
import type { Pickup } from '../../../shared/state/types';
import type { Disposables } from './disposables';

/** Max boxes drawn (the simulation caps well below this). */
const CAPACITY = 8;
const dummy = new Object3D();

/**
 * Draws health boxes: a white crate with a red cross on top, hovering and turning over a green
 * glow disc so it is easy to spot in a crowd. Boxes blink when they are about to vanish.
 */
export class PickupView {
  private readonly crate: InstancedMesh;
  private readonly crossA: InstancedMesh;
  private readonly crossB: InstancedMesh;
  private readonly glow: InstancedMesh;

  /**
   * @param scene Scene to add the meshes to.
   * @param d Disposal registry.
   */
  constructor(scene: Scene, d: Disposables) {
    /**
     * Creates one instanced layer.
     * @param geo Geometry.
     * @param mat Material.
     */
    const layer = (geo: BoxGeometry | CylinderGeometry, mat: MeshLambertMaterial | MeshBasicMaterial): InstancedMesh => {
      const m = new InstancedMesh(d.track(geo), d.track(mat), CAPACITY);
      m.instanceMatrix.setUsage(DynamicDrawUsage);
      m.frustumCulled = false;
      m.count = 0;
      scene.add(m);
      return m;
    };
    this.crate = layer(new BoxGeometry(0.7, 0.5, 0.7), new MeshLambertMaterial({ color: 0xf4f4ee }));
    this.crossA = layer(new BoxGeometry(0.46, 0.06, 0.14), new MeshBasicMaterial({ color: 0xe02b2b }));
    this.crossB = layer(new BoxGeometry(0.14, 0.06, 0.46), new MeshBasicMaterial({ color: 0xe02b2b }));
    const glowMat = new MeshBasicMaterial({ color: 0x4cff6a, transparent: true, opacity: 0.45, depthWrite: false });
    this.glow = layer(new CylinderGeometry(0.9, 0.9, 0.03, 20), glowMat);
  }

  /**
   * Writes instance transforms for every box.
   * @param pickups Simulation boxes.
   * @param time Render time in seconds (drives hover, spin and blink).
   */
  update(pickups: readonly Pickup[], time: number): void {
    let n = 0;
    for (const p of pickups) {
      if (n >= CAPACITY) break;
      // Blink (skip alternate slices) during the last seconds of life.
      if (p.life < PICKUPS.blinkSeconds && Math.floor(time * 8) % 2 === 0) continue;
      // Pop in over the first 0.3 s.
      const grow = Math.min(1, (pickupAge(p.life) * PICKUPS.lifetime) / 0.3);
      const y = 0.55 + Math.sin(time * 3 + p.id) * 0.08;
      const spin = time * 1.5 + p.id;

      dummy.position.set(p.x, y, p.z);
      dummy.rotation.set(0, spin, 0);
      dummy.scale.setScalar(grow);
      dummy.updateMatrix();
      this.crate.setMatrixAt(n, dummy.matrix);

      // Cross bars sit just above the crate top, turning with it.
      dummy.position.set(p.x, y + 0.27 * grow, p.z);
      dummy.updateMatrix();
      this.crossA.setMatrixAt(n, dummy.matrix);
      this.crossB.setMatrixAt(n, dummy.matrix);

      dummy.position.set(p.x, 0.04, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      this.glow.setMatrixAt(n, dummy.matrix);
      n++;
    }
    for (const m of [this.crate, this.crossA, this.crossB, this.glow]) {
      m.count = n;
      m.instanceMatrix.needsUpdate = true;
    }
  }
}
