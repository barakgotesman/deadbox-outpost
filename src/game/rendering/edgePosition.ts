/** Distance (px) from the screen edge at which a marker sits. */
const EDGE_MARGIN = 30;
/** A teammate counts as on screen while their feet are this far (px) inside the edge. */
const VISIBLE_INSET = 18;

/** Where an off-screen target's marker goes. */
export interface EdgePosition {
  /** Marker centre, CSS px inside the view. */
  x: number;
  y: number;
  /** Direction from the view's centre toward the target, radians (0 = right, clockwise on screen). */
  angle: number;
}

/**
 * Places a marker on the border of the view for a target that is off screen.
 * @param sx Target screen x (px; may be outside the view).
 * @param sy Target screen y.
 * @param width View width (px).
 * @param height View height (px).
 * @returns The marker position, or null while the target is on screen.
 */
export function edgePosition(sx: number, sy: number, width: number, height: number): EdgePosition | null {
  if (sx >= VISIBLE_INSET && sx <= width - VISIBLE_INSET && sy >= VISIBLE_INSET && sy <= height - VISIBLE_INSET) return null;
  const cx = width / 2;
  const cy = height / 2;
  const dx = sx - cx;
  const dy = sy - cy;
  // Slide along the line from the centre to the target until it reaches the inset rectangle.
  const scaleX = Math.abs(dx) > 1e-6 ? (cx - EDGE_MARGIN) / Math.abs(dx) : Infinity;
  const scaleY = Math.abs(dy) > 1e-6 ? (cy - EDGE_MARGIN) / Math.abs(dy) : Infinity;
  const scale = Math.min(scaleX, scaleY);
  return { x: cx + dx * scale, y: cy + dy * scale, angle: Math.atan2(dy, dx) };
}
