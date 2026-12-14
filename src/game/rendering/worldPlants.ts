import {
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  MeshLambertMaterial,
} from 'three';
import { ARENA_HALF_SIZE, MAP } from '../../../shared/config/game';
import { ARENA, OBSTACLES } from '../../../shared/engine/arena';
import { createRng, nextFloat, nextRange } from '../../../shared/engine/rng';
import type { Disposables } from './disposables';
import { makeInstanced, mergeColored, solidColor } from './staticInstances';
import { addWind, roughen, tintByFacing, valueNoise } from './terrainShading';

/** A tree to draw: where it stands and a 0..1 variant that picks its kind, size and tint. */
interface TreeSpot {
  x: number;
  z: number;
  v: number;
}

/** Kinds of tree, chosen by variant: tall pines, round broadleaf trees and the odd autumn one for colour. */
type TreeKind = 'pine' | 'broad' | 'autumn';

const BARK = new Color(0x6b4a2b);

/**
 * Fractional part of a number: a cheap way to get several independent-looking values out of one variant.
 * @param n Any number.
 */
function frac(n: number): number {
  return n - Math.floor(n);
}

/**
 * Picks a tree's kind from its variant.
 * @param v Variant 0..1.
 */
function kindOf(v: number): TreeKind {
  return v < 0.42 ? 'pine' : v < 0.93 ? 'broad' : 'autumn';
}

/**
 * Builds the merged geometry of one kind of tree: trunk and crown in a single mesh, crown faces painted by how they face
 * the sun.
 * @param kind Tree kind.
 */
function treeGeometry(kind: TreeKind): BufferGeometry {
  const trunk = solidColor(new CylinderGeometry(0.2, 0.3, 1.8, 6).translate(0, 0.9, 0), BARK);
  if (kind === 'pine') {
    const top = new Color(0x7ab648);
    const side = new Color(0x2d6a2b);
    const under = new Color(0x143a1b);
    // Radius, height and base height of each cone layer, widest at the bottom.
    const layers: readonly (readonly [number, number, number])[] = [
      [1.55, 2.5, 1.4],
      [1.25, 2.2, 2.6],
      [0.95, 2.0, 3.8],
      [0.6, 1.8, 5.0],
    ];
    return mergeColored([trunk, ...layers.map(([r, h, y]) => tintByFacing(new ConeGeometry(r, h, 7).translate(0, h / 2 + y, 0), top, side, under))]);
  }
  const palette =
    kind === 'broad'
      ? { top: new Color(0xa6cc4e), side: new Color(0x3f8f2e), under: new Color(0x1c4a20) }
      : { top: new Color(0xf0c040), side: new Color(0xc2692a), under: new Color(0x6a2e1a) };
  // Crown lumps: x, y, z, horizontal radius, vertical radius. One big lump, two flanking ones and a top knob.
  const lumps: readonly (readonly [number, number, number, number, number])[] = [
    [0, 2.9, 0, 1.6, 1.25],
    [0.95, 2.3, 0.35, 1.1, 0.95],
    [-0.85, 2.45, -0.5, 1.05, 0.95],
    [0.15, 3.75, -0.1, 0.95, 0.8],
  ];
  return mergeColored([
    trunk,
    ...lumps.map(([x, y, z, rh, rv], i) =>
      tintByFacing(roughen(new IcosahedronGeometry(1, 0), 0.18, i + 5).scale(rh, rv, rh).translate(x, y, z), palette.top, palette.side, palette.under),
    ),
  ]);
}

/**
 * Builds the blades of a grass tuft: seven thin triangles fanned around a point, dark at the root and light at the tip.
 * Each blade is drawn from both sides, so the tuft is lit like the ground instead of turning dark from behind.
 */
