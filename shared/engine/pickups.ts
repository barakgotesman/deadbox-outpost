import { PICKUPS } from '../config/game';

/**
 * Seconds until the next health-box spawn check at a given run time. It shrinks linearly from
 * `intervalStart` to `intervalEnd` over `intervalRampSeconds`: later in a run the horde hits harder,
 * so boxes arrive more often.
 * @param time Run time in seconds.
 * @param jitter Value in [0, 1) (an RNG draw) that spreads the result by +/- `intervalJitter`.
 */
export function pickupInterval(time: number, jitter: number): number {
  const t = Math.max(0, Math.min(1, time / PICKUPS.intervalRampSeconds));
  const base = PICKUPS.intervalStart + (PICKUPS.intervalEnd - PICKUPS.intervalStart) * t;
  return base * (1 + (jitter * 2 - 1) * PICKUPS.intervalJitter);
}

/**
 * Fraction of a box's life that has passed, for fade-in and blink effects.
 * @param life Seconds of life remaining.
 * @returns 0 for a fresh box, 1 at the moment it vanishes.
 */
export function pickupAge(life: number): number {
  return Math.max(0, Math.min(1, 1 - life / PICKUPS.lifetime));
}
