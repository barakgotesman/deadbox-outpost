import { describe, expect, it } from 'vitest';
import { ARENA_HALF_SIZE, ENEMIES, PLAYER, SPAWN, TICK_DT } from '../../shared/config/game';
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
  it('the slowest-geared player still outruns the fastest runner on the base tuning', () => {
    // Regression: a minigun carrier used to be slower than most Sprinters and could not escape or kite them.
    const slowestPlayer = PLAYER.speed * PLAYER.minSpeedFactor;
    expect(slowestPlayer).toBeGreaterThan(ENEMIES.runner.speed + ENEMIES.runner.speedVariance);
  });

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
      s.players[0].hp = 100;
      for (const z of s.zombies) kinds.push(z.kind);
    }
    const share = kinds.filter((k) => k === 'runner').length / kinds.length;
    expect(share).toBeGreaterThan(0.2);
    expect(share).toBeLessThan(SPAWN.runnerChanceMax + 0.15);
  });

  it('a killed runner scores its own value', () => {
    const s = createState(1);
    s.players[0].dirX = 1;
    s.players[0].dirZ = 0;
    s.zombies.push({ id: 9, kind: 'runner', x: 4, z: 0, prevX: 4, prevZ: 0, hp: 1, speed: 0, attackCooldown: 0, blinkTimer: 0, telegraph: 0, shootTimer: 0, lastHitBy: 0 });
    step(s, { ...EMPTY_INPUT, aimX: 50, aimZ: 0, fire: true }, TICK_DT);
    expect(s.players[0].score).toBe(ENEMIES.runner.killScore);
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
      s.players[0].hp = 100;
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
      s.players[0].dirX = 1;
      s.players[0].dirZ = 0;
      s.zombies.push({ id: 9, kind, x: 6, z: 0, prevX: 6, prevZ: 0, hp: 99, speed: 0, attackCooldown: 0, blinkTimer: 0, telegraph: 0, shootTimer: 0, lastHitBy: 0 });
      step(s, { ...EMPTY_INPUT, aimX: 50, aimZ: 0, fire: true }, TICK_DT);
      return s.zombies[0].x - 6;
    };
    expect(shove('heavy')).toBeLessThan(shove('walker') * 0.5);
  });

  it('a killed heavy scores its own value', () => {
    const s = createState(1);
    s.players[0].dirX = 1;
    s.players[0].dirZ = 0;
    s.zombies.push({ id: 9, kind: 'heavy', x: 4, z: 0, prevX: 4, prevZ: 0, hp: 1, speed: 0, attackCooldown: 0, blinkTimer: 0, telegraph: 0, shootTimer: 0, lastHitBy: 0 });
    step(s, { ...EMPTY_INPUT, aimX: 50, aimZ: 0, fire: true }, TICK_DT);
    expect(s.players[0].score).toBe(ENEMIES.heavy.killScore);
  });

  it('flickers are fragile, mid-speed and teleport', () => {
    expect(ENEMIES.flicker.blink).not.toBeNull();
    expect(ENEMIES.flicker.hp).toBeLessThanOrEqual(ENEMIES.walker.hp);
    expect(ENEMIES.flicker.speed).toBeGreaterThan(ENEMIES.walker.speed);
    expect(ENEMIES.flicker.speed).toBeLessThan(ENEMIES.runner.speed);
    expect(ENEMIES.walker.blink).toBeNull();
  });

  it('spawns no flickers before the flicker start time', () => {
    const s = createState(5);
    const kinds = spawnedKinds(s, Math.floor((SPAWN.flickerStartTime - 1) / TICK_DT));
    expect(kinds.includes('flicker')).toBe(false);
  });

  it('spawns flickers late in the ramp, never far above the cap', () => {
    const s = createState(5);
    s.time = SPAWN.flickerStartTime + SPAWN.flickerRampSeconds;
    const kinds: string[] = [];
    for (let i = 0; i < 1500; i++) {
      s.zombies.length = 0;
      step(s, EMPTY_INPUT, TICK_DT);
      s.players[0].hp = 100;
      for (const z of s.zombies) kinds.push(z.kind);
    }
    const share = kinds.filter((k) => k === 'flicker').length / kinds.length;
    expect(share).toBeGreaterThan(0.03);
    expect(share).toBeLessThan(SPAWN.flickerChanceMax + 0.05);
  });
});

/**
 * Adds a far-away flicker whose blink is ready now.
 * @param s State to add to.
 * @param x Start x (the player is at the origin).
 */
function addReadyFlicker(s: GameState, x: number): void {
  s.zombies.push({ id: 50, kind: 'flicker', x, z: 0, prevX: x, prevZ: 0, hp: 2, speed: 2.8, attackCooldown: 0, blinkTimer: 0, telegraph: 0, shootTimer: 0, lastHitBy: 0 });
}

