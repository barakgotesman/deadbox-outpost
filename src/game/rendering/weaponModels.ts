import { BoxGeometry, Group, Mesh, MeshLambertMaterial } from 'three';
import { WEAPONS, WEAPON_ORDER, type WeaponId } from '../../../shared/config/game';
import { GUN_THICKNESS } from '../../../shared/config/render';
import type { Disposables } from './disposables';

/** A held gun: the root to show/hide, and an optional part that spins while firing (minigun barrels). */
export interface WeaponModel {
  readonly root: Group;
  readonly spinner: Group | null;
}

/**
 * Adds a coloured box to a group.
 * @param d Disposal registry.
 * @param parent Group to add the box to.
 * @param size Box size (w, h, d).
 * @param pos Box centre in the gun's local space (+Z is the barrel direction).
 * @param color Hex colour.
 */
function addBox(
  d: Disposables,
  parent: Group,
  size: readonly [number, number, number],
  pos: readonly [number, number, number],
  color: number,
): void {
  const mesh = new Mesh(
    d.track(new BoxGeometry(size[0], size[1], size[2])),
    d.track(new MeshLambertMaterial({ color })),
  );
  mesh.position.set(pos[0], pos[1], pos[2]);
  parent.add(mesh);
}

/**
 * Builds the model of one weapon. The barrel tip is placed at `WEAPONS[id].muzzle.forward`, the same
 * point the simulation spawns bullets from, so tracers visibly leave the barrel.
 * @param d Disposal registry.
 * @param id Weapon to build.
 */
function buildModel(d: Disposables, id: WeaponId): WeaponModel {
  const root = new Group();
  let spinner: Group | null = null;
  // Everything is positioned relative to the hand: x = side offset is applied to the root below.
  switch (id) {
    case 'pistol': {
      addBox(d, root, [0.1, 0.13, 0.36], [0, 0, 0.48], 0x2a2a30); // slide, ends at z = 0.66
      addBox(d, root, [0.09, 0.2, 0.1], [0, -0.14, 0.34], 0x4a3220); // grip
      addBox(d, root, [0.04, 0.05, 0.04], [0, 0.09, 0.6], 0xd9d9d9); // front sight
      break;
    }
    case 'shotgun': {
      addBox(d, root, [0.1, 0.1, 0.66], [0, 0.02, 0.75], 0x1b1b1f); // barrel, ends at z = 1.08
      addBox(d, root, [0.13, 0.11, 0.24], [0, -0.07, 0.72], 0x7a5230); // pump grip
      addBox(d, root, [0.14, 0.17, 0.3], [0, 0, 0.32], 0x2a2a30); // receiver
      addBox(d, root, [0.12, 0.2, 0.4], [0, -0.04, -0.03], 0x7a5230); // wooden stock
      break;
    }
    case 'smg': {
      addBox(d, root, [0.15, 0.18, 0.52], [0, 0, 0.55], 0x3f4b2f); // body (olive)
      addBox(d, root, [0.06, 0.06, 0.14], [0, 0.02, 0.79], 0x111114); // barrel, ends at z = 0.86
      addBox(d, root, [0.08, 0.3, 0.1], [0, -0.22, 0.52], 0x1b1b1f); // magazine
      addBox(d, root, [0.09, 0.18, 0.1], [0, -0.14, 0.28], 0x4a3220); // grip
      addBox(d, root, [0.05, 0.05, 0.26], [0, 0.02, 0.12], 0x1b1b1f); // wire stock
      break;
    }
    case 'minigun': {
      addBox(d, root, [0.24, 0.24, 0.42], [0, 0, 0.26], 0x3a3d44); // motor housing
      addBox(d, root, [0.22, 0.26, 0.24], [-0.18, -0.2, 0.18], 0x55632f); // ammo box
      // Rotating barrel cluster from z = 0.4 to the muzzle at 1.22.
      spinner = new Group();
      spinner.position.set(0, 0, 0.81);
      const barrelRadius = 0.075;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        addBox(d, spinner, [0.05, 0.05, 0.82], [Math.cos(a) * barrelRadius, Math.sin(a) * barrelRadius, 0], 0x15151a);
      }
      addBox(d, spinner, [0.22, 0.22, 0.05], [0, 0, 0.38], 0x24242b); // muzzle ring, ends at z = 1.22
      root.add(spinner);
      break;
    }
  }
  return { root, spinner };
}

/**
 * Builds the models of every weapon, in `WEAPON_ORDER`.
 * @param d Disposal registry.
 * @returns A model per weapon id.
 */
export function createWeaponModels(d: Disposables): Record<WeaponId, WeaponModel> {
  const models = {} as Record<WeaponId, WeaponModel>;
  for (const id of WEAPON_ORDER) {
    const m = buildModel(d, id);
    const muzzle = WEAPONS[id].muzzle;
    // The hand position: right of centre and at the barrel height from config.
    m.root.position.set(muzzle.side, muzzle.height, 0);
    // Thicker (x, y) but not longer (z): keeps the barrel tip on the muzzle point.
    m.root.scale.set(GUN_THICKNESS, GUN_THICKNESS, 1);
    m.root.visible = false;
    models[id] = m;
  }
  return models;
}
