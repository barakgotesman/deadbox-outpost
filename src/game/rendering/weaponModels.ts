import { BoxGeometry, Group, Mesh, MeshLambertMaterial } from 'three';
import { WEAPONS, WEAPON_ORDER, type WeaponId } from '../../../shared/config/game';
import { GUN_THICKNESS } from '../../../shared/config/render';
import type { Disposables } from './disposables';
import { SPINNER_Z, WEAPON_PARTS, type GunPart } from './weaponParts';

/** A held gun: the root to show/hide, and an optional part that spins while firing (minigun barrels). */
export interface WeaponModel {
  readonly root: Group;
  readonly spinner: Group | null;
}

/**
 * Creates the mesh of one gun part.
 * @param d Disposal registry.
 * @param part Part description.
 * @param offsetZ Z offset to subtract from the part position (for parts inside the spinner group).
 */
function makePart(d: Disposables, part: GunPart, offsetZ: number): Mesh {
  const mesh = new Mesh(
    d.track(new BoxGeometry(part.size[0], part.size[1], part.size[2])),
    d.track(new MeshLambertMaterial({ color: part.color })),
  );
  mesh.position.set(part.pos[0], part.pos[1], part.pos[2] - offsetZ);
  return mesh;
}

/**
 * Builds the model of one weapon from `WEAPON_PARTS`. The barrel tip sits at
 * `WEAPONS[id].muzzle.forward`, the same point the simulation spawns bullets from, so tracers
 * visibly leave the barrel.
 * @param d Disposal registry.
 * @param id Weapon to build.
 */
function buildModel(d: Disposables, id: WeaponId): WeaponModel {
  const root = new Group();
  let spinner: Group | null = null;
  for (const part of WEAPON_PARTS[id]) {
    if (part.spin) {
      // Spinning parts live in a group that rotates about the barrel axis.
      if (!spinner) {
        spinner = new Group();
        spinner.position.set(0, 0, SPINNER_Z);
        root.add(spinner);
      }
      spinner.add(makePart(d, part, SPINNER_Z));
    } else {
      root.add(makePart(d, part, 0));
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
