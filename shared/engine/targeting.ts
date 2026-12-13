import type { Vec2 } from './collision';

/** Anything with a position and hit points that can be auto-targeted. */
export interface Targetable extends Vec2 {
  hp: number;
}

/**
 * Finds the closest living target within range (used by touch auto-aim).
 * Ties keep the earlier entry, so the choice is stable and deterministic.
 * @param targets Candidates.
 * @param x Shooter x.
 * @param z Shooter z.
 * @param range Maximum distance in meters.
 * @returns The nearest target, or null if none is in range.
 */
export function nearestTarget<T extends Targetable>(targets: readonly T[], x: number, z: number, range: number): T | null {
  let best: T | null = null;
  const maxD2 = range * range;
  let bestD2 = Infinity;
  for (const t of targets) {
    if (t.hp <= 0) continue;
    const d2 = (t.x - x) * (t.x - x) + (t.z - z) * (t.z - z);
    // Strict `<` keeps the earlier entry on ties.
    if (d2 <= maxD2 && d2 < bestD2) {
      bestD2 = d2;
      best = t;
    }
  }
  return best;
}
