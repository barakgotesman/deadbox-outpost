/** Mutable seeded RNG state (mulberry32). Deterministic: never use Math.random in the simulation. */
export interface Rng {
  s: number;
}

/**
 * Creates a seeded RNG.
 * @param seed Any integer; the same seed yields the same sequence.
 */
export function createRng(seed: number): Rng {
  return { s: seed >>> 0 };
}

/**
 * Advances the RNG and returns a float in [0, 1).
 * @param rng RNG state, mutated in place.
 */
export function nextFloat(rng: Rng): number {
  rng.s = (rng.s + 0x6d2b79f5) >>> 0;
  let t = rng.s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/**
 * Returns a float in [min, max).
 * @param rng RNG state, mutated in place.
 * @param min Inclusive lower bound.
 * @param max Exclusive upper bound.
 */
export function nextRange(rng: Rng, min: number, max: number): number {
  return min + (max - min) * nextFloat(rng);
}
