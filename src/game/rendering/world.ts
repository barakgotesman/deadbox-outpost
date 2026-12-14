import { Group } from 'three';
import type { Disposables } from './disposables';
import { AmbientMotes } from './ambientMotes';
import { WIND } from './terrainShading';
import { buildGround } from './worldGround';
import { buildPlants } from './worldPlants';
import { buildRocks } from './worldRock';

/** The static world plus the little animation it has (drifting cloud shadows, swaying plants, floating motes). */
export interface World {
  group: Group;
  /**
   * Advances the world's ambient animation. Cheap: a uniform, a texture offset and ninety points.
   * @param time Animation clock in seconds (frozen while paused).
   * @param focusX Camera focus x, where the floating motes gather.
   * @param focusZ Camera focus z.
   */
  update(time: number, focusX: number, focusZ: number): void;
  /** Switches the terrain between day and night (the cloud shadows go away at night). @param night True for night. */
  setNight(night: boolean): void;
}

/**
 * Builds the world: tinted grass with pebbly patches, soft shade and drifting cloud shadows; a rock border of ridge,
 * outcrops and mossy boulders; and trees, bushes, grass and flowers that sway, with a forest beyond the rock. Visuals
 * only; collision comes from `OBSTACLES` (shared), never from these meshes.
 * @param d Disposal registry.
 * @returns The world's group, to add to the scene, and its per-frame update.
 */
export function buildWorld(d: Disposables): World {
  const group = new Group();
  const ground = buildGround(d);
  const motes = new AmbientMotes(d);
  group.add(ground.group, buildRocks(d), buildPlants(d), motes.points);
  return {
    group,
    update(time: number, focusX: number, focusZ: number): void {
      WIND.time.value = time;
      ground.update(time);
      motes.update(time, focusX, focusZ);
    },
    setNight(night: boolean): void {
      ground.setNight(night);
    },
  };
}
