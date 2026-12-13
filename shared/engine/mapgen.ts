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

/** Everything the arena consists of. Collision uses `obstacles` only. */
export interface MapData {
  readonly obstacles: readonly ObstacleDef[];
  readonly decor: readonly DecorDef[];
  readonly patches: readonly PatchDef[];
  readonly outerTrees: readonly OuterTreeDef[];
}

/**
 * Generates the arena deterministically from `MAP.seed`: the same seed always gives the same layout,
 * so server and clients agree on collision shapes without sending them.
 * @param rng Seeded RNG (mutated).
 */
function build(rng: Rng): MapData {
  const half = ARENA_HALF_SIZE;
  const obstacles: ObstacleDef[] = [];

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
      obstacles.push({ x, z, radius: r, kind, variant: nextFloat(rng) });
      return true;
    }
    return false;
  };

  // Big rocks first: they are the hardest to fit.
  for (let i = 0; i < MAP.rocks; i++) place('rock', nextRange(rng, MAP.rockRadiusMin, MAP.rockRadiusMax));
  for (let i = 0; i < MAP.trees; i++) place('tree', MAP.treeRadius);

  /**
   * True when a point keeps `margin` meters away from every obstacle edge.
   * @param x World x.
   * @param z World z.
   * @param margin Required clearance.
   */
  const clearOfObstacles = (x: number, z: number, margin: number): boolean =>
    !obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.radius + margin);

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

  // Forest band beyond the cliff walls: pure backdrop that gives the map depth.
  const outerTrees: OuterTreeDef[] = [];
  while (outerTrees.length < MAP.outerTrees) {
    const x = nextRange(rng, -half - 22, half + 22);
    const z = nextRange(rng, -half - 22, half + 22);
    if (Math.abs(x) < half + 4 && Math.abs(z) < half + 4) continue;
    outerTrees.push({ x, z, variant: nextFloat(rng) });
  }

  return { obstacles, decor, patches, outerTrees };
}

/**
 * Generates the arena for a seed.
 * @param seed Map seed.
 * @returns Deterministic map data.
 */
export function generateMap(seed: number): MapData {
  return build(createRng(seed));
}
