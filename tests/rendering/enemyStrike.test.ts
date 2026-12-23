import { describe, expect, it } from 'vitest';
import { ENEMY_STRIKE } from '../../shared/config/render';
import { applyStrike, type StrikePose } from '../../src/game/rendering/enemyStrike';

const COOLDOWN = 0.8;

/**
 * A walk pose to modify.
 * @returns A fresh pose.
 */
function walk(): StrikePose {
  return { lean: 0.2, armL: -1.4, armR: -0.9 };
}

describe('enemy strike animation', () => {
  it('shows the full impact pose and a forward lunge the instant a hit lands', () => {
    const p = walk();
    const lunge = applyStrike(p, COOLDOWN, COOLDOWN, true);
    expect(lunge).toBeCloseTo(ENEMY_STRIKE.impact.lunge);
    expect(p.armL).toBeCloseTo(ENEMY_STRIKE.impact.arms);
    expect(p.armR).toBeCloseTo(ENEMY_STRIKE.impact.arms);
    expect(p.lean).toBeCloseTo(ENEMY_STRIKE.impact.lean);
  });

  it('eases back to the walk pose and stops lunging once the recovery has passed', () => {
    const mid = applyStrike(walk(), COOLDOWN, COOLDOWN - ENEMY_STRIKE.recoverSeconds / 2, true);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(ENEMY_STRIKE.impact.lunge);
    const p = walk();
    expect(applyStrike(p, COOLDOWN, COOLDOWN - ENEMY_STRIKE.recoverSeconds - 0.01, false)).toBe(0);
    expect(p).toEqual(walk());
  });

  it('raises the arms and draws back just before the next hit, only with a player close by', () => {
    const p = walk();
    const lunge = applyStrike(p, COOLDOWN, 0.02, true);
    expect(lunge).toBeLessThan(0);
    expect(p.armL).toBeLessThan(-1.4);
    expect(p.lean).toBeLessThan(0.2);
    const far = walk();
    expect(applyStrike(far, COOLDOWN, 0.02, false)).toBe(0);
    expect(far).toEqual(walk());
  });

  it('leaves an enemy that has not attacked (cooldown 0) in its walk', () => {
    const p = walk();
    expect(applyStrike(p, COOLDOWN, 0, true)).toBe(0);
    expect(p).toEqual(walk());
  });
});
