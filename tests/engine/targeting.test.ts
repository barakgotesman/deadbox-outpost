import { describe, expect, it } from 'vitest';
import { nearestTarget } from '../../shared/engine/targeting';

describe('nearestTarget', () => {
  const a = { x: 5, z: 0, hp: 1 };
  const b = { x: 2, z: 1, hp: 1 };
  const dead = { x: 1, z: 0, hp: 0 };

  it('picks the closest living target in range', () => {
    expect(nearestTarget([a, b, dead], 0, 0, 10)).toBe(b);
  });

  it('ignores targets out of range', () => {
    expect(nearestTarget([a], 0, 0, 4)).toBeNull();
  });

  it('returns null when there are no targets', () => {
    expect(nearestTarget([], 0, 0, 10)).toBeNull();
  });

  it('keeps the earlier entry on ties', () => {
    const t1 = { x: 3, z: 0, hp: 1 };
    const t2 = { x: -3, z: 0, hp: 1 };
    expect(nearestTarget([t1, t2], 0, 0, 10)).toBe(t1);
  });
});
