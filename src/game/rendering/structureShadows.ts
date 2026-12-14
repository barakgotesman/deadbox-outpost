import { DynamicDrawUsage, InstancedMesh, MeshBasicMaterial, Object3D, PlaneGeometry, type Scene } from 'three';
import { DEFENCE } from '../../../shared/config/defence';
import type { Disposables } from './disposables';
import { placeShadow } from './shadowMath';
import { createSoftShadowTexture } from './textures';

const dummy = new Object3D();

/**
 * Soft ground shadows for Defence buildings: one instanced textured quad each, stretched away from the sun. They
 * replace the hard black silhouettes the shadow map would draw for blocky buildings, and cost one draw call.
 */
export class StructureShadows {
  private readonly mesh: InstancedMesh;
  private n = 0;

  /**
   * @param scene Scene to add the mesh to.
   * @param d Disposal registry.
   */
  constructor(scene: Scene, d: Disposables) {
    const geo = d.track(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
    const mat = d.track(
      new MeshBasicMaterial({ map: d.track(createSoftShadowTexture()), color: 0x000000, transparent: true, opacity: 0.8, depthWrite: false }),
    );
    this.mesh = new InstancedMesh(geo, mat, DEFENCE.maxStructures + 2);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.count = 0;
    scene.add(this.mesh);
  }

  /** Starts a frame; call `add` for each building, then `end`. */
  begin(): void {
    this.n = 0;
  }

  /**
   * Adds one building's shadow.
   * @param x Building centre x.
   * @param z Building centre z.
   * @param width Footprint width (m).
   * @param depth Footprint depth (m).
   * @param height Building height (m).
   */
  add(x: number, z: number, width: number, depth: number, height: number): void {
    if (this.n >= this.mesh.instanceMatrix.count) return;
    const p = placeShadow(x, z, width, depth, height);
    dummy.position.set(p.cx, 0.04, p.cz);
    dummy.rotation.set(0, p.yaw, 0);
    dummy.scale.set(p.sx, 1, p.sz);
    dummy.updateMatrix();
    this.mesh.setMatrixAt(this.n++, dummy.matrix);
  }

  /** Finishes the frame and uploads the matrices. */
  end(): void {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
