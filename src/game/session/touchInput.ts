import { AUTO_AIM } from '../../../shared/config/game';
import { TOUCH_UI } from '../../../shared/config/render';
import { nearestTarget } from '../../../shared/engine/targeting';
import type { InputSnapshot, Player, Zombie } from '../../../shared/state/types';
import type { TouchReading } from '../touch/touchReading';

/**
 * Turns touch-stick readings into an input snapshot: the move stick moves the player; the aim point
 * follows the manual aim stick when it is dragged, otherwise the nearest enemy in range (auto-aim and
 * auto-fire), otherwise the current facing.
 * @param t Current stick state.
 * @param base Input read from the renderer (only its weapon request is kept).
 * @param me The local player.
 * @param zombies Enemies to auto-aim at.
 */
export function applyTouchInput(t: TouchReading, base: InputSnapshot, me: Player, zombies: readonly Zombie[]): InputSnapshot {
  let aimX = me.x + me.dirX * TOUCH_UI.manualAimDistance;
  let aimZ = me.z + me.dirZ * TOUCH_UI.manualAimDistance;
  let fire = false;
  if (t.aiming) {
    aimX = me.x + t.aimDirX * TOUCH_UI.manualAimDistance;
    aimZ = me.z + t.aimDirZ * TOUCH_UI.manualAimDistance;
    fire = true;
  } else {
    const target = nearestTarget(zombies, me.x, me.z, AUTO_AIM.range);
    if (target) {
      aimX = target.x;
      aimZ = target.z;
      fire = true;
    }
  }
  return { moveX: t.moveX, moveZ: t.moveZ, aimX, aimZ, fire, selectWeapon: base.selectWeapon, build: base.build };
}
