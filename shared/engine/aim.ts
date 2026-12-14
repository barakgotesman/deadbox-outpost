import type { MuzzleDef, WeaponDef } from '../config/game';
import { rayCircle, type Circle, type Vec2 } from './collision';

/** Where a shot would go for a given cursor position; used to draw the aim guide. */
export interface AimResult {
  /** Barrel tip the ray leaves from. */
  originX: number;
  originZ: number;
  /** Unit direction of the shot. */
  dirX: number;
  dirZ: number;
  /** How far the shot can travel: weapon range, cut short by the first solid obstacle. */
  reach: number;
  /** True when an obstacle cuts the shot shorter than the weapon's range. */
  blocked: boolean;
}

/**
 * Barrel tip of a player facing (dirX, dirZ): the gun is held to the right and sticks out forward.
 * @param px Player x.
 * @param pz Player z.
 * @param dirX Facing x (unit).
 * @param dirZ Facing z (unit).
 * @param muzzle Weapon muzzle offsets.
 * @param out Receives the position.
 * @returns `out`.
 */
export function muzzlePosition(px: number, pz: number, dirX: number, dirZ: number, muzzle: MuzzleDef, out: Vec2): Vec2 {
  // `right` is the character-local +X axis for a character facing (dirX, dirZ).
  out.x = px + dirX * muzzle.forward + dirZ * muzzle.side;
  out.z = pz + dirZ * muzzle.forward - dirX * muzzle.side;
  return out;
}

const muzzleScratch: Vec2 = { x: 0, z: 0 };

/**
 * Works out where a shot toward the cursor goes, using the same rules as the simulation: the player
 * faces the cursor, the ray leaves the barrel tip aimed at the cursor, and it stops at the first solid
 * obstacle or at the weapon's range. Pure and allocation-free apart from the result, so it is cheap per frame.
 * @param px Player x.
 * @param pz Player z.
 * @param aimX Cursor world x.
 * @param aimZ Cursor world z.
 * @param def Equipped weapon.
 * @param solids Trees and rocks the shot cannot pass.
 * @param extra More solid circles that also stop a shot (live barrels; the caller leaves out ones already gone).
 * @returns The shot geometry.
 */
export function resolveAim(
  px: number,
  pz: number,
  aimX: number,
  aimZ: number,
  def: WeaponDef,
  solids: readonly Circle[],
  extra: readonly Circle[] = [],
): AimResult {
  let faceX = aimX - px;
  let faceZ = aimZ - pz;
  const faceLen = Math.hypot(faceX, faceZ);
  // Cursor on top of the player (or invalid): face along +Z so the result is still well defined.
  if (!Number.isFinite(faceLen) || faceLen < 1e-4) {
    faceX = 0;
    faceZ = 1;
  } else {
    faceX /= faceLen;
    faceZ /= faceLen;
  }
  const { x: ox, z: oz } = muzzlePosition(px, pz, faceX, faceZ, def.muzzle, muzzleScratch);
  let dirX = aimX - ox;
  let dirZ = aimZ - oz;
  const toCursor = Math.hypot(dirX, dirZ);
  // Cursor too close to the barrel to aim from it: shoot along the facing, as the simulation does.
  if (!Number.isFinite(toCursor) || toCursor < def.muzzle.forward * 0.5) {
    dirX = faceX;
    dirZ = faceZ;
  } else {
    dirX /= toCursor;
    dirZ /= toCursor;
  }
  let reach: number = def.range;
  for (const list of [solids, extra]) {
    for (const c of list) {
      const d = rayCircle(ox, oz, dirX, dirZ, c.x, c.z, c.radius);
      if (d >= 0 && d < reach) reach = d;
    }
  }
  return { originX: ox, originZ: oz, dirX, dirZ, reach, blocked: reach < def.range };
}
