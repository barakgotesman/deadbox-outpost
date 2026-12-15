import { ENEMY_RIGS, type PartSpec, type Pose } from '../../game/rendering/enemyRigs';
import { BARREL_PARTS, HOUSE_PARTS, STRUCTURE_PARTS } from '../../game/rendering/structureParts';
import { WEAPON_PARTS } from '../../game/rendering/weaponParts';
import type { BuildKind } from '../../../shared/config/defence';
import type { EnemyKind, WeaponId } from '../../../shared/config/game';
import { add, rotX, rotZ, type FigureView, type PosedBox, type Vec3 } from './figure3d';

/** Camera for enemies: from the front and a little to the side, looking slightly down. */
export const ENEMY_VIEW: FigureView = { yaw: 0.6, pitch: 0.3 };
/** Camera for buildings: from the front-left and above, so the roof and the door both show. */
export const STRUCTURE_CAM: FigureView = { yaw: 0.65, pitch: 0.5 };
/** Camera for guns: from the shooter's left with the barrel pointing right, looking down a little. */
export const GUN_VIEW: FigureView = { yaw: -1.2, pitch: 0.45 };

const UNIT_AXES: readonly [Vec3, Vec3, Vec3] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

/**
 * Rotates a vector like three.js `Euler(pitch, 0, roll, 'XYZ')`: Z first, then X.
 * @param v Vector.
 * @param pitch Angle about X.
 * @param roll Angle about Z.
 * @returns Rotated vector.
 */
function pitchRoll(v: Vec3, pitch: number, roll: number): Vec3 {
  return rotX(rotZ(v, roll), pitch);
}

/**
 * Joint angles of a part for a pose, matching how `ZombieCrowd` poses each role.
 * @param part Rig part.
 * @param pose Pose of the whole rig.
 * @returns Pitch and roll in radians.
 */
function partAngles(part: PartSpec, pose: Pose): { pitch: number; roll: number } {
  switch (part.role) {
    case 'head':
      return { pitch: pose.headPitch, roll: pose.headRoll };
    case 'armL':
      return { pitch: pose.armL, roll: 0 };
    case 'armR':
      return { pitch: pose.armR, roll: 0 };
    case 'legL':
      return { pitch: pose.legL, roll: 0 };
    case 'legR':
      return { pitch: pose.legR, roll: 0 };
    default:
      return { pitch: 0, roll: 0 };
  }
}

/**
 * Builds the boxes of an enemy in a mid-stride pose, from the same rig the game draws, so the guide can
 * never drift from the real model. Mirrors `ZombieCrowd.add`: joints rotate about their pivots, and body
 * parts also lean, sway and bob about the hips.
 * @param kind Enemy kind.
 * @returns Boxes in world space (the enemy faces +Z, feet at y = 0).
 */
export function enemyBoxes(kind: EnemyKind): PosedBox[] {
  const rig = ENEMY_RIGS[kind];
  const pose: Pose = { lean: 0, roll: 0, bob: 0, wobble: 0, headPitch: 0, headRoll: 0, armL: 0, armR: 0, legL: 0, legR: 0 };
  // A fixed moment and id give a natural-looking stride that is the same every time.
  rig.animate(pose, 0.55, 2, 0);
  const hip = rig.hipY;
  return rig.parts.map((part): PosedBox => {
    const { pitch, roll } = partAngles(part, pose);
    const body = part.attach === 'body';
    // Pivots are in rig space; work relative to the hip joint, then apply the body transform on top.
    const pivotRel: Vec3 = [part.pivot[0], part.pivot[1] - hip, part.pivot[2]];
    const centreRel = add(pivotRel, pitchRoll(part.offset, pitch, roll));
    /**
     * Applies the body lean/sway to a direction.
     * @param v Direction in hip space.
     * @returns Direction in world space.
     */
    const bodyDir = (v: Vec3): Vec3 => (body ? pitchRoll(v, pose.lean, pose.roll) : v);
    const moved = bodyDir(centreRel);
    const center: Vec3 = [moved[0], moved[1] + hip + (body ? pose.bob : 0), moved[2]];
    const axes: readonly [Vec3, Vec3, Vec3] = [
      bodyDir(pitchRoll(UNIT_AXES[0], pitch, roll)),
      bodyDir(pitchRoll(UNIT_AXES[1], pitch, roll)),
      bodyDir(pitchRoll(UNIT_AXES[2], pitch, roll)),
    ];
    // Crowd walkers are tinted per instance; show the first tint.
    const color = part.tint && rig.torsoTints ? rig.torsoTints[0].getHex() : part.color;
    return { center, axes, size: part.size, color };
  });
}

/**
 * Builds the boxes of a gun from the part list the held 3D model and the HUD icon also use.
 * @param weapon Weapon id.
 * @returns Boxes in gun space (barrel along +Z).
 */
export function gunBoxes(weapon: WeaponId): PosedBox[] {
  return WEAPON_PARTS[weapon].map((p) => ({ center: p.pos, axes: UNIT_AXES, size: p.size, color: p.color }));
}

/**
 * Builds the boxes of a buildable structure from the same part list the 3D game models use.
 * @param kind Structure kind.
 * @returns Boxes in structure space (front along +Z, feet at y = 0).
 */
export function structureBoxes(kind: BuildKind): PosedBox[] {
  const parts = kind === 'barrel' ? BARREL_PARTS : STRUCTURE_PARTS[kind];
  return parts.map((p) => ({ center: p.pos, axes: UNIT_AXES, size: p.size, color: p.color }));
}

/**
 * Builds the boxes of the base house.
 * @returns Boxes centred on the base, door toward +Z.
 */
export function houseBoxes(): PosedBox[] {
  return HOUSE_PARTS.map((p) => ({ center: p.pos, axes: UNIT_AXES, size: p.size, color: p.color }));
}
