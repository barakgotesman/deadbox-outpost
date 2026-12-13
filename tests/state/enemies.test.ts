import { describe, expect, it } from 'vitest';
import { ENEMIES, SPAWN, TICK_DT } from '../../shared/config/game';
import { createState } from '../../shared/state/createState';
import { step } from '../../shared/state/step';
import { EMPTY_INPUT, type GameState } from '../../shared/state/types';

/**
 * Runs idle ticks and returns the kinds spawned.
 * @param s State to advance (mutated).
 * @param ticks Number of ticks.
 */
function spawnedKinds(s: GameState, ticks: number): string[] {
  const seen = new Set<number>();
  const kinds: string[] = [];
  for (let t = 0; t < ticks; t++) {
    step(s, EMPTY_INPUT, TICK_DT);
    for (const z of s.zombies) {
      if (seen.has(z.id)) continue;
      seen.add(z.id);
      kinds.push(z.kind);
    }
  }
  return kinds;
}

describe('enemy kinds', () => {
  it('runners are faster, more fragile and worth more than walkers', () => {
    expect(ENEMIES.runner.speed).toBeGreaterThan(ENEMIES.walker.speed);
    expect(ENEMIES.runner.hp).toBeLessThan(ENEMIES.walker.hp);
    expect(ENEMIES.runner.killScore).toBeGreaterThan(ENEMIES.walker.killScore);
  });

  it('spawns only walkers before the runner start time', () => {
    const s = createState(5);
    const kinds = spawnedKinds(s, Math.floor((SPAWN.runnerStartTime - 1) / TICK_DT));
    expect(kinds.length).toBeGreaterThan(0);
    expect(kinds.every((k) => k === 'walker')).toBe(true);
  });

  it('spawns runners once the ramp is under way, never above the cap', () => {
    const s = createState(5);
    s.time = SPAWN.runnerStartTime + SPAWN.runnerRampSeconds;
    // Keep the player alive and the horde from filling the cap so spawns keep coming.
    const kinds: string[] = [];
    for (let i = 0; i < 600; i++) {
      s.zombies.length = 0;
      step(s, EMPTY_INPUT, TICK_DT);
      s.player.hp = 100;
      for (const z of s.zombies) kinds.push(z.kind);
    }
    const share = kinds.filter((k) => k === 'runner').length / kinds.length;
    expect(share).toBeGreaterThan(0.2);
    expect(share).toBeLessThan(SPAWN.runnerChanceMax + 0.15);
  });

  it('a killed runner scores its own value', () => {
    const s = createState(1);
    s.player.dirX = 1;
    s.player.dirZ = 0;
    s.zombies.push({ id: 9, kind: 'runner', x: 4, z: 0, prevX: 4, prevZ: 0, hp: 1, speed: 0, attackCooldown: 0 });
    step(s, { ...EMPTY_INPUT, aimX: 50, aimZ: 0, fire: true }, TICK_DT);
    expect(s.score).toBe(ENEMIES.runner.killScore);
  });

  it('heavies are slower, tougher, harder to shove and worth more than runners', () => {
    expect(ENEMIES.heavy.speed).toBeLessThan(ENEMIES.walker.speed);
    expect(ENEMIES.heavy.hp).toBeGreaterThan(ENEMIES.walker.hp);
    expect(ENEMIES.heavy.knockbackFactor).toBeLessThan(ENEMIES.walker.knockbackFactor);
    expect(ENEMIES.heavy.killScore).toBeGreaterThan(ENEMIES.runner.killScore);
  });

  it('spawns no heavies before the heavy start time', () => {
    const s = createState(5);
    const kinds = spawnedKinds(s, Math.floor((SPAWN.heavyStartTime - 1) / TICK_DT));
    expect(kinds.includes('heavy')).toBe(false);
  });

  it('spawns heavies late in the ramp, never far above the cap', () => {
    const s = createState(5);
    s.time = SPAWN.heavyStartTime + SPAWN.heavyRampSeconds;
    const kinds: string[] = [];
    for (let i = 0; i < 1500; i++) {
      s.zombies.length = 0;
      step(s, EMPTY_INPUT, TICK_DT);
      s.player.hp = 100;
      for (const z of s.zombies) kinds.push(z.kind);
    }
    const share = kinds.filter((k) => k === 'heavy').length / kinds.length;
    expect(share).toBeGreaterThan(0.02);
    expect(share).toBeLessThan(SPAWN.heavyChanceMax + 0.05);
  });

  it('a hit shoves a heavy far less than a walker', () => {
    /**
     * Fires one shot at a high-HP enemy of the given kind and returns how far it was shoved.
     * @param kind Enemy kind to shoot.
     */
    const shove = (kind: 'walker' | 'heavy'): number => {
      const s = createState(1);
      s.player.dirX = 1;
      s.player.dirZ = 0;
      s.zombies.push({ id: 9, kind, x: 6, z: 0, prevX: 6, prevZ: 0, hp: 99, speed: 0, attackCooldown: 0 });
      step(s, { ...EMPTY_INPUT, aimX: 50, aimZ: 0, fire: true }, TICK_DT);
      return s.zombies[0].x - 6;
    };
    expect(shove('heavy')).toBeLessThan(shove('walker') * 0.5);
  });

  it('a killed heavy scores its own value', () => {
    const s = createState(1);
    s.player.dirX = 1;
    s.player.dirZ = 0;
    s.zombies.push({ id: 9, kind: 'heavy', x: 4, z: 0, prevX: 4, prevZ: 0, hp: 1, speed: 0, attackCooldown: 0 });
    step(s, { ...EMPTY_INPUT, aimX: 50, aimZ: 0, fire: true }, TICK_DT);
    expect(s.score).toBe(ENEMIES.heavy.killScore);
  });
});
