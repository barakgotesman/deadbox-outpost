import { PING, PING_KINDS, type PingKind } from '../../../shared/config/ping';

/**
 * Which type the pointer is pointing at on the ping wheel. The wedges are equal and start at the top (clockwise:
 * "here" at the top, "danger" at the lower right, "help" at the lower left).
 * @param dx Pointer offset from the wheel centre, px (right is positive).
 * @param dy Pointer offset from the wheel centre, px (down is positive).
 * @returns The chosen kind, or null while the pointer is still near the centre (cancel).
 */
export function wheelChoice(dx: number, dy: number): PingKind | null {
  if (Math.hypot(dx, dy) < PING.wheelDeadzone) return null;
  // Clockwise angle from straight up, in 0..360.
  const deg = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
  const wedge = 360 / PING_KINDS.length;
  // The first wedge is centred on the top, so shift by half a wedge.
  return PING_KINDS[Math.floor(((deg + wedge / 2) % 360) / wedge)];
}

/**
 * Opacity of a ping at an age: fully visible, then fading over its last second.
 * @param age Seconds since it was placed.
 * @returns Opacity 0..1 (0 once it has expired).
 */
export function pingAlpha(age: number): number {
  if (age < 0 || age >= PING.lifeSec) return 0;
  const left = PING.lifeSec - age;
  return left >= PING.fadeSec ? 1 : left / PING.fadeSec;
}

/**
 * Pulse of the ring around a ping: it swells and fades again and again, so the spot catches the eye.
 * @param age Seconds since it was placed.
 * @returns Ring scale 1..1.8 and its opacity 0..1.
 */
export function ringPulse(age: number): { scale: number; opacity: number } {
  const t = (age * 1.4) % 1;
  return { scale: 1 + 0.8 * t, opacity: 1 - t };
}