function tuftGeometry(): BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const normals: number[] = [];
  const root = [0.05, 0.2, 0.04];
  const tip = [0.32, 0.64, 0.14];
  const blades = 7;
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2 + (i % 2) * 0.4;
    const height = 0.34 + (i % 3) * 0.1;
    const lean = 0.18 + (i % 2) * 0.1;
    const bx = Math.cos(a) * 0.06;
    const bz = Math.sin(a) * 0.06;
    const tx = bx + Math.cos(a) * lean;
    const tz = bz + Math.sin(a) * lean;
    const px = -Math.sin(a) * 0.05;
    const pz = Math.cos(a) * 0.05;
    const left = [bx - px, 0, bz - pz];
    const right = [bx + px, 0, bz + pz];
    const top = [tx, height, tz];
    for (const tri of [
      [left, right, top],
      [right, left, top],
    ]) {
      for (const v of tri) {
        positions.push(v[0], v[1], v[2]);
        normals.push(0, 1, 0);
        const c = v[1] > 0 ? tip : root;
        colors.push(c[0], c[1], c[2]);
      }
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geo;
}

/**
 * Builds the plants of the world: trees (pine, broadleaf and autumn) in the field and in the forest beyond the rocks,
 * bushes, grass tufts, flowers and pebbles. Everything sways in the wind except the pebbles. Visuals only; the trunks
 * that block movement come from `OBSTACLES`.
 * @param d Disposal registry.
 * @returns A group to add to the scene.
 */
