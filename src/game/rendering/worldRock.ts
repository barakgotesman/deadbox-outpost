import { BoxGeometry, Color, DodecahedronGeometry, Group, Mesh, MeshLambertMaterial } from 'three';
import { ARENA_HALF_SIZE, MAP } from '../../../shared/config/game';
import { ARENA } from '../../../shared/engine/arena';
import { createRng, nextFloat, nextRange } from '../../../shared/engine/rng';
import type { Disposables } from './disposables';
import { makeInstanced } from './staticInstances';
import { fbm, roughen, tintByFacing } from './terrainShading';

/** Faces that point up are mossy, the sides are warm grey stone, the undersides sit in shadow. */
const MOSS = new Color(0x86a456);
const STONE = new Color(0x908d84);
const SHADOW_STONE = new Color(0x383b3a);
/** Number of different lumpy rock shapes; instances pick one by their variant so no two neighbours look alike. */
const SHAPES = 3;
/** Rock mass beyond the edge line is built in rows of boulders: nearest low, farthest tall, like a ridge seen from the field. */
const RIDGE_ROWS = [
  { inner: 0.2, size: 1.5, height: 2.6, step: 2.0 },
  { inner: 3.2, size: 2.3, height: 4.8, step: 2.8 },
  { inner: 6.6, size: 3.1, height: 7.4, step: 3.7 },
] as const;
/** How far past the corners the ridge runs, so the corners are filled without gaps (m). */
const RIDGE_OVERRUN = 15;

/** One placed boulder: a rough dodecahedron squashed and turned. */
interface Boulder {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  rx: number;
  ry: number;
  rz: number;
  /** 0..1 brightness variation. */
  tone: number;
  /** 0..1, picks the shape. */
  variant: number;
}

/**
 * Builds the rock of the world: the ridge and the rocky foot along the edge, a mossy outcrop for every collision outcrop,
 * and the rocks scattered in the field. Visuals only; collision comes from `OBSTACLES`, never from these meshes.
 * @param d Disposal registry.
 * @returns A group to add to the scene.
 */
