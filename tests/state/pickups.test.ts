import { describe, expect, it } from 'vitest';
import { ARENA_HALF_SIZE, PICKUPS, PLAYER, TICK_DT } from '../../shared/config/game';
import { OBSTACLES } from '../../shared/engine/arena';
import { pickupAge, pickupInterval } from '../../shared/engine/pickups';
import { createState } from '../../shared/state/createState';
import { step } from '../../shared/state/step';
import { EMPTY_INPUT, type GameState } from '../../shared/state/types';

/**
 * Advances idle ticks with the horde cleared each tick, so only pickups matter.
 * @param s State to advance (mutated).
 * @param seconds Seconds to simulate.
 */
function idle(s: GameState, seconds: number): void {
  for (let t = 0; t < Math.round(seconds / TICK_DT); t++) {
    s.zombies.length = 0;
    step(s, EMPTY_INPUT, TICK_DT);
  }
}

describe('pickup interval', () => {
  it('shrinks from the start value to the end value over the ramp', () => {
    expect(pickupInterval(0, 0.5)).toBeCloseTo(PICKUPS.intervalStart, 5);
    expect(pickupInterval(PICKUPS.intervalRampSeconds, 0.5)).toBeCloseTo(PICKUPS.intervalEnd, 5);
    expect(pickupInterval(PICKUPS.intervalRampSeconds * 5, 0.5)).toBeCloseTo(PICKUPS.intervalEnd, 5);
    expect(pickupInterval(100, 0.5)).toBeLessThan(pickupInterval(50, 0.5));
  });

  it('spreads by the jitter fraction either way', () => {
    const base = pickupInterval(0, 0.5);
    expect(pickupInterval(0, 0)).toBeCloseTo(base * (1 - PICKUPS.intervalJitter), 5);
    expect(pickupInterval(0, 1)).toBeCloseTo(base * (1 + PICKUPS.intervalJitter), 5);
  });

  it('ages from 0 to 1 over the lifetime', () => {
    expect(pickupAge(PICKUPS.lifetime)).toBe(0);
    expect(pickupAge(0)).toBe(1);
  });
});

describe('health boxes', () => {
  it('do not spawn while the player is healthy', () => {
    const s = createState(5);
    idle(s, 60);
    expect(s.pickups.length).toBe(0);
  });

  it('spawn once the player is hurt, in a valid spot', () => {
    const s = createState(5);
    s.players[0].hp = 40;
    s.pickupTimer = 0;
    idle(s, 0.1);
    expect(s.pickups.length).toBe(1);
    const p = s.pickups[0];
    const d = Math.hypot(p.x - s.players[0].x, p.z - s.players[0].z);
    expect(d).toBeGreaterThanOrEqual(PICKUPS.minPlayerDistance - 0.5);
    expect(d).toBeLessThanOrEqual(PICKUPS.maxPlayerDistance + 0.5);
    expect(Math.abs(p.x)).toBeLessThan(ARENA_HALF_SIZE);
    expect(Math.abs(p.z)).toBeLessThan(ARENA_HALF_SIZE);
    for (const o of OBSTACLES) expect(Math.hypot(p.x - o.x, p.z - o.z)).toBeGreaterThan(o.radius);
    expect(p.life).toBeGreaterThan(PICKUPS.lifetime - 1);
  });

  it('never exceed the active cap and keep their distance from each other', () => {
    const s = createState(8);
    s.players[0].hp = 10;
    for (let i = 0; i < 40; i++) {
      s.pickupTimer = 0;
      idle(s, TICK_DT * 2);
      s.players[0].hp = 10;
    }
    expect(s.pickups.length).toBeLessThanOrEqual(PICKUPS.maxActive);
    for (const a of s.pickups) {
      for (const b of s.pickups) {
        if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(PICKUPS.minSpacing);
      }
    }
  });

  it('disappear after their lifetime if left alone', () => {
    const s = createState(5);
    s.players[0].hp = 90;
    s.pickups.push({ id: 90, x: 30, z: 30, life: PICKUPS.lifetime });
    s.pickupTimer = 9999;
    idle(s, PICKUPS.lifetime - 1);
    expect(s.pickups.length).toBe(1);
    idle(s, 2);
    expect(s.pickups.length).toBe(0);
    expect(s.players[0].hp).toBe(90);
  });

  it('heal a hurt player on contact, without going over max HP', () => {
    const s = createState(5);
    s.pickupTimer = 9999;
    s.players[0].hp = 50;
    s.pickups.push({ id: 91, x: 0, z: 0, life: 10 });
    idle(s, TICK_DT * 2);
    expect(s.players[0].hp).toBe(50 + PICKUPS.healAmount);
    expect(s.pickups.length).toBe(0);
    expect(s.events.some((e) => e.type === 'heal')).toBe(true);

    s.players[0].hp = PLAYER.maxHp - 5;
    s.pickups.push({ id: 92, x: 0, z: 0, life: 10 });
    idle(s, TICK_DT * 2);
    expect(s.players[0].hp).toBe(PLAYER.maxHp);
  });

  it('are left alone by a player at full health', () => {
    const s = createState(5);
    s.pickupTimer = 9999;
    s.pickups.push({ id: 93, x: 0, z: 0, life: 10 });
    idle(s, 1);
    expect(s.pickups.length).toBe(1);
    expect(s.players[0].hp).toBe(PLAYER.maxHp);
  });

  it('spawn identically for the same seed', () => {
    /**
     * Runs a hurt player for a while and returns where boxes appeared.
     * @param seed RNG seed.
     */
    const run = (seed: number): number[] => {
      const s = createState(seed);
      s.players[0].hp = 30;
      s.pickupTimer = 0;
      idle(s, 5);
      return s.pickups.flatMap((p) => [p.x, p.z]);
    };
    expect(run(11)).toEqual(run(11));
  });
});
