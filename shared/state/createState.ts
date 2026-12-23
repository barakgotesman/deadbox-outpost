import { DEFENCE, STRUCTURES } from '../config/defence';
import { DEFAULT_DIFFICULTY, DIFFICULTY, type Difficulty } from '../config/difficulty';
import { BARRELS, COOP, PICKUPS, PLAYER, REVIVE } from '../config/game';
import { findBarrelSpot } from '../engine/barrels';
import { createCombo } from '../engine/combo';
import { createRng } from '../engine/rng';
import type { Barrel, GameMode, GameState, Player, Structure } from './types';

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
    money: 0,
    respawnTimer: 0,
  };
}

/**
 * Creates a fresh game state, with the starting barrels placed from the seed. In Classic one player starts at
 * the arena centre and several start spread evenly on a small ring around it. In Defence the house stands at
 * the centre with its starting structures, players start on a ring just outside it with starting money, and the
 * first wave waits behind a build break. The difficulty scales the house, the starting money and the first break.
 * @param seed RNG seed; the same seed and inputs reproduce the same run.
 * @param playerCount Number of players (1 to `COOP.maxPlayers`).
 * @param mode Game mode (defaults to Classic).
 * @param difficulty Difficulty level (defaults to Intermediate, the base tuning).
 */
export function createState(seed: number, playerCount = 1, mode: GameMode = 'classic', difficulty: Difficulty = DEFAULT_DIFFICULTY): GameState {
  const dc = DIFFICULTY[difficulty];
  const count = Math.max(1, Math.min(COOP.maxPlayers, Math.floor(playerCount)));
  const rng = createRng(seed);
  let nextId = 1;
  const barrels: Barrel[] = [];
  for (let i = 0; i < BARRELS.count; i++) {
    const spot = findBarrelSpot(rng, barrels, 0, 0, BARRELS.startClearance, Infinity);
    if (spot) barrels.push({ id: nextId++, x: spot.x, z: spot.z, radius: BARRELS.radius, hp: BARRELS.hp, fuse: -1, owner: 0 });
  }
  const defence = mode === 'defence';
  const players: Player[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    // Defence players start just outside the house wall, never inside it.
    const r = defence ? DEFENCE.base.radius + DEFENCE.respawnRing : count === 1 ? 0 : COOP.startRingRadius;
    const p = createPlayer(i, Math.sin(angle) * r, Math.cos(angle) * r);
    if (defence) p.money = Math.round(DEFENCE.startMoney * dc.money);
    players.push(p);
  }
  const structures: Structure[] = [];
  if (defence) {
    for (const s of DEFENCE.startStructures) {
      const def = STRUCTURES[s.kind];
      structures.push({ id: nextId++, kind: s.kind, x: s.x, z: s.z, radius: def.radius, hp: def.hp, owner: 0, cooldown: 0, angle: 0, heat: 0, overheated: false });
    }
  }
  const baseHp = Math.round(DEFENCE.base.hp * dc.baseHp);
  return {
    mode,
    difficulty,
    base: defence ? { x: DEFENCE.base.x, z: DEFENCE.base.z, radius: DEFENCE.base.radius, hp: baseHp, maxHp: baseHp } : null,
    structures,
    traps: [],
    wave: defence ? { number: 1, phase: 'build', timer: DEFENCE.waves.firstBreakSeconds * dc.breakTime, toSpawn: 0, spawnTimer: 0 } : null,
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
