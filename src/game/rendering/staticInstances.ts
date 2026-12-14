import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  InstancedMesh,
  Object3D,
  type Material,
} from 'three';
import type { Disposables } from './disposables';

const dummy = new Object3D();

/**
 * Creates a static instanced mesh with per-instance transform and colour, then freezes it.
 * @param d Disposal registry.
 * @param geo Shared geometry.
 * @param mat Material (white-ish when per-instance colours are used).
 * @param count Number of instances.
 * @param write Callback that fills the dummy transform and returns a colour for instance `i`.
 * @param castShadow Whether the instances cast sun shadows (they always receive them).
 */
export function makeInstanced(
  d: Disposables,
  geo: BufferGeometry,
  mat: Material,
  count: number,
  write: (i: number, obj: Object3D) => Color | null,
  castShadow = true,
): InstancedMesh {
  const mesh = new InstancedMesh(d.track(geo), d.track(mat), Math.max(1, count));
  for (let i = 0; i < count; i++) {
    dummy.position.set(0, 0, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    const color = write(i, dummy);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    if (color) mesh.setColorAt(i, color);
  }
  mesh.count = count;
  mesh.instanceMatrix.needsUpdate = true;
  // Static scenery spread over the whole map: bounds are computed from the instances once.
  mesh.computeBoundingSphere();
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Gives every vertex of a geometry one colour (trunks, stems).
 * @param geo Geometry (mutated).
 * @param color Colour.
 * @returns The same geometry.
 */
export function solidColor(geo: BufferGeometry, color: Color): BufferGeometry {
  const count = geo.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  geo.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geo;
}

/**
 * Joins painted geometries (already positioned) into one, so a whole tree or bush is a single instanced mesh.
 * @param parts Geometries with a `color` attribute; indexed ones are converted to non-indexed.
 * @returns A new geometry with position, normal and colour attributes.
 */
export function mergeColored(parts: readonly BufferGeometry[]): BufferGeometry {
  const flat = parts.map((p) => {
    const g = p.index ? p.toNonIndexed() : p;
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    return g;
  });
  const total = flat.reduce((n, g) => n + g.getAttribute('position').count, 0);
  const position = new Float32Array(total * 3);
  const normal = new Float32Array(total * 3);
  const color = new Float32Array(total * 3);
  let offset = 0;
  for (const g of flat) {
    position.set(g.getAttribute('position').array, offset * 3);
    normal.set(g.getAttribute('normal').array, offset * 3);
    color.set(g.getAttribute('color').array, offset * 3);
    offset += g.getAttribute('position').count;
  }
  const merged = new BufferGeometry();
  merged.setAttribute('position', new Float32BufferAttribute(position, 3));
  merged.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  merged.setAttribute('color', new Float32BufferAttribute(color, 3));
  return merged;
}
