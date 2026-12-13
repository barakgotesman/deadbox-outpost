import { describe, expect, it } from 'vitest';
import { cycleWeapon } from '../../shared/engine/weaponCycle';

const order = ['pistol', 'shotgun', 'smg', 'minigun'] as const;

describe('cycleWeapon', () => {
  it('moves to the next and previous unlocked weapon', () => {
    const owned = ['pistol', 'shotgun', 'smg'] as const;
    expect(cycleWeapon(order, owned, 'pistol', 1)).toBe('shotgun');
    expect(cycleWeapon(order, owned, 'shotgun', -1)).toBe('pistol');
  });

  it('skips locked weapons', () => {
    expect(cycleWeapon(order, ['pistol', 'minigun'], 'pistol', 1)).toBe('minigun');
    expect(cycleWeapon(order, ['pistol', 'minigun'], 'minigun', -1)).toBe('pistol');
  });

  it('wraps around both ways', () => {
    const owned = ['pistol', 'shotgun'] as const;
    expect(cycleWeapon(order, owned, 'shotgun', 1)).toBe('pistol');
    expect(cycleWeapon(order, owned, 'pistol', -1)).toBe('shotgun');
  });

  it('stays put when only one weapon is unlocked', () => {
    expect(cycleWeapon(order, ['pistol'], 'pistol', 1)).toBe('pistol');
    expect(cycleWeapon(order, ['pistol'], 'pistol', -1)).toBe('pistol');
  });
});
