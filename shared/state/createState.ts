import { PICKUPS, PLAYER } from '../config/game';
import { createCombo } from '../engine/combo';
import { createRng } from '../engine/rng';
import type { GameState } from './types';

/**
 * Creates a fresh game state at the arena centre.
 * @param seed RNG seed; the same seed and inputs reproduce the same run.
 */
export function createState(seed: number): GameState {
  return {
    tick: 0,
    time: 0,
    rng: createRng(seed),
    player: { x: 0, z: 0, prevX: 0, prevZ: 0, dirX: 0, dirZ: -1, hp: PLAYER.maxHp, fireCooldown: 0, kickX: 0, kickZ: 0, weapon: 'pistol', ammo: { pistol: 0, shotgun: 0, smg: 0, minigun: 0 } },
    zombies: [],
    projectiles: [],
    pickups: [],
    pickupTimer: PICKUPS.firstSpawnDelay,
    nextId: 1,
    score: 0,
    kills: 0,
    combo: createCombo(),
    unlocked: ['pistol'],
    gameOver: false,
    events: [],
  };
}
