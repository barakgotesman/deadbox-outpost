import { ARENA_HALF_SIZE, ZOMBIE } from '../config/game';
import { nextFloat, nextRange } from '../engine/rng';
import type { GameState } from './types';

/**
 * Dev helper: adds zombies on the arena edge up to a capacity (stress-tests the 200+ crowd goal).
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
    state.zombies.push({
      id: state.nextId++,
      x,
      z,
      prevX: x,
      prevZ: z,
      hp: ZOMBIE.hp,
      speed: ZOMBIE.speed + nextRange(state.rng, -ZOMBIE.speedVariance, ZOMBIE.speedVariance),
      attackCooldown: 0,
    });
  }
}
