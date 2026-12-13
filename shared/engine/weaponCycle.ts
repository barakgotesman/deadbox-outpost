import type { WeaponId } from '../config/game';

/**
 * Finds the next or previous unlocked weapon in slot order, wrapping around (used by swipe-to-switch).
 * @param order All weapons in slot order.
 * @param unlocked Weapons the player owns.
 * @param current Currently equipped weapon.
 * @param direction +1 for the next slot, -1 for the previous one.
 * @returns The weapon to equip; `current` if it is the only unlocked one.
 */
export function cycleWeapon(
  order: readonly WeaponId[],
  unlocked: readonly WeaponId[],
  current: WeaponId,
  direction: 1 | -1,
): WeaponId {
  const start = order.indexOf(current);
  for (let step = 1; step <= order.length; step++) {
    const candidate = order[(start + direction * step + order.length * step) % order.length];
    if (unlocked.includes(candidate)) return candidate;
  }
  return current;
}