export function buildPlants(d: Disposables): Group {
  const group = new Group();
  const half = ARENA_HALF_SIZE;
  const color = new Color();

  // --- Trees. Those near the arena cast sun shadows; the distant forest is too far to matter and skips the shadow pass. ---
  const inner: TreeSpot[] = ARENA.obstacles.filter((o) => o.kind === 'tree').map((o) => ({ x: o.x, z: o.z, v: o.variant }));
  const outer: TreeSpot[] = ARENA.outerTrees.map((o) => ({ x: o.x, z: o.z, v: o.variant }));
  const trees = [...inner.map((t) => ({ ...t, cast: true })), ...outer.map((t) => ({ ...t, cast: Math.max(Math.abs(t.x), Math.abs(t.z)) < half + 14 }))];
  const treeMat = d.track(new MeshLambertMaterial({ color: 0xffffff, flatShading: true, vertexColors: true }));
  addWind(treeMat, 0.045);
  for (const kind of ['pine', 'broad', 'autumn'] as const) {
    for (const cast of [true, false]) {
      const mine = trees.filter((t) => kindOf(t.v) === kind && t.cast === cast);
      if (mine.length === 0) continue;
      group.add(
        makeInstanced(
          d,
          treeGeometry(kind),
          treeMat,
          mine.length,
          (i, o) => {
            const t = mine[i];
            const s = 0.85 + frac(t.v * 37.7) * 0.55;
            o.position.set(t.x, 0, t.z);
            o.rotation.y = t.v * 20;
            o.scale.set(s, s * (0.9 + frac(t.v * 11.3) * 0.25), s);
            // Brightness and a slight warm or cool lean, so a stand of trees is not one flat green.
            const br = 0.8 + frac(t.v * 91.3) * 0.38;
            const lean = (frac(t.v * 53.1) - 0.5) * 0.22;
            return color.setRGB(br * (1 + lean), br, br * (1 - lean));
          },
          cast,
        ),
      );
    }
  }

  // --- Bushes: three lumps each. ---
  const bushes = ARENA.decor.filter((o) => o.kind === 'bush');
  const bushTop = new Color(0x8cc04a);
  const bushSide = new Color(0x3a8a2e);
  const bushUnder = new Color(0x1b4a1f);
  const bushGeo = mergeColored(
    ([[0, 0.4, 0, 0.6], [0.5, 0.3, 0.2, 0.42], [-0.4, 0.32, -0.3, 0.45]] as const).map(([x, y, z, r], i) =>
      tintByFacing(roughen(new IcosahedronGeometry(1, 0), 0.16, i + 20).scale(r, r * 0.8, r).translate(x, y, z), bushTop, bushSide, bushUnder),
    ),
  );
  const bushMat = d.track(new MeshLambertMaterial({ color: 0xffffff, flatShading: true, vertexColors: true }));
  addWind(bushMat, 0.08, 1.9);
  group.add(
    makeInstanced(d, bushGeo, bushMat, bushes.length, (i, o) => {
      const b = bushes[i];
      const s = 0.8 + b.variant * 0.9;
      o.position.set(b.x, 0, b.z);
      o.scale.set(s * 1.1, s, s * 1.1);
      o.rotation.y = b.variant * 10;
      const br = 0.8 + frac(b.variant * 29.1) * 0.4;
      return color.setRGB(br, br * (0.95 + b.variant * 0.15), br * 0.9);
    }),
  );

  // --- Grass tufts: thousands of tiny blade fans, thicker in some areas than in others, and ringed around every rock. ---
  const rng = createRng((MAP.seed ^ 0x7a17) >>> 0);
  const tufts: { x: number; z: number; s: number; tone: number }[] = [];
  /**
   * Adds a tuft if the spot is inside the arena and clear of every obstacle.
   * @param x World x.
   * @param z World z.
   */
  const tryTuft = (x: number, z: number): void => {
    if (Math.abs(x) > half - 0.6 || Math.abs(z) > half - 0.6) return;
    if (OBSTACLES.some((o) => Math.hypot(x - o.x, z - o.z) < o.radius + 0.25)) return;
    tufts.push({ x, z, s: nextRange(rng, 0.8, 1.6), tone: nextFloat(rng) });
  };
  for (let i = 0; i < 4200; i++) {
    const x = nextRange(rng, -half, half);
    const z = nextRange(rng, -half, half);
    // Clumpy: tufts only grow where a slow noise field is high, and a bit more where it is higher still.
    const n = valueNoise(x / 4.5, z / 4.5);
    if (n < 0.34 || (n < 0.5 && nextFloat(rng) < 0.5)) continue;
    tryTuft(x, z);
  }
  for (const o of OBSTACLES) {
    if (o.kind !== 'rock') continue;
    const count = Math.round(o.radius * 5);
    for (let i = 0; i < count; i++) {
      const a = nextRange(rng, 0, Math.PI * 2);
      const r = o.radius + nextRange(rng, 0.3, 1.1);
      tryTuft(o.x + Math.cos(a) * r, o.z + Math.sin(a) * r);
    }
  }
  const tuftMat = d.track(new MeshLambertMaterial({ color: 0xffffff, vertexColors: true }));
  addWind(tuftMat, 0.4, 2.2);
  const tuftMesh = makeInstanced(
    d,
    tuftGeometry(),
    tuftMat,
    tufts.length,
    (i, o) => {
      const t = tufts[i];
      o.position.set(t.x, 0, t.z);
      o.rotation.y = t.tone * 40;
      o.scale.set(t.s, t.s * (0.8 + t.tone * 0.5), t.s);
      const br = 0.75 + t.tone * 0.5;
      // A few tufts are dry and yellow.
      return t.tone > 0.9 ? color.setRGB(br * 1.7, br * 1.25, br * 0.5) : color.setRGB(br, br * 1.02, br * 0.9);
    },
    false,
  );
  group.add(tuftMesh);

  // --- Flowers grow in clumps; small cubes on a thin sway. ---
  const flowers = ARENA.decor.filter((o) => o.kind === 'flower');
  const petals = [0xffffff, 0xffe14a, 0xff7ab0, 0xb08cff];
  const flowerMat = d.track(new MeshLambertMaterial({ color: 0xffffff }));
  addWind(flowerMat, 0.3, 2.1);
  const flowerMesh = makeInstanced(
    d,
    new BoxGeometry(0.16, 0.16, 0.16).translate(0, 0.2, 0),
    flowerMat,
    flowers.length,
    (i, o) => {
      const f = flowers[i];
      o.position.set(f.x, 0.05, f.z);
      o.rotation.y = f.variant * 6;
      return color.set(petals[Math.floor(f.variant * petals.length) % petals.length]);
    },
    false,
  );
  group.add(flowerMesh);

  // --- Pebbles. ---
  const pebbles = ARENA.decor.filter((o) => o.kind === 'pebble');
  const pebbleMat = d.track(new MeshLambertMaterial({ color: 0xffffff, flatShading: true }));
  const pebbleMesh = makeInstanced(
    d,
    new DodecahedronGeometry(0.22, 0),
    pebbleMat,
    pebbles.length,
    (i, o) => {
      const p = pebbles[i];
      o.position.set(p.x, 0.1, p.z);
      o.scale.set(1 + p.variant, 0.6, 1 + p.variant * 0.6);
      o.rotation.y = p.variant * 8;
      return color.setHSL(0.1, 0.05, 0.4 + p.variant * 0.2);
    },
    false,
  );
  group.add(pebbleMesh);

  return group;
}
