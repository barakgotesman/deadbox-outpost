import { BARRELS, PICKUPS, PLAYER } from '../config/game';
import { findBarrelSpot } from '../engine/barrels';
import { createCombo } from '../engine/combo';
import { createRng } from '../engine/rng';
import type { Barrel, GameState } from './types';

/**
 * Creates a fresh game state at the arena centre, with the starting barrels placed from the seed.
 * @param seed RNG seed; the same seed and inputs reproduce the same run.
 */
export function createState(seed: number): GameState {
  const rng = createRng(seed);
  let nextId = 1;
  const barrels: Barrel[] = [];
  for (let i = 0; i < BARRELS.count; i++) {
    const spot = findBarrelSpot(rng, barrels, 0, 0, BARRELS.startClearance, Infinity);
    if (spot) barrels.push({ id: nextId++, x: spot.x, z: spot.z, radius: BARRELS.radius, hp: BARRELS.hp, fuse: -1 });
  }
  return {
    tick: 0,
    time: 0,
    rng,
    player: { x: 0, z: 0, prevX: 0, prevZ: 0, dirX: 0, dirZ: -1, hp: PLAYER.maxHp, fireCooldown: 0, kickX: 0, kickZ: 0, weapon: 'pistol', ammo: { pistol: 0, shotgun: 0, smg: 0, minigun: 0 } },
    zombies: [],
    projectiles: [],
    barrels,
    barrelTimer: BARRELS.respawnSeconds,
    pickups: [],
    pickupTimer: PICKUPS.firstSpawnDelay,
    nextId,
    score: 0,
    kills: 0,
    combo: createCombo(),
    unlocked: ['pistol'],
    gameOver: false,
    events: [],
  };
}
