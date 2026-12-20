import { ARENA_HALF_SIZE, ENEMIES, WEAPONS, WEAPON_ORDER, type EnemyKind } from '../config/game';
import { nextFloat, nextRange } from '../engine/rng';
import type { GameState } from './types';

/**
 * Dev helper: adds enemies on the arena edge up to a capacity (stress-tests the 200+ crowd goal).
 * Uses the state RNG so it stays reproducible.
 * @param state Game state (mutated).
 * @param count Zombies to add.
 * @param capacity Maximum total zombies after adding.
 */
export function debugSpawn(state: GameState, count: number, capacity: number): void {
  const lim = ARENA_HALF_SIZE - 1;
  for (let i = 0; i < count && state.zombies.length < capacity; i++) {
    const edge = Math.floor(nextFloat(state.rng) * 4);
    const along = nextRange(state.rng, -lim, lim);
    const x = edge === 0 ? -lim : edge === 1 ? lim : along;
    const z = edge === 2 ? -lim : edge === 3 ? lim : along;
    // Every fourth stress spawn is a runner and every tenth a heavy, so mixed crowds can be inspected without waiting.
    const kind = i % 10 === 9 ? 'heavy' : i % 9 === 8 ? 'lobber' : i % 7 === 6 ? 'flicker' : i % 4 === 3 ? 'runner' : 'walker';
    const def = ENEMIES[kind];
    state.zombies.push({
      id: state.nextId++,
      kind,
      x,
      z,
      prevX: x,
      prevZ: z,
      hp: def.hp,
      speed: def.speed + nextRange(state.rng, -def.speedVariance, def.speedVariance),
      attackCooldown: 0,
      lastHitBy: 0,
      blinkTimer: def.blink ? def.blink.interval + nextRange(state.rng, 0, def.blink.intervalVariance) : 0,
      telegraph: 0,
      shootTimer: def.ranged ? def.ranged.interval + nextRange(state.rng, 0, def.ranged.intervalVariance) : 0,
    });
  }
}

/**
 * Adds one enemy of a chosen kind at a chosen spot, with its normal stats. Used by the Field guide demo
 * clips, which stage a specific enemy instead of a random horde.
 * @param state Game state (mutated).
 * @param kind Enemy kind.
 * @param x World x.
 * @param z World z.
 * @param hp Optional starting health (defaults to the kind's normal health).
 * @returns The new enemy's id.
 */
export function debugAddZombie(state: GameState, kind: EnemyKind, x: number, z: number, hp?: number): number {
  const def = ENEMIES[kind];
  const id = state.nextId++;
  state.zombies.push({
    id,
    kind,
    x,
    z,
    prevX: x,
    prevZ: z,
    hp: hp ?? def.hp,
    speed: def.speed + nextRange(state.rng, -def.speedVariance, def.speedVariance),
    attackCooldown: 0,
    lastHitBy: 0,
    blinkTimer: def.blink ? def.blink.interval + nextRange(state.rng, 0, def.blink.intervalVariance) : 0,
    telegraph: 0,
    shootTimer: def.ranged ? def.ranged.interval + nextRange(state.rng, 0, def.ranged.intervalVariance) : 0,
  });
  return id;
}

/**
 * Dev helper: unlocks every weapon with full ammo for every player so the whole arsenal can be tried
 * immediately.
 * @param state Game state (mutated).
 */
export function debugUnlockAll(state: GameState): void {
  for (const p of state.players) {
    for (const id of WEAPON_ORDER) {
      if (!p.unlocked.includes(id)) p.unlocked.push(id);
      p.ammo[id] = WEAPONS[id].maxAmmo ?? 0;
    }
  }
}
