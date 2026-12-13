/** One frame's worth of touch input in world-space terms (screen right = +X, screen up = -Z). */
export interface TouchReading {
  /** Movement axes in [-1, 1]. */
  moveX: number;
  moveZ: number;
  /** Unit manual-aim direction (valid only while `aiming`). */
  aimDirX: number;
  aimDirZ: number;
  /** True while the aim stick is dragged past its deadzone: manual aim overrides auto-aim. */
  aiming: boolean;
}