describe('flicker blink', () => {
  it('freezes while charging, then lands in a ring around the player', () => {
    const blink = ENEMIES.flicker.blink;
    if (!blink) throw new Error('flicker has no blink');
    const s = createState(3);
    s.players[0].hp = 100000;
    addReadyFlicker(s, 25);
    step(s, EMPTY_INPUT, TICK_DT);
    const f = s.zombies.find((z) => z.id === 50);
    expect(f?.telegraph).toBeGreaterThan(0);
    const startX = f?.x ?? 0;

    // Frozen for the charge-up (a little under the full telegraph, to stay clear of the landing tick).
    for (let t = 0; t < Math.floor(blink.telegraph / TICK_DT) - 3; t++) step(s, EMPTY_INPUT, TICK_DT);
    expect(f?.x).toBe(startX);

    for (let t = 0; t < 10; t++) step(s, EMPTY_INPUT, TICK_DT);
    const blinks = s.events.filter((e) => e.type === 'blink');
    expect(blinks.length).toBe(1);
    const d = Math.hypot(f?.x ?? 99, f?.z ?? 99);
    // Allow the few ticks of walking after landing.
    expect(d).toBeGreaterThan(blink.landMin - 1);
    expect(d).toBeLessThan(blink.landMax + 1);
    expect(f?.blinkTimer).toBeGreaterThan(0);
  });

  it('never lands outside the arena', () => {
    const s = createState(9);
    s.players[0].hp = 100000;
    s.players[0].x = ARENA_HALF_SIZE - 1;
    s.players[0].prevX = s.players[0].x;
    addReadyFlicker(s, -25);
    for (let t = 0; t < 120; t++) step(s, EMPTY_INPUT, TICK_DT);
    for (const z of s.zombies) {
      expect(Math.abs(z.x)).toBeLessThanOrEqual(ARENA_HALF_SIZE);
      expect(Math.abs(z.z)).toBeLessThanOrEqual(ARENA_HALF_SIZE);
    }
  });

  it('does not blink when already close to the player', () => {
    const s = createState(3);
    s.players[0].hp = 100000;
    addReadyFlicker(s, 3);
    for (let t = 0; t < 30; t++) step(s, EMPTY_INPUT, TICK_DT);
    expect(s.zombies.find((z) => z.id === 50)?.telegraph).toBe(0);
    expect(s.events.some((e) => e.type === 'blink')).toBe(false);
  });

  it('is deterministic for the same seed', () => {
    /**
     * Runs a blink scenario and returns where the flicker ended up.
     * @param seed RNG seed.
     */
    const run = (seed: number): [number, number] => {
      const s = createState(seed);
      s.players[0].hp = 100000;
      addReadyFlicker(s, 25);
      for (let t = 0; t < 90; t++) step(s, EMPTY_INPUT, TICK_DT);
      const f = s.zombies.find((z) => z.id === 50);
      return [f?.x ?? 0, f?.z ?? 0];
    };
    expect(run(4)).toEqual(run(4));
  });

  it('a killed flicker scores its own value', () => {
    const s = createState(1);
    s.players[0].dirX = 1;
    s.players[0].dirZ = 0;
    s.zombies.push({ id: 9, kind: 'flicker', x: 4, z: 0, prevX: 4, prevZ: 0, hp: 1, speed: 0, attackCooldown: 0, blinkTimer: 99, telegraph: 0, shootTimer: 0, lastHitBy: 0 });
    step(s, { ...EMPTY_INPUT, aimX: 50, aimZ: 0, fire: true }, TICK_DT);
    expect(s.players[0].score).toBe(ENEMIES.flicker.killScore);
  });
});

/**
 * Adds a lobber whose throw is ready now.
 * @param s State to add to.
 * @param x Start x (the player is at the origin).
 */
function addReadyLobber(s: GameState, x: number): void {
  s.zombies.push({ id: 60, kind: 'lobber', x, z: 0, prevX: x, prevZ: 0, hp: 3, speed: 2.2, attackCooldown: 0, blinkTimer: 0, telegraph: 0, shootTimer: 0, lastHitBy: 0 });
}

