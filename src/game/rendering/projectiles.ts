import { BoxGeometry, DynamicDrawUsage, InstancedMesh, MeshBasicMaterial, Object3D, type Scene } from 'three';
import type { Projectile } from '../../../shared/state/types';
import type { Disposables } from './disposables';

/** Max projectiles drawn at once (the simulation is far below this in normal play). */
const CAPACITY = 128;
/** Height of a projectile above the ground (m). */
const HEIGHT = 1.0;

const dummy = new Object3D();

/** Draws enemy projectiles as spinning, bobbing acid-green cubes with one InstancedMesh. */
export class ProjectileView {
  private readonly mesh: InstancedMesh;

  /**
   * @param scene Scene to add the mesh to.
   * @param d Disposal registry.
   */
  constructor(scene: Scene, d: Disposables) {
    const geo = d.track(new BoxGeometry(0.5, 0.5, 0.5));
    // Unlit so it glows against the grass regardless of the sun direction.
    const mat = d.track(new MeshBasicMaterial({ color: 0x9cff3a }));
    this.mesh = new InstancedMesh(geo, mat, CAPACITY);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    scene.add(this.mesh);
  }

  /**
   * Writes instance transforms for every projectile, interpolated between ticks.
   * @param projectiles Simulation projectiles.
   * @param alpha Interpolation factor 0..1 between previous and current tick.
   * @param time Render time in seconds (drives spin and bob).
   */
  update(projectiles: readonly Projectile[], alpha: number, time: number): void {
    const n = Math.min(projectiles.length, CAPACITY);
    for (let i = 0; i < n; i++) {
      const p = projectiles[i];
      dummy.position.set(
        p.prevX + (p.x - p.prevX) * alpha,
        HEIGHT + Math.sin(time * 12 + p.id) * 0.08,
        p.prevZ + (p.z - p.prevZ) * alpha,
      );
      dummy.rotation.set(time * 6 + p.id, time * 8, 0);
      // Scale to the collision radius so what you see is what hurts.
      dummy.scale.setScalar((p.radius * 2) / 0.5);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
