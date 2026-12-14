/** Plain 2D point on the XZ ground plane. */
export interface Vec2 {
  x: number;
  z: number;
}

/** Anything solid and circular: trees, rocks and barrels. */
export interface Circle {
  x: number;
  z: number;
  radius: number;
}

/**
 * Pushes a circle out of one solid circle (no arena clamp). Mutates `p`.
 * @param p Position to resolve (mutated).
 * @param radius Circle radius of the mover.
 * @param c The solid circle.
 */
export function pushOutOfCircle(p: Vec2, radius: number, c: Circle): void {
  const dx = p.x - c.x;
  const dz = p.z - c.z;
  const min = radius + c.radius;
  const d2 = dx * dx + dz * dz;
  if (d2 >= min * min) return;
  const d = Math.sqrt(d2);
  // When exactly centred, pick an arbitrary axis so we never divide by zero.
  p.x = c.x + (d > 1e-6 ? dx / d : 1) * min;
  p.z = c.z + (d > 1e-6 ? dz / d : 0) * min;
}

/**
 * Pushes a circle out of every obstacle it overlaps and clamps it inside the arena.
 * Mutates `p`. Obstacles are resolved sequentially, which is enough for sparse static circles.
 * @param p Position to resolve (mutated).
 * @param radius Circle radius of the mover.
 * @param obstacles Static obstacles.
 * @param arenaHalf Half side length of the square arena.
 */
export function resolveStatic(p: Vec2, radius: number, obstacles: readonly Circle[], arenaHalf: number): void {
  for (const o of obstacles) {
    const dx = p.x - o.x;
    const dz = p.z - o.z;
    const min = radius + o.radius;
    const d2 = dx * dx + dz * dz;
    if (d2 >= min * min) continue;
    const d = Math.sqrt(d2);
    // When exactly centred, pick an arbitrary axis so we never divide by zero.
    const nx = d > 1e-6 ? dx / d : 1;
    const nz = d > 1e-6 ? dz / d : 0;
    p.x = o.x + nx * min;
    p.z = o.z + nz * min;
  }
  const lim = arenaHalf - radius;
  p.x = Math.max(-lim, Math.min(lim, p.x));
  p.z = Math.max(-lim, Math.min(lim, p.z));
}

/**
 * Distance along a ray to a circle, or -1 on miss.
 * @param ox Ray origin x.
 * @param oz Ray origin z.
 * @param dx Ray direction x (unit length).
 * @param dz Ray direction z (unit length).
 * @param cx Circle centre x.
 * @param cz Circle centre z.
 * @param r Circle radius.
 * @returns Distance to the entry point, or -1 if the ray misses or points away.
 */
export function rayCircle(ox: number, oz: number, dx: number, dz: number, cx: number, cz: number, r: number): number {
  const fx = cx - ox;
  const fz = cz - oz;
  const proj = fx * dx + fz * dz;
  if (proj < 0) return -1;
  const perp2 = fx * fx + fz * fz - proj * proj;
  const r2 = r * r;
  if (perp2 > r2) return -1;
  return Math.max(0, proj - Math.sqrt(r2 - perp2));
}
