import { CORPSES } from '../../../shared/config/combatFx';

/** Where a falling or lying body is: how far it has tipped over, how low it sits and how far it was thrown. */
export interface CorpsePose {
  /** Extra body tilt in radians (negative falls onto its back). */
  tilt: number;
  /** Metres to lower the body's pivot from standing height. */
  drop: number;
  /** Fraction (0..1) of the slide along the shot direction. */
  slide: number;
}

/** Total seconds a corpse stays in the scene. */
export const CORPSE_LIFE = CORPSES.fallSeconds + CORPSES.lieSeconds + CORPSES.sinkSeconds;

/**
 * Pose of a corpse at a given age: it tips over fast with an ease-out, lies still, then sinks into the ground.
 * @param age Seconds since the enemy died.
 * @param hipY Standing height of the rig's hip pivot (m).
 * @param out Pose to write (reused, never allocated).
 * @returns True while the corpse should still be drawn.
 */
export function corpsePose(age: number, hipY: number, out: CorpsePose): boolean {
  if (age < 0 || age >= CORPSE_LIFE) return false;
  const k = Math.min(1, age / CORPSES.fallSeconds);
  // Ease-out cubic: most of the fall happens right after the hit.
  const fall = 1 - (1 - k) * (1 - k) * (1 - k);
  out.tilt = CORPSES.tilt * fall;
  out.slide = fall;
  out.drop = Math.max(0, hipY - CORPSES.lyingHeight) * fall;
  const sinkStart = CORPSES.fallSeconds + CORPSES.lieSeconds;
  if (age > sinkStart) out.drop += ((age - sinkStart) / CORPSES.sinkSeconds) * (CORPSES.lyingHeight + 0.6);
  return true;
}
