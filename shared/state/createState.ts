import { BARRELS, COOP, PICKUPS, PLAYER, REVIVE } from '../config/game';
import { findBarrelSpot } from '../engine/barrels';
import { createCombo } from '../engine/combo';
import { createRng } from '../engine/rng';
import type { Barrel, GameState, Player } from './types';

/**
 * Creates one player at a starting position.
 * @param id Player slot id.
 * @param x Start x.
 * @param z Start z.
 */
export function createPlayer(id: number, x: number, z: number): Player {
  return {
    id,
    connected: true,
    score: 0,
    kills: 0,
    combo: createCombo(),
    unlocked: ['pistol'],
    x,
    z,
    prevX: x,
    prevZ: z,
    dirX: 0,
    dirZ: -1,
    hp: PLAYER.maxHp,
    fireCooldown: 0,
    kickX: 0,
    kickZ: 0,
    weapon: 'pistol',
    ammo: { pistol: 0, shotgun: 0, smg: 0, minigun: 0 },
    downed: false,
    bleed: 0,
    reviveProgress: 0,
    revivesLeft: REVIVE.perPlayer,
  };
}

/**
 * Creates a fresh game state, with the starting barrels placed from the seed. One player starts at
 * the arena centre; several start spread evenly on a small ring around it.
 * @param seed RNG seed; the same seed and inputs reproduce the same run.
 * @param playerCount Number of players (1 to `COOP.maxPlayers`).
 */
export function createState(seed: number, playerCount = 1): GameState {
  const count = Math.max(1, Math.min(COOP.maxPlayers, Math.floor(playerCount)));
  const rng = createRng(seed);
  let nextId = 1;
  const barrels: Barrel[] = [];
  for (let i = 0; i < BARRELS.count; i++) {
    const spot = findBarrelSpot(rng, barrels, 0, 0, BARRELS.startClearance, Infinity);
    if (spot) barrels.push({ id: nextId++, x: spot.x, z: spot.z, radius: BARRELS.radius, hp: BARRELS.hp, fuse: -1, owner: 0 });
  }
  const players: Player[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const r = count === 1 ? 0 : COOP.startRingRadius;
    players.push(createPlayer(i, Math.sin(angle) * r, Math.cos(angle) * r));
  }
  return {
    tick: 0,
    time: 0,
    rng,
    players,
    zombies: [],
    projectiles: [],
    barrels,
    barrelTimer: BARRELS.respawnSeconds,
    pickups: [],
    pickupTimer: PICKUPS.firstSpawnDelay,
    nextId,
    gameOver: false,
    events: [],
  };
}
