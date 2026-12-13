import { describe, expect, it } from 'vitest';
import { ARENA_HALF_SIZE, BARRELS, ENEMIES, PLAYER, TICK_DT } from '../../shared/config/game';
import { OBSTACLES } from '../../shared/engine/arena';
import { createState } from '../../shared/state/createState';
import { step } from '../../shared/state/step';
import { EMPTY_INPUT, type GameState } from '../../shared/state/types';

/** Input that fires the held weapon along +x from the origin. */
const FIRE_RIGHT = { ...EMPTY_INPUT, aimX: 50, aimZ: 0, fire: true };

/**
 * Builds a state with no barrels, no random spawns pending and the player aiming along +x.
 * @param seed RNG seed.
 */
function bare(seed = 3): GameState {
  const s = createState(seed);
  s.barrels.length = 0;
  s.players[0].dirX = 1;
  s.players[0].dirZ = 0;
  // Keep the refill timer and the horde out of the way.
  s.barrelTimer = 9999;
  return s;
}

/**
 * Adds a barrel.
 * @param s State to add to.
 * @param x World x.
 * @param z World z.
 * @param hp Starting hit points.
 */
function addBarrel(s: GameState, x: number, z: number, hp: number = BARRELS.hp): void {
  s.barrels.push({ id: s.nextId++, x, z, radius: BARRELS.radius, hp, fuse: -1, owner: 0 });
}

/**
 * Adds a stationary enemy.
 * @param s State to add to.
 * @param id Enemy id.
 * @param x World x.
 * @param z World z.
 * @param hp Hit points.
 */
function addWalker(s: GameState, id: number, x: number, z: number, hp: number): void {
  s.zombies.push({ id, kind: 'walker', x, z, prevX: x, prevZ: z, hp, speed: 0, attackCooldown: 0, blinkTimer: 0, telegraph: 0, shootTimer: 0, lastHitBy: 0 });
}

describe('barrel placement', () => {
  it('starts with the configured number, spaced out and clear of the player and obstacles', () => {
    const s = createState(5);
    expect(s.barrels.length).toBe(BARRELS.count);
    for (const b of s.barrels) {
      expect(Math.hypot(b.x, b.z)).toBeGreaterThanOrEqual(BARRELS.startClearance);
      expect(Math.abs(b.x)).toBeLessThan(ARENA_HALF_SIZE);
      expect(Math.abs(b.z)).toBeLessThan(ARENA_HALF_SIZE);
      for (const o of OBSTACLES) expect(Math.hypot(b.x - o.x, b.z - o.z)).toBeGreaterThan(o.radius + b.radius);
      for (const other of s.barrels) {
        if (other !== b) expect(Math.hypot(b.x - other.x, b.z - other.z)).toBeGreaterThanOrEqual(BARRELS.minSpacing);
      }
    }
  });

  it('is deterministic for the same seed', () => {
    const a = createState(21).barrels.map((b) => [b.x, b.z]);
    const b = createState(21).barrels.map((b2) => [b2.x, b2.z]);
    expect(a).toEqual(b);
  });
});

describe('barrel shooting', () => {
  it('takes several hits, then explodes and is removed', () => {
    const s = bare();
    addBarrel(s, 5, 0);
    step(s, FIRE_RIGHT, TICK_DT);
    expect(s.barrels[0].hp).toBe(BARRELS.hp - 1);
    expect(s.events.some((e) => e.type === 'explosion')).toBe(false);

    // Keep firing through the cooldowns until it goes off.
    for (let t = 0; t < 120 && s.barrels.length > 0; t++) step(s, FIRE_RIGHT, TICK_DT);
    expect(s.barrels.length).toBe(0);
    expect(s.events.filter((e) => e.type === 'explosion').length).toBe(1);
  });

  it('blocks bullets: an enemy behind a barrel is not hit', () => {
    const s = bare();
    addBarrel(s, 4, 0);
    addWalker(s, 1, 8, 0, 3);
    step(s, FIRE_RIGHT, TICK_DT);
    expect(s.zombies[0].hp).toBe(3);
    expect(s.barrels[0].hp).toBe(BARRELS.hp - 1);
  });
});

