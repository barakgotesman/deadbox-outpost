import { ARENA_HALF_SIZE, MAP, type ObstacleDef } from '../config/game';
import { createRng, nextFloat, nextRange, type Rng } from './rng';

/** Non-colliding scenery scattered over the arena. */
export interface DecorDef {
  readonly kind: 'bush' | 'flower' | 'pebble';
  readonly x: number;
  readonly z: number;
  readonly variant: number;
}

/** Flat ground patch drawn under everything (visual only). */
export interface PatchDef {
  readonly kind: 'dirt' | 'gravel';
  readonly x: number;
  readonly z: number;
  readonly rx: number;
  readonly rz: number;
  readonly rotation: number;
}

/** Decorative tree outside the walls. */
export interface OuterTreeDef {
  readonly x: number;
  readonly z: number;
  readonly variant: number;
}

/** Everything the arena consists of. Collision uses `obstacles` and `outcrops`. */
export interface MapData {
  readonly obstacles: readonly ObstacleDef[];
  /** Rock masses along the arena edge; collision circles whose centres lie on or outside the edge. */
  readonly outcrops: readonly ObstacleDef[];
  readonly decor: readonly DecorDef[];
  readonly patches: readonly PatchDef[];
  readonly outerTrees: readonly OuterTreeDef[];
}

/** Mixed into the map seed so the outcrops have a random stream of their own and never shift the rest of the layout. */
const OUTCROP_SALT = 0x5bd1e995;

/**
 * Generates the rocky border: a row of outcrops along each edge (random size, spacing and how far each reaches in) and a
 * big one in every corner. Deterministic per seed. The inner edge of the border is therefore irregular, with bays between
 * the outcrops, while the clamp at `ARENA_HALF_SIZE` still keeps everything inside the same square.
 * @param seed Map seed.
 * @returns The outcrop collision circles.
 */
function buildOutcrops(seed: number): ObstacleDef[] {
  const rng = createRng((seed ^ OUTCROP_SALT) >>> 0);
  const half = ARENA_HALF_SIZE;
  const c = MAP.outcrops;
  const out: ObstacleDef[] = [];
  // Each edge: outward normal (nx, nz) and the direction along it (tx, tz).
  const edges = [
    { nx: 1, nz: 0, tx: 0, tz: 1 },
    { nx: -1, nz: 0, tx: 0, tz: -1 },
    { nx: 0, nz: 1, tx: -1, tz: 0 },
    { nx: 0, nz: -1, tx: 1, tz: 0 },
  ];
  for (const e of edges) {
    // Start a little in from the corner: the corner outcrop covers the last stretch.
    let s = -half + c.cornerRadius + nextRange(rng, 0, 3);
    const end = half - c.cornerRadius;
    while (s < end) {
      const radius = nextRange(rng, c.radiusMin, c.radiusMax);
      const reach = nextRange(rng, c.reachMin, c.reachMax);
      // The circle's edge reaches `reach` metres past the arena edge line, into the arena.
      const d = half + radius - reach;
      out.push({ x: e.nx * d + e.tx * s, z: e.nz * d + e.tz * s, radius, kind: 'rock', variant: nextFloat(rng) });
      s += radius * 2 + nextRange(rng, c.gapMin, c.gapMax);
    }
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const d = half + c.cornerRadius - c.cornerReach;
      out.push({ x: sx * d, z: sz * d, radius: c.cornerRadius, kind: 'rock', variant: nextFloat(rng) });
    }
  }
  return out;
}

/**
 * Generates the arena deterministically from `MAP.seed`: the same seed always gives the same layout,
 * so server and clients agree on collision shapes without sending them.
 * @param seed Map seed (also seeds the outcrops).
 * @param rng Seeded RNG (mutated).
 */
