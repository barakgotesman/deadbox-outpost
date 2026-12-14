import { SHADOW } from '../../../shared/config/render';

/** Where one soft ground shadow goes: its centre, its yaw and its size along each side. */
export interface ShadowPlacement {
  cx: number;
  cz: number;
  /** Rotation about the vertical axis; the shadow's long side points away from the sun. */
  yaw: number;
  /** Size across the sun direction (m). */
  sx: number;
  /** Size along the sun direction (m): the footprint plus the part thrown by the building's height. */
  sz: number;
}

/** Direction the sun's light travels along the ground (away from the sun), unit length. */
const AWAY = (() => {
  const l = Math.hypot(SHADOW.offsetX, SHADOW.offsetZ);
  return { x: -SHADOW.offsetX / l, z: -SHADOW.offsetZ / l };
})();
/** Ground length thrown per meter of height, from the sun's elevation (a low sun throws long shadows). */
const THROW = Math.hypot(SHADOW.offsetX, SHADOW.offsetZ) / SHADOW.offsetY;
/** Shadows are drawn shorter than the geometry says: they are soft, and a full-length one looks like a black blade. */
const SOFTEN = 0.85;

/**
 * Works out where a building's soft shadow lies on the ground: its footprint stretched away from the sun by its height.
 * Pure, so it can be tested without a renderer.
 * @param x Building centre x.
 * @param z Building centre z.
 * @param width Footprint width across the sun direction (m).
 * @param depth Footprint depth along the sun direction (m).
 * @param height Building height (m).
 * @returns The shadow's placement.
 */
export function placeShadow(x: number, z: number, width: number, depth: number, height: number): ShadowPlacement {
  const thrown = height * THROW * SOFTEN;
  return {
    cx: x + AWAY.x * thrown * 0.5,
    cz: z + AWAY.z * thrown * 0.5,
    yaw: Math.atan2(AWAY.x, AWAY.z),
    sx: width * 1.1,
    sz: depth + thrown,
  };
}