describe('explosions', () => {
  it('damages and throws enemies in range, with more damage nearer the centre', () => {
    const s = bare();
    addBarrel(s, 10, 0, 1);
    addWalker(s, 1, 11, 0, 50);
    addWalker(s, 2, 10, 4.5, 50);
    addWalker(s, 3, 10, 9, 50);
    step(s, FIRE_RIGHT, TICK_DT);
    const [near, mid, far] = s.zombies;
    expect(near.hp).toBeLessThan(mid.hp);
    expect(mid.hp).toBeLessThan(50);
    expect(far.hp).toBe(50);
    // Thrown away from the blast centre.
    expect(near.x).toBeGreaterThan(11);
    expect(mid.z).toBeGreaterThan(4.5);
    expect(far.x).toBe(10);
  });

  it('heavies are shoved far less than walkers', () => {
    const s = bare();
    addBarrel(s, 10, 0, 1);
    addWalker(s, 1, 10, 2, 50);
    s.zombies.push({ id: 2, kind: 'heavy', x: 10, z: -2, prevX: 10, prevZ: -2, hp: 50, speed: 0, attackCooldown: 0, blinkTimer: 0, telegraph: 0, shootTimer: 0, lastHitBy: 0 });
    step(s, FIRE_RIGHT, TICK_DT);
    const walkerShove = Math.abs(s.zombies[0].z - 2);
    const heavyShove = Math.abs(s.zombies[1].z + 2);
    expect(heavyShove).toBeLessThan(walkerShove * (ENEMIES.heavy.knockbackFactor + 0.2));
  });

  it('scores enemies it kills', () => {
    const s = bare();
    addBarrel(s, 10, 0, 1);
    addWalker(s, 1, 10, 3, 1);
    addWalker(s, 2, 12, 0, 1);
    step(s, FIRE_RIGHT, TICK_DT);
    // The two placed enemies are gone (the spawner may have added fresh ones at the arena edge).
    expect(s.zombies.some((z) => z.id === 1 || z.id === 2)).toBe(false);
    expect(s.players[0].kills).toBe(2);
    expect(s.players[0].score).toBeGreaterThanOrEqual(2 * ENEMIES.walker.killScore);
    expect(s.events.filter((e) => e.type === 'kill').length).toBe(2);
  });

  it('hurts and shoves the player, less when farther away', () => {
    /**
     * Shoots a barrel the given distance away and reports the damage and shove the player took.
     * @param dist Barrel distance in front of the player.
     */
    const blast = (dist: number): { dmg: number; kick: number } => {
      const s = bare();
      addBarrel(s, dist, 0, 1);
      step(s, FIRE_RIGHT, TICK_DT);
      return { dmg: PLAYER.maxHp - s.players[0].hp, kick: -s.players[0].kickX };
    };
    const close = blast(3);
    const far = blast(5.5);
    expect(close.dmg).toBeGreaterThan(far.dmg);
    expect(far.dmg).toBeGreaterThan(0);
    expect(close.dmg).toBeLessThanOrEqual(BARRELS.playerDamage);
    // The shove points away from the barrel (it was in front, along +x).
    expect(close.kick).toBeGreaterThan(far.kick);
    expect(far.kick).toBeGreaterThan(0);
  });

  it('does not hurt a player outside the blast radius', () => {
    const s = bare();
    addBarrel(s, BARRELS.blastRadius + 2, 0, 1);
    step(s, FIRE_RIGHT, TICK_DT);
    expect(s.events.some((e) => e.type === 'explosion')).toBe(true);
    expect(s.players[0].hp).toBe(PLAYER.maxHp);
  });

  it('can kill the player', () => {
    const s = bare();
    s.players[0].hp = 5;
    addBarrel(s, 2.5, 0, 1);
    step(s, FIRE_RIGHT, TICK_DT);
    expect(s.gameOver).toBe(true);
  });

  it('chains to nearby barrels, going off a little later, but not to far ones', () => {
    const s = bare();
    addBarrel(s, 10, 0, 1);
    addBarrel(s, 10, 4);
    addBarrel(s, 10, 20);
    step(s, FIRE_RIGHT, TICK_DT);
    expect(s.events.filter((e) => e.type === 'explosion').length).toBe(1);
    expect(s.barrels.length).toBe(2);

    // Past the chain delay the second barrel detonates too; the far one is untouched.
    for (let t = 0; t < 40; t++) step(s, EMPTY_INPUT, TICK_DT);
    expect(s.events.filter((e) => e.type === 'explosion').length).toBe(2);
    expect(s.barrels.length).toBe(1);
    expect(s.barrels[0].z).toBe(20);
  });
});

describe('barrels as obstacles and refills', () => {
  it('the player cannot walk through a barrel', () => {
    const s = bare();
    addBarrel(s, 2, 0);
    for (let t = 0; t < 60; t++) step(s, { ...EMPTY_INPUT, moveX: 1, aimX: 50, aimZ: 0 }, TICK_DT);
    expect(s.players[0].x).toBeLessThanOrEqual(2 - BARRELS.radius - PLAYER.radius + 1e-6);
  });

  it('refills toward the configured count over time, away from the player', () => {
    const s = createState(9);
    s.barrels.length = 0;
    s.barrelTimer = BARRELS.respawnSeconds;
    for (let t = 0; t < Math.round((BARRELS.respawnSeconds + 1) / TICK_DT); t++) {
      s.zombies.length = 0;
      step(s, EMPTY_INPUT, TICK_DT);
    }
    expect(s.barrels.length).toBe(1);
    const b = s.barrels[0];
    expect(Math.hypot(b.x - s.players[0].x, b.z - s.players[0].z)).toBeGreaterThanOrEqual(BARRELS.respawnMinDistance - 1);
    expect(Math.hypot(b.x - s.players[0].x, b.z - s.players[0].z)).toBeLessThanOrEqual(BARRELS.respawnMaxDistance + 1);
  });

  it('does not refill past the configured count', () => {
    const s = createState(9);
    s.barrelTimer = 0;
    for (let t = 0; t < 120; t++) {
      s.zombies.length = 0;
      step(s, EMPTY_INPUT, TICK_DT);
    }
    expect(s.barrels.length).toBe(BARRELS.count);
  });
});
