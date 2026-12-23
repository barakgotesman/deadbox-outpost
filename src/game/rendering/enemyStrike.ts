import { ENEMY_STRIKE } from '../../../shared/config/render';

/** The joints a strike overrides; `Pose` satisfies this. */
export interface StrikePose {
  lean: number;
  armL: number;
  armR: number;
}

/**
 * Blends an enemy's walk pose toward a melee strike and returns how far to lunge. Just before the next hit the
 * arms rise and the body draws back (only when a player is close); when the hit lands the arms and body snap
 * forward, then ease back to the walk. Writes into `pose` and allocates nothing.
 * @param pose Walk pose to modify.
 * @param cooldownLength The enemy's full attack cooldown (s).
 * @param remaining Cooldown left until its next hit (s); 0 means it can hit now.
 * @param near True when a player is close enough that a wind-up means something.
 * @returns Forward lunge in metres (negative while drawing back); 0 when not striking.
 */
export function applyStrike(pose: StrikePose, cooldownLength: number, remaining: number, near: boolean): number {
  const s = ENEMY_STRIKE;
  const since = cooldownLength - remaining;
  if (since >= 0 && since < s.recoverSeconds) {
    // Ease-out: the impact pose is strongest the instant the hit lands, then fades quickly.
    const k = 1 - since / s.recoverSeconds;
    return blend(pose, s.impact, k * k);
  }
  if (near && remaining > 0 && remaining < s.windupSeconds) {
    // Ramps in as the next hit gets closer.
    const k = 1 - remaining / s.windupSeconds;
    return blend(pose, s.windup, k * k);
  }
  return 0;
}

/**
 * Moves the pose toward a target strike pose by a weight.
 * @param pose Pose to change.
 * @param target Target arm pitch, lean and lunge.
 * @param w Weight 0..1 (0 = untouched walk pose).
 * @returns The lunge for this weight.
 */
function blend(pose: StrikePose, target: { readonly arms: number; readonly lean: number; readonly lunge: number }, w: number): number {
  pose.armL += (target.arms - pose.armL) * w;
  pose.armR += (target.arms - pose.armR) * w;
  pose.lean += (target.lean - pose.lean) * w;
  return target.lunge * w;
}
