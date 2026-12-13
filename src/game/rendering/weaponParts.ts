import type { WeaponId } from '../../../shared/config/game';

/** One box of a gun, in the gun's local space (+Z along the barrel, +X to the right, +Y up). */
export interface GunPart {
  /** Box size (w, h, d) in meters. */
  readonly size: readonly [number, number, number];
  /** Box centre in meters. */
  readonly pos: readonly [number, number, number];
  readonly color: number;
  /** True for parts that rotate with the barrel cluster (minigun). */
  readonly spin?: boolean;
}

/** Z of the minigun's rotation axis origin; spinning parts are built around it. */
export const SPINNER_Z = 0.81;

/** Radius of the minigun barrel ring. */
const MINIGUN_RING = 0.075;

/**
 * Box layout of every gun. This is the single source for both the 3D held model
 * (`weaponModels.ts`) and the 2D HUD icon (`GunIcon.tsx`), so the card always matches the weapon in hand.
 * Each barrel tip ends at `WEAPONS[id].muzzle.forward`.
 */
export const WEAPON_PARTS: Readonly<Record<WeaponId, readonly GunPart[]>> = {
  pistol: [
    { size: [0.1, 0.13, 0.36], pos: [0, 0, 0.48], color: 0x2a2a30 }, // slide, ends at z = 0.66
    { size: [0.09, 0.2, 0.1], pos: [0, -0.14, 0.34], color: 0x4a3220 }, // grip
    { size: [0.04, 0.05, 0.04], pos: [0, 0.09, 0.6], color: 0xd9d9d9 }, // front sight
  ],
  shotgun: [
    { size: [0.1, 0.1, 0.66], pos: [0, 0.02, 0.75], color: 0x1b1b1f }, // barrel, ends at z = 1.08
    { size: [0.13, 0.11, 0.24], pos: [0, -0.07, 0.72], color: 0x7a5230 }, // pump grip
    { size: [0.14, 0.17, 0.3], pos: [0, 0, 0.32], color: 0x2a2a30 }, // receiver
    { size: [0.12, 0.2, 0.4], pos: [0, -0.04, -0.03], color: 0x7a5230 }, // wooden stock
  ],
  smg: [
    { size: [0.15, 0.18, 0.52], pos: [0, 0, 0.55], color: 0x3f4b2f }, // olive body
    { size: [0.06, 0.06, 0.14], pos: [0, 0.02, 0.79], color: 0x111114 }, // barrel, ends at z = 0.86
    { size: [0.08, 0.3, 0.1], pos: [0, -0.22, 0.52], color: 0x1b1b1f }, // magazine
    { size: [0.09, 0.18, 0.1], pos: [0, -0.14, 0.28], color: 0x4a3220 }, // grip
    { size: [0.05, 0.05, 0.26], pos: [0, 0.02, 0.12], color: 0x1b1b1f }, // wire stock
  ],
  minigun: [
    { size: [0.24, 0.24, 0.42], pos: [0, 0, 0.26], color: 0x3a3d44 }, // motor housing
    { size: [0.22, 0.26, 0.24], pos: [-0.18, -0.2, 0.18], color: 0x55632f }, // ammo box
    // Rotating barrel cluster (four barrels around the axis) and the muzzle ring ending at z = 1.22.
    ...[0, 1, 2, 3].map(
      (i): GunPart => ({
        size: [0.05, 0.05, 0.82],
        pos: [Math.cos((i / 4) * Math.PI * 2) * MINIGUN_RING, Math.sin((i / 4) * Math.PI * 2) * MINIGUN_RING, SPINNER_Z],
        color: 0x15151a,
        spin: true,
      }),
    ),
    { size: [0.22, 0.22, 0.05], pos: [0, 0, SPINNER_Z + 0.38], color: 0x24242b, spin: true },
  ],
};
