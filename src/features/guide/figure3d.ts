/** A point or direction in 3D. */
export type Vec3 = readonly [number, number, number];

/** A box placed in the world: its centre, its three local axes (unit vectors) and its size along each axis. */
export interface PosedBox {
  center: Vec3;
  axes: readonly [Vec3, Vec3, Vec3];
  size: Vec3;
  /** Colour as 0xRRGGBB. */
  color: number;
}

/** Camera for a figure: an orthographic view from `yaw` around the vertical axis, looking down by `pitch`. */
export interface FigureView {
  /** Radians. Positive moves the camera toward +X (the figure's side facing +X). */
  yaw: number;
  /** Radians the camera is raised above the horizon. */
  pitch: number;
}

/** One visible, shaded face ready to draw as an SVG polygon (y grows downward). */
export interface DrawFace {
  points: readonly (readonly [number, number])[];
  fill: string;
}

/** Faces back-to-front plus their bounding box, for sizing the SVG viewBox. */
export interface Figure {
  faces: DrawFace[];
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
}

/**
 * Vector sum.
 * @param a First vector.
 * @param b Second vector.
 * @returns a + b.
 */
export function add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

/**
 * Vector scaled by a number.
 * @param a Vector.
 * @param s Factor.
 * @returns a * s.
 */
function scale(a: Vec3, s: number): Vec3 {
  return [a[0] * s, a[1] * s, a[2] * s];
}

/**
 * Scales a vector to length 1.
 * @param v Vector.
 * @returns Unit vector (the input if it has no length).
 */
function normalize(v: Vec3): Vec3 {
  const l = Math.hypot(v[0], v[1], v[2]);
  return l > 0 ? [v[0] / l, v[1] / l, v[2] / l] : v;
}

/** Direction toward the light in view space: from the upper left, a little toward the camera. */
const LIGHT: Vec3 = normalize([-0.45, 0.8, 0.55]);

/**
 * Rotates a vector about the X axis (three.js convention).
 * @param v Vector.
 * @param a Angle in radians.
 * @returns Rotated vector.
 */
export function rotX(v: Vec3, a: number): Vec3 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c];
}

/**
 * Rotates a vector about the Z axis (three.js convention).
 * @param v Vector.
 * @param a Angle in radians.
 * @returns Rotated vector.
 */
export function rotZ(v: Vec3, a: number): Vec3 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]];
}

/**
 * Moves a world-space vector into view space: the camera looks along -Z, with +Y up on screen.
 * Pure rotation, so it works for both points and directions.
 * @param v World vector.
 * @param view Camera.
 * @returns View-space vector (larger Z is nearer the camera).
 */
export function toView(v: Vec3, view: FigureView): Vec3 {
  // Yaw brings the camera's horizontal direction onto +Z; pitch then tilts it down onto the figure.
  const c = Math.cos(view.yaw);
  const s = Math.sin(view.yaw);
  const x1 = v[0] * c - v[2] * s;
  const z1 = v[0] * s + v[2] * c;
  const cp = Math.cos(view.pitch);
  const sp = Math.sin(view.pitch);
  return [x1, v[1] * cp - z1 * sp, v[1] * sp + z1 * cp];
}

/**
 * Formats a shaded colour as CSS.
 * @param color 0xRRGGBB base colour.
 * @param light Brightness multiplier (1 = unchanged).
 * @returns `rgb(r, g, b)` string.
 */
function shade(color: number, light: number): string {
  /**
   * One lit colour channel.
   * @param shift Bit shift selecting red (16), green (8) or blue (0).
   */
  const ch = (shift: number): number => Math.max(0, Math.min(255, Math.round(((color >> shift) & 255) * light)));
  return `rgb(${ch(16)}, ${ch(8)}, ${ch(0)})`;
}

/** Corner signs of a face, in drawing order. */
const QUAD: readonly (readonly [number, number])[] = [
  [1, 1],
  [-1, 1],
  [-1, -1],
  [1, -1],
];

/**
 * Projects posed boxes into shaded 2D faces with the painter's algorithm: hidden faces are dropped,
 * the rest are sorted far to near. Good enough for chunky block figures, and needs no WebGL, so the
 * guide pages can show the game's own models as plain SVG.
 * @param boxes Boxes in world space (y up).
 * @param view Camera.
 * @returns Faces ready to draw, and their bounds.
 */
export function projectBoxes(boxes: readonly PosedBox[], view: FigureView): Figure {
  const drawn: { depth: number; face: DrawFace }[] = [];
  for (const box of boxes) {
    for (let axis = 0; axis < 3; axis++) {
      for (const sign of [1, -1]) {
        const normal = toView(scale(box.axes[axis], sign), view);
        // Faces turned away from the camera are hidden by the box itself.
        if (normal[2] <= 1e-6) continue;
        const j = (axis + 1) % 3;
        const k = (axis + 2) % 3;
        const centre = add(box.center, scale(box.axes[axis], (sign * box.size[axis]) / 2));
        const corners = QUAD.map(([a, b]) =>
          toView(add(add(centre, scale(box.axes[j], (a * box.size[j]) / 2)), scale(box.axes[k], (b * box.size[k]) / 2)), view),
        );
        const lit = Math.max(0, normal[0] * LIGHT[0] + normal[1] * LIGHT[1] + normal[2] * LIGHT[2]);
        drawn.push({
          depth: corners.reduce((sum, c) => sum + c[2], 0) / 4,
          // Y is flipped: SVG grows downward, the view grows upward.
          face: { points: corners.map((c) => [c[0], -c[1]] as const), fill: shade(box.color, 0.52 + 0.58 * lit) },
        });
      }
    }
  }
  if (drawn.length === 0) return { faces: [], bounds: { minX: 0, minY: 0, maxX: 1, maxY: 1 } };
  drawn.sort((a, b) => a.depth - b.depth);
  const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const { face } of drawn) {
    for (const [x, y] of face.points) {
      bounds.minX = Math.min(bounds.minX, x);
      bounds.maxX = Math.max(bounds.maxX, x);
      bounds.minY = Math.min(bounds.minY, y);
      bounds.maxY = Math.max(bounds.maxY, y);
    }
  }
  return { faces: drawn.map((d) => d.face), bounds };
}