export function buildRocks(d: Disposables): Group {
  const group = new Group();
  const half = ARENA_HALF_SIZE;
  const rng = createRng((MAP.seed ^ 0x2f6e1b) >>> 0);
  const boulders: Boulder[] = [];

  // Each edge: outward normal (nx, nz) and the direction along it (tx, tz).
  const edges = [
    { nx: 1, nz: 0, tx: 0, tz: 1 },
    { nx: -1, nz: 0, tx: 0, tz: -1 },
    { nx: 0, nz: 1, tx: -1, tz: 0 },
    { nx: 0, nz: -1, tx: 1, tz: 0 },
  ];

  // --- The ridge: three staggered rows of big boulders whose height follows smooth noise, so the skyline rises and falls. ---
  edges.forEach((e, edgeIndex) => {
    RIDGE_ROWS.forEach((row, k) => {
      for (let s = -(half + RIDGE_OVERRUN); s <= half + RIDGE_OVERRUN; s += row.step * nextRange(rng, 0.8, 1.2)) {
        const profile = fbm((s + edgeIndex * 173) / 20 + k * 7, k * 3.1 + edgeIndex);
        const size = row.size * nextRange(rng, 0.75, 1.25);
        const height = row.height * (0.55 + profile * 0.9);
        // Keep the inner face of the boulder on the outer side of the edge line: nobody can walk into it.
        const dist = row.inner + size * 0.95 + nextRange(rng, 0, 0.8);
        boulders.push({
          x: e.nx * (half + dist) + e.tx * s,
          y: height * 0.42,
          z: e.nz * (half + dist) + e.tz * s,
          sx: size,
          sy: height * 0.55,
          sz: size * nextRange(rng, 0.8, 1.2),
          rx: nextRange(rng, -0.2, 0.2),
          ry: nextRange(rng, 0, Math.PI * 2),
          rz: nextRange(rng, -0.2, 0.2),
          tone: nextFloat(rng),
          variant: nextFloat(rng),
        });
      }
    });
  });

  // --- The foot: small boulders lined along the edge, hiding the straight line where there is no outcrop. ---
  edges.forEach((e) => {
    for (let s = -half; s <= half; s += 1.4) {
      const r = nextRange(rng, 0.5, 1.15);
      const dist = r * 0.9 + nextRange(rng, 0, 0.4);
      const x = e.nx * (half + dist) + e.tx * s;
      const z = e.nz * (half + dist) + e.tz * s;
      // An outcrop already fills this stretch.
      if (ARENA.outcrops.some((o) => Math.hypot(x - o.x, z - o.z) < o.radius + r * 0.4)) continue;
      boulders.push({
        x, y: r * 0.3, z,
        sx: r, sy: r * 0.6, sz: r * nextRange(rng, 0.8, 1.2),
        rx: 0, ry: nextRange(rng, 0, Math.PI * 2), rz: 0,
        tone: nextFloat(rng), variant: nextFloat(rng),
      });
    }
  });

  // --- Outcrops: a tall main mass, lower lumps on its field side and a cap. The lumps stay inside the collision circle. ---
  for (const o of ARENA.outcrops) {
    const r = o.radius;
    const h = r * (0.95 + o.variant * 0.6);
    const outward = Math.atan2(o.z, o.x);
    boulders.push({
      x: o.x, y: h * 0.4, z: o.z,
      // A rough dodecahedron's faces sit inside its corners, so it is drawn a little wider than the collision circle.
      sx: r * 1.1, sy: h * 0.55, sz: r * 1.1,
      rx: 0.1, ry: o.variant * 9, rz: -0.08,
      tone: o.variant, variant: o.variant,
    });
    // Lumps on the side facing the field (opposite the outward direction), spread around it.
    for (let i = 0; i < 3; i++) {
      const a = outward + Math.PI + (i - 1) * 0.95 + nextRange(rng, -0.25, 0.25);
      const lr = r * nextRange(rng, 0.4, 0.5);
      boulders.push({
        x: o.x + Math.cos(a) * r * 0.5, y: lr * 0.55, z: o.z + Math.sin(a) * r * 0.5,
        sx: lr, sy: lr * nextRange(rng, 0.8, 1.2), sz: lr,
        rx: 0, ry: nextRange(rng, 0, Math.PI * 2), rz: 0,
        tone: nextFloat(rng), variant: nextFloat(rng),
      });
    }
    boulders.push({
      x: o.x - Math.cos(outward) * r * 0.15, y: h * 0.95, z: o.z - Math.sin(outward) * r * 0.15,
      sx: r * 0.5, sy: r * 0.42, sz: r * 0.5,
      rx: 0.2, ry: o.variant * 5, rz: 0.1,
      tone: nextFloat(rng), variant: nextFloat(rng),
    });
  }

  // --- Field rocks: a main boulder with a smaller one stacked on it. ---
  for (const o of ARENA.obstacles) {
    if (o.kind !== 'rock') continue;
    boulders.push({
      x: o.x, y: o.radius * 0.55, z: o.z,
      sx: o.radius * 1.05, sy: o.radius * (0.85 + o.variant * 0.7), sz: o.radius * 1.05,
      rx: 0, ry: o.variant * 9, rz: 0,
      tone: o.variant, variant: o.variant,
    });
    boulders.push({
      x: o.x + o.radius * 0.2, y: o.radius * (1.2 + o.variant * 0.5), z: o.z - o.radius * 0.15,
      sx: o.radius * 0.58, sy: o.radius * 0.5, sz: o.radius * 0.58,
      rx: 0, ry: o.variant * 3, rz: 0,
      tone: Math.min(1, o.variant + 0.2), variant: (o.variant * 7) % 1,
    });
  }

  // One instanced mesh per rock shape; every boulder goes to the shape its variant picks.
  const material = d.track(new MeshLambertMaterial({ color: 0xffffff, flatShading: true, vertexColors: true }));
  const color = new Color();
  for (let shape = 0; shape < SHAPES; shape++) {
    const mine = boulders.filter((b) => Math.min(SHAPES - 1, Math.floor(b.variant * SHAPES)) === shape);
    const geo = tintByFacing(roughen(new DodecahedronGeometry(1, 0), 0.24, shape + 1), MOSS, STONE, SHADOW_STONE);
    group.add(
      makeInstanced(d, geo, material, mine.length, (i, o) => {
        const b = mine[i];
        o.position.set(b.x, b.y, b.z);
        o.rotation.set(b.rx, b.ry, b.rz);
        o.scale.set(b.sx, b.sy, b.sz);
        return color.setRGB(0.8 + b.tone * 0.4, 0.8 + b.tone * 0.37, 0.78 + b.tone * 0.32);
      }),
    );
  }

  // --- Dark core behind the boulders, so no gap between them ever shows ground or sky. ---
  const wallMat = d.track(new MeshLambertMaterial({ color: 0x484c48, flatShading: true }));
  const thick = 10;
  const wallH = 3.6;
  const span = (half + thick) * 2;
  const wallGeoX = d.track(new BoxGeometry(span, wallH, thick));
  const wallGeoZ = d.track(new BoxGeometry(thick, wallH, span));
  const off = half + thick / 2;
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
    group.add(wall);
  }
  return group;
}