describe('lobber', () => {
  it('is a weak melee fighter with a ranged attack', () => {
    const r = ENEMIES.lobber.ranged;
    expect(r).not.toBeNull();
    expect(ENEMIES.lobber.contactDamage).toBeLessThan(ENEMIES.walker.contactDamage);
    // Slow enough to sidestep: the projectile must be slower than the player can outrun in a dash.
    expect(r?.projectileSpeed).toBeLessThan(15);
    expect(ENEMIES.walker.ranged).toBeNull();
  });

  it('spawns no lobbers before the lobber start time', () => {
    const s = createState(5);
    const kinds = spawnedKinds(s, Math.floor((SPAWN.lobberStartTime - 1) / TICK_DT));
    expect(kinds.includes('lobber')).toBe(false);
  });

  it('spawns lobbers late in the ramp, never far above the cap', () => {
    const s = createState(5);
    s.time = SPAWN.lobberStartTime + SPAWN.lobberRampSeconds;
    const kinds: string[] = [];
    for (let i = 0; i < 1500; i++) {
      s.zombies.length = 0;
      step(s, EMPTY_INPUT, TICK_DT);
      s.players[0].hp = 100;
      for (const z of s.zombies) kinds.push(z.kind);
    }
    const share = kinds.filter((k) => k === 'lobber').length / kinds.length;
    expect(share).toBeGreaterThan(0.02);
    expect(share).toBeLessThan(SPAWN.lobberChanceMax + 0.05);
  });

  it('winds up standing still, then throws a projectile at the player', () => {
    const r = ENEMIES.lobber.ranged;
    if (!r) throw new Error('lobber has no ranged attack');
    const s = createState(3);
    s.players[0].hp = 100000;
    addReadyLobber(s, 6.5);
    step(s, EMPTY_INPUT, TICK_DT);
    const l = s.zombies.find((z) => z.id === 60);
    expect(l?.telegraph).toBeGreaterThan(0);
    expect(s.projectiles.length).toBe(0);
    const startX = l?.x ?? 0;

    for (let t = 0; t < Math.floor(r.windup / TICK_DT) - 3; t++) step(s, EMPTY_INPUT, TICK_DT);
    expect(l?.x).toBe(startX);
    expect(s.projectiles.length).toBe(0);

    for (let t = 0; t < 6; t++) step(s, EMPTY_INPUT, TICK_DT);
    expect(s.projectiles.length).toBe(1);
    // Aimed at the player, i.e. travelling toward -x from x = 6.5.
    expect(s.projectiles[0].vx).toBeLessThan(0);
    expect(Math.hypot(s.projectiles[0].vx, s.projectiles[0].vz)).toBeCloseTo(r.projectileSpeed, 5);
    expect(l?.shootTimer).toBeGreaterThan(0);
  });

  it('a projectile that reaches the player hurts them once and disappears', () => {
    const r = ENEMIES.lobber.ranged;
    if (!r) throw new Error('lobber has no ranged attack');
    const s = createState(3);
    addReadyLobber(s, 6.5);
    for (let t = 0; t < 150; t++) step(s, EMPTY_INPUT, TICK_DT);
    expect(s.players[0].hp).toBe(100 - r.projectileDamage);
    expect(s.projectiles.length).toBe(0);
  });

  it('a projectile misses when the player steps aside', () => {
    const s = createState(3);
    addReadyLobber(s, 6.5);
    // Wait out the wind-up, then run sideways (+z) while the projectile crosses.
    for (let t = 0; t < 36; t++) step(s, EMPTY_INPUT, TICK_DT);
    expect(s.projectiles.length).toBe(1);
    for (let t = 0; t < 60; t++) step(s, { ...EMPTY_INPUT, moveZ: 1, aimX: 0, aimZ: 10 }, TICK_DT);
    expect(s.players[0].hp).toBe(100);
  });

  it('projectiles fizzle at the arena edge', () => {
    const s = createState(3);
    s.projectiles.push({ id: 70, x: ARENA_HALF_SIZE - 0.1, z: 0, prevX: 0, prevZ: 0, vx: 9, vz: 0, life: 3, radius: 0.3, damage: 14 });
    step(s, EMPTY_INPUT, TICK_DT * 30);
    expect(s.projectiles.length).toBe(0);
    expect(s.players[0].hp).toBe(100);
  });

  it('closes in to its hold range, then stops', () => {
    const r = ENEMIES.lobber.ranged;
    if (!r) throw new Error('lobber has no ranged attack');
    const s = createState(3);
    s.players[0].hp = 100000;
    s.zombies.push({ id: 60, kind: 'lobber', x: 17, z: 0, prevX: 17, prevZ: 0, hp: 3, speed: 2.2, attackCooldown: 0, blinkTimer: 0, telegraph: 0, shootTimer: 999, lastHitBy: 0 });
    for (let t = 0; t < 600; t++) step(s, EMPTY_INPUT, TICK_DT);
    const l = s.zombies.find((z) => z.id === 60);
    const d = Math.hypot(l?.x ?? 0, l?.z ?? 0);
    expect(d).toBeLessThan(r.holdRange + 0.5);
    expect(d).toBeGreaterThan(r.retreatRange);
  });

  it('a killed lobber scores its own value', () => {
    const s = createState(1);
    s.players[0].dirX = 1;
    s.players[0].dirZ = 0;
    s.zombies.push({ id: 9, kind: 'lobber', x: 4, z: 0, prevX: 4, prevZ: 0, hp: 1, speed: 0, attackCooldown: 0, blinkTimer: 0, telegraph: 0, shootTimer: 99, lastHitBy: 0 });
    step(s, { ...EMPTY_INPUT, aimX: 50, aimZ: 0, fire: true }, TICK_DT);
    expect(s.players[0].score).toBe(ENEMIES.lobber.killScore);
  });
});
