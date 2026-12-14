import { describe, expect, it } from 'vitest';
import { WEAPONS } from '../../shared/config/game';
import { muzzlePosition, resolveAim } from '../../shared/engine/aim';

const pistol = WEAPONS.pistol;

describe('muzzlePosition', () => {
  it('puts the barrel in front of and to the right of the player', () => {
    // Facing +Z: forward is +Z, the character's right hand is +X.
    const m = muzzlePosition(0, 0, 0, 1, pistol.muzzle, { x: 0, z: 0 });
    expect(m.z).toBeCloseTo(pistol.muzzle.forward);
    expect(m.x).toBeCloseTo(pistol.muzzle.side);
  });
});

describe('resolveAim', () => {
  it('reaches the full weapon range when nothing is in the way', () => {
    const a = resolveAim(0, 0, 0, 10, pistol, []);
    expect(a.blocked).toBe(false);
    expect(a.reach).toBe(pistol.range);
    expect(a.dirZ).toBeGreaterThan(0.99);
  });

  it('cuts the shot short at a wall in the line of fire, even when the cursor is behind it', () => {
    const wall = { x: 0, z: 8, radius: 1.5 };
    const a = resolveAim(0, 0, 0, 20, pistol, [wall]);
    expect(a.blocked).toBe(true);
    expect(a.reach).toBeLessThan(8);
    expect(a.reach).toBeGreaterThan(5);
  });

  it('ignores a wall that is off to the side of the line of fire', () => {
    const wall = { x: 6, z: 8, radius: 1 };
    expect(resolveAim(0, 0, 0, 20, pistol, [wall]).blocked).toBe(false);
  });

  it('also stops at extra blockers such as barrels', () => {
    const barrel = { x: 0, z: 6, radius: 0.6 };
    const a = resolveAim(0, 0, 0, 20, pistol, [], [barrel]);
    expect(a.blocked).toBe(true);
    expect(a.reach).toBeLessThan(6);
  });

  it('stays well defined with the cursor on the player', () => {
    const a = resolveAim(3, 3, 3, 3, pistol, []);
    expect(Number.isFinite(a.dirX)).toBe(true);
    expect(Number.isFinite(a.reach)).toBe(true);
    expect(Math.hypot(a.dirX, a.dirZ)).toBeCloseTo(1);
  });
});
