import {
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  PlaneGeometry,
  type BufferGeometry,
} from 'three';
import { ARENA_HALF_SIZE } from '../../../shared/config/game';
import { ARENA } from '../../../shared/engine/arena';
import type { Disposables } from './disposables';
import { createGrassTexture, createPatchTexture } from './textures';

const dummy = new Object3D();
const tmpColor = new Color();

/**
 * Smooth value noise in [0,1], used to tint the ground in large soft patches.
 * @param x World x scaled by feature size.
 * @param z World z scaled by feature size.
 */
function valueNoise(x: number, z: number): number {
  /**
   * Pseudo-random value in [0,1) for an integer lattice point.
   * @param ix Lattice x.
   * @param iz Lattice z.
   */
  const hash = (ix: number, iz: number): number => {
    const s = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const u = fx * fx * (3 - 2 * fx);
  const v = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz);
  const b = hash(ix + 1, iz);
  const c = hash(ix, iz + 1);
  const d = hash(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/**
 * Creates a static instanced mesh with per-instance transform and colour, then freezes it.
 * @param d Disposal registry.
 * @param geo Shared geometry.
 * @param mat Material (white-ish when per-instance colours are used).
 * @param count Number of instances.
 * @param write Callback that fills the dummy transform and returns a colour for instance `i`.
 */
function makeInstanced(
  d: Disposables,
  geo: BufferGeometry,
  mat: Material,
  count: number,
  write: (i: number, obj: Object3D) => Color | null,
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
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds the static world: varied grass, dirt and gravel patches, jagged cliff walls, tall pines,
 * rock formations, bushes, flowers and an outer forest. Visuals only; collision comes from
 * `OBSTACLES` (shared), never from these meshes.
 * @param d Disposal registry.
 * @returns A group to add to the scene.
 */
export function buildWorld(d: Disposables): Group {
  const world = new Group();
  const half = ARENA_HALF_SIZE;

  // --- Ground: tiled grass texture multiplied by large soft vertex-colour patches. ---
  const grass = d.track(createGrassTexture());
  const groundSize = 400;
  grass.repeat.set(groundSize / 6, groundSize / 6);
  const groundGeo = new PlaneGeometry(groundSize, groundSize, 160, 160).rotateX(-Math.PI / 2);
  const pos = groundGeo.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const n = valueNoise(x / 16, z / 16) * 0.6 + valueNoise(x / 5, z / 5) * 0.4;
    // Low noise leans yellow-green, high leans deep green.
    colors[i * 3] = 0.78 + n * 0.3;
    colors[i * 3 + 1] = 0.86 + n * 0.2;
    colors[i * 3 + 2] = 0.66 + n * 0.2;
  }
  groundGeo.setAttribute('color', new Float32BufferAttribute(colors, 3));
  const ground = new Mesh(d.track(groundGeo), d.track(new MeshLambertMaterial({ map: grass, vertexColors: true })));
  ground.receiveShadow = true;
  world.add(ground);

  // --- Dirt and gravel patches: flat tinted decals just above the grass. ---
  const patchMat = new MeshBasicMaterial({
    map: d.track(createPatchTexture()),
    transparent: true,
    depthWrite: false,
  });
  const patchGeo = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const patches = makeInstanced(d, patchGeo, patchMat, ARENA.patches.length, (i, o) => {
    const p = ARENA.patches[i];
    o.position.set(p.x, 0.012, p.z);
    o.rotation.y = p.rotation;
    o.scale.set(p.rx * 2, 1, p.rz * 2);
    return tmpColor.set(p.kind === 'dirt' ? 0x8f6a3f : 0x8d887c);
  });
  patches.castShadow = false;
  patches.receiveShadow = false;
  patches.renderOrder = 0;
  world.add(patches);

  // --- Cliff walls: dark boxes with a jagged row of boulders on top for a rocky silhouette. ---
  const rockMat = new MeshLambertMaterial({ color: 0xffffff, flatShading: true });
  const wallMat = d.track(new MeshLambertMaterial({ color: 0x5f646b, flatShading: true }));
  const wallH = 4.5;
  const wallT = 3;
  const span = (half + wallT) * 2;
  const wallGeoX = d.track(new BoxGeometry(span, wallH, wallT));
  const wallGeoZ = d.track(new BoxGeometry(wallT, wallH, span));
  const off = half + wallT / 2;
  for (const [geo, x, z] of [
    [wallGeoX, 0, -off],
    [wallGeoX, 0, off],
    [wallGeoZ, -off, 0],
    [wallGeoZ, off, 0],
  ] as const) {
    const wall = new Mesh(geo, wallMat);
    wall.position.set(x, wallH / 2, z);
    wall.castShadow = true;
    wall.receiveShadow = true;
    world.add(wall);
  }
  // Boulders along the four walls, jittered by a fixed hash so the edge is not a straight line.
  const boulders: { x: number; z: number; s: number; r: number }[] = [];
  for (let t = -half - 2; t <= half + 2; t += 2.6) {
    for (const [bx, bz] of [
      [t, -half - 0.2],
      [t, half + 0.2],
      [-half - 0.2, t],
      [half + 0.2, t],
    ]) {
      const h = Math.abs(Math.sin(bx * 12.9898 + bz * 78.233)) % 1;
      boulders.push({ x: bx + (h - 0.5) * 1.2, z: bz + (h - 0.5) * 1.2, s: 1.4 + h * 1.5, r: h * 6.28 });
    }
  }
  const boulderGeo = new DodecahedronGeometry(1, 0);
  const boulderMesh = makeInstanced(d, boulderGeo, rockMat, boulders.length, (i, o) => {
    const b = boulders[i];
    o.position.set(b.x, b.s * 0.55 + 3.4, b.z);
    o.rotation.set(b.r, b.r * 1.7, 0);
    o.scale.set(b.s, b.s * 0.85, b.s);
    return tmpColor.setHSL(0.6, 0.05, 0.38 + (b.s - 1.4) * 0.08);
  });
  world.add(boulderMesh);

  // --- Rock formations: a main boulder plus a smaller one stacked on it. ---
  const rocks = ARENA.obstacles.filter((o) => o.kind === 'rock');
  const rockMesh = makeInstanced(d, new DodecahedronGeometry(1, 0), rockMat, rocks.length * 2, (i, o) => {
    const r = rocks[i >> 1];
    const top = (i & 1) === 1;
    const k = top ? 0.55 : 1;
    o.position.set(
      r.x + (top ? r.radius * 0.2 : 0),
      top ? r.radius * (1.2 + r.variant * 0.5) : r.radius * 0.55,
      r.z + (top ? -r.radius * 0.15 : 0),
    );
    o.rotation.set(r.variant * 3, r.variant * 9, 0);
    o.scale.set(r.radius * k * 1.05, r.radius * k * (0.85 + r.variant * 0.7), r.radius * k * 1.05);
    return tmpColor.setHSL(0.08 + r.variant * 0.05, 0.06, top ? 0.52 : 0.42);
  });
  world.add(rockMesh);

  // --- Trees: layered pines built from one trunk + three cone instanced meshes. ---
  const trees = [
    ...ARENA.obstacles.filter((o) => o.kind === 'tree').map((o) => ({ x: o.x, z: o.z, v: o.variant })),
    ...ARENA.outerTrees.map((o) => ({ x: o.x, z: o.z, v: o.variant })),
  ];
  /**
   * Size multiplier for a tree from its variant.
   * @param v Variant 0..1.
   */
  const scaleOf = (v: number): number => 0.85 + v * 0.55;
  const trunk = makeInstanced(d, new CylinderGeometry(0.2, 0.3, 1.8, 6).translate(0, 0.9, 0), new MeshLambertMaterial({ color: 0x6b4a2b, flatShading: true }), trees.length, (i, o) => {
    o.position.set(trees[i].x, 0, trees[i].z);
    const s = scaleOf(trees[i].v);
    o.scale.set(s, s, s);
    return null;
  });
  /**
   * Builds one instanced cone layer of the pine crowns.
   * @param radius Base radius.
   * @param height Cone height.
   * @param y Base height above ground.
   * @param light HSL lightness of the layer.
   */
  const crown = (radius: number, height: number, y: number, light: number): InstancedMesh =>
    makeInstanced(d, new ConeGeometry(radius, height, 6).translate(0, height / 2, 0), new MeshLambertMaterial({ color: 0xffffff, flatShading: true }), trees.length, (i, o) => {
      const s = scaleOf(trees[i].v);
      o.position.set(trees[i].x, y * s, trees[i].z);
      o.rotation.y = trees[i].v * 20;
      o.scale.set(s, s, s);
      return tmpColor.setHSL(0.32 + trees[i].v * 0.04, 0.55, light - trees[i].v * 0.06);
    });
  world.add(trunk, crown(1.5, 2.6, 1.5, 0.2), crown(1.15, 2.3, 2.9, 0.26), crown(0.75, 2.0, 4.2, 0.32));

  // --- Bushes, flowers and pebbles: small instanced details that break up the flat ground. ---
  const bushes = ARENA.decor.filter((o) => o.kind === 'bush');
  world.add(
    makeInstanced(d, new IcosahedronGeometry(0.6, 0), new MeshLambertMaterial({ color: 0xffffff, flatShading: true }), bushes.length, (i, o) => {
      const b = bushes[i];
      const s = 0.7 + b.variant * 0.8;
      o.position.set(b.x, 0.35 * s, b.z);
      o.scale.set(s * 1.2, s * 0.8, s * 1.2);
      o.rotation.y = b.variant * 10;
      return tmpColor.setHSL(0.3 + b.variant * 0.06, 0.5, 0.22 + b.variant * 0.08);
    }),
  );
  const flowers = ARENA.decor.filter((o) => o.kind === 'flower');
  const petals = [0xffffff, 0xffe14a, 0xff7ab0, 0xb08cff];
  const flowerMesh = makeInstanced(d, new BoxGeometry(0.16, 0.16, 0.16), new MeshLambertMaterial({ color: 0xffffff }), flowers.length, (i, o) => {
    const f = flowers[i];
    o.position.set(f.x, 0.25, f.z);
    o.rotation.y = f.variant * 6;
    return tmpColor.set(petals[Math.floor(f.variant * petals.length) % petals.length]);
  });
  flowerMesh.castShadow = false;
  world.add(flowerMesh);
  const pebbles = ARENA.decor.filter((o) => o.kind === 'pebble');
  const pebbleMesh = makeInstanced(d, new DodecahedronGeometry(0.22, 0), new MeshLambertMaterial({ color: 0xffffff, flatShading: true }), pebbles.length, (i, o) => {
    const p = pebbles[i];
    o.position.set(p.x, 0.1, p.z);
    o.scale.set(1 + p.variant, 0.6, 1 + p.variant * 0.6);
    o.rotation.y = p.variant * 8;
    return tmpColor.setHSL(0.1, 0.05, 0.4 + p.variant * 0.2);
  });
  pebbleMesh.castShadow = false;
  world.add(pebbleMesh);

  return world;
}
