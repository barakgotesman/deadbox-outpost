import { ARENA_HALF_SIZE, BARRELS } from '../config/game';
import { OBSTACLES } from './arena';
import { nextRange, type Rng } from './rng';

/** A point on the ground plane. */
export interface Spot {
  x: number;
  z: number;
}

/**
 * Picks a spot for a barrel: inside the arena, clear of trees, rocks and other barrels, and within
 * a distance band from the player. Gives up after a fixed number of tries.
 * @param rng Seeded RNG (advances).
 * @param existing Barrels already placed.
 * @param px Player x.
 * @param pz Player z.
 * @param minDist Smallest allowed distance from the player.
 * @param maxDist Largest allowed distance from the player.
 * @returns A valid spot, or null if none was found.
 */
export function findBarrelSpot(
  rng: Rng,
  existing: readonly Spot[],
  px: number,
  pz: number,
  minDist: number,
  maxDist: number,
): Spot | null {
  const lim = ARENA_HALF_SIZE - BARRELS.edgeClearance;
  for (let attempt = 0; attempt < BARRELS.attempts; attempt++) {
    const x = nextRange(rng, -lim, lim);
    const z = nextRange(rng, -lim, lim);
    const d = Math.hypot(x - px, z - pz);
    if (d < minDist || d > maxDist) continue;
    if (OBSTACLES.some((o) => Math.hypot(x - o.x, z - o.z) < o.radius + BARRELS.radius + BARRELS.edgeClearance * 0.5)) continue;
    if (existing.some((b) => Math.hypot(x - b.x, z - b.z) < BARRELS.minSpacing)) continue;
    return { x, z };
  }
  return null;
}