function build(seed: number, rng: Rng): MapData {
  const half = ARENA_HALF_SIZE;
  const obstacles: ObstacleDef[] = [];
  const outcrops = buildOutcrops(seed);

  /**
   * True when a point keeps `margin` meters away from every outcrop edge.
   * @param x World x.
   * @param z World z.
   * @param margin Required clearance.
   */
  const clearOfOutcrops = (x: number, z: number, margin: number): boolean =>
    !outcrops.some((o) => Math.hypot(o.x - x, o.z - z) < o.radius + margin);

  /**
   * Tries to place a circle that keeps clear of the spawn area and of other obstacles.
   * @param kind Obstacle kind.
   * @param r Radius.
   * @returns Whether it was placed.
   */
  const place = (kind: ObstacleDef['kind'], r: number): boolean => {
    for (let attempt = 0; attempt < 80; attempt++) {
      const lim = half - 3 - r;
      const x = nextRange(rng, -lim, lim);
      const z = nextRange(rng, -lim, lim);
      if (Math.hypot(x, z) < MAP.safeRadius + r) continue;
      if (obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.radius + r + MAP.spacing)) continue;
      if (!clearOfOutcrops(x, z, r + MAP.spacing)) continue;
      obstacles.push({ x, z, radius: r, kind, variant: nextFloat(rng) });
      return true;
    }
    return false;
  };

  // Big rocks first: they are the hardest to fit.
  for (let i = 0; i < MAP.rocks; i++) place('rock', nextRange(rng, MAP.rockRadiusMin, MAP.rockRadiusMax));
  for (let i = 0; i < MAP.trees; i++) place('tree', MAP.treeRadius);

  /**
   * True when a point keeps `margin` meters away from every obstacle and outcrop edge.
   * @param x World x.
   * @param z World z.
   * @param margin Required clearance.
   */
  const clearOfObstacles = (x: number, z: number, margin: number): boolean =>
    !obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.radius + margin) && clearOfOutcrops(x, z, margin);

  const decor: DecorDef[] = [];
  /**
   * Adds a decor item if it is inside the arena and clear of obstacles.
   * @param kind Decor kind.
   * @param x World x.
   * @param z World z.
   * @param margin Clearance from obstacles.
   */
  const scatter = (kind: DecorDef['kind'], x: number, z: number, margin: number): void => {
    if (Math.abs(x) > half - 1 || Math.abs(z) > half - 1 || !clearOfObstacles(x, z, margin)) return;
    decor.push({ kind, x, z, variant: nextFloat(rng) });
  };
  for (let i = 0; i < MAP.bushes; i++) {
    scatter('bush', nextRange(rng, -half, half), nextRange(rng, -half, half), 0.9);
  }
  for (let i = 0; i < MAP.pebbles; i++) {
    scatter('pebble', nextRange(rng, -half, half), nextRange(rng, -half, half), 0.4);
  }
  // Flowers grow in clumps, which reads as nature instead of noise.
  for (let c = 0; c < MAP.flowerClusters; c++) {
    const cx = nextRange(rng, -half + 4, half - 4);
    const cz = nextRange(rng, -half + 4, half - 4);
    for (let i = 0; i < MAP.flowersPerCluster; i++) {
      scatter('flower', cx + nextRange(rng, -3, 3), cz + nextRange(rng, -3, 3), 0.3);
    }
  }

  const patches: PatchDef[] = [];
  const total = MAP.dirtPatches + MAP.gravelPatches;
  for (let i = 0; i < total; i++) {
    const rx = nextRange(rng, 2.5, 7);
    patches.push({
      kind: i < MAP.dirtPatches ? 'dirt' : 'gravel',
      x: nextRange(rng, -half + 4, half - 4),
      z: nextRange(rng, -half + 4, half - 4),
      rx,
      rz: rx * nextRange(rng, 0.55, 1),
      rotation: nextRange(rng, 0, Math.PI),
    });
  }

  // Forest beyond the rock border: pure backdrop that gives the map depth. It starts where the rock band ends.
  const outerTrees: OuterTreeDef[] = [];
  const reach = half + MAP.forestDepth;
  while (outerTrees.length < MAP.outerTrees) {
    const x = nextRange(rng, -reach, reach);
    const z = nextRange(rng, -reach, reach);
    if (Math.abs(x) < half + MAP.rockBand && Math.abs(z) < half + MAP.rockBand) continue;
    outerTrees.push({ x, z, variant: nextFloat(rng) });
  }

  return { obstacles, outcrops, decor, patches, outerTrees };
}

/**
 * Generates the arena for a seed.
 * @param seed Map seed.
 * @returns Deterministic map data.
 */
export function generateMap(seed: number): MapData {
  return build(seed, createRng(seed));
}
