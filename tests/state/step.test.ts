import { describe, expect, it } from 'vitest';
import { PLAYER, SPAWN, TICK_DT, WEAPONS, ZOMBIE } from '../../shared/config/game';
import { createState } from '../../shared/state/createState';
import { step, weightFactor } from '../../shared/state/step';
import { EMPTY_INPUT, type InputSnapshot } from '../../shared/state/types';

/**
 * Builds a deterministic scripted input for a tick.
 * @param t Tick index.
 */
function scripted(t: number): InputSnapshot {
  return {
    moveX: Math.sin(t / 30),
    moveZ: Math.cos(t / 45),
    aimX: Math.cos(t / 20) * 10,
    aimZ: Math.sin(t / 20) * 10,
    fire: t % 3 === 0,
    selectWeapon: null,
  };
}

describe('step', () => {
  it('is deterministic: same seed + inputs give the same state', () => {
    const a = createState(42);
    const b = createState(42);
    for (let t = 0; t < 1200; t++) {
      step(a, scripted(t), TICK_DT);
      step(b, scripted(t), TICK_DT);
    }
    a.events.length = 0;
    b.events.length = 0;
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('different seeds diverge', () => {
    const a = createState(1);
    const b = createState(2);
    for (let t = 0; t < 120; t++) {
      step(a, EMPTY_INPUT, TICK_DT);
      step(b, EMPTY_INPUT, TICK_DT);
    }
    expect(JSON.stringify(a.zombies)).not.toBe(JSON.stringify(b.zombies));
  });

  it('moves the player at configured speed, normalising diagonals', () => {
    const s = createState(1);
    step(s, { ...EMPTY_INPUT, moveX: 1, moveZ: 1, aimX: 0, aimZ: -1 }, 1);
    // The start pistol has a little weight, so walking is just under full speed.
    expect(Math.hypot(s.players[0].x, s.players[0].z)).toBeCloseTo(PLAYER.speed * weightFactor('pistol'));
  });

  it('sanitises non-finite input', () => {
    const s = createState(1);
    step(s, { moveX: NaN, moveZ: Infinity, aimX: NaN, aimZ: NaN, fire: false, selectWeapon: null }, TICK_DT);
    expect(Number.isFinite(s.players[0].x)).toBe(true);
    expect(Number.isFinite(s.players[0].dirX)).toBe(true);
  });

  it('spawns zombies away from the player, capped per tick', () => {
    const s = createState(7);
    step(s, EMPTY_INPUT, TICK_DT);
    expect(s.zombies.length).toBeLessThanOrEqual(SPAWN.maxPerTick);
    for (let t = 0; t < 10; t++) step(s, EMPTY_INPUT, TICK_DT);
    for (const z of s.zombies) {
      expect(Math.hypot(z.x - s.players[0].x, z.z - s.players[0].z)).toBeGreaterThan(SPAWN.minPlayerDistance - 2);
    }
  });

  it('pistol kills a zombie after hp/damage hits and scores it', () => {
    const s = createState(3);
    s.players[0].dirX = 1;
    s.players[0].dirZ = 0;
    s.zombies.push({ id: 99, kind: 'walker', x: 5, z: 0, prevX: 5, prevZ: 0, hp: ZOMBIE.hp, speed: 0, attackCooldown: 0, blinkTimer: 0, telegraph: 0, shootTimer: 0, lastHitBy: 0 });
    // Hold the population target steady so spawning does not interfere with the assertion.
    const shots = Math.ceil(ZOMBIE.hp / WEAPONS.pistol.damage);
    for (let i = 0; i < shots; i++) {
      s.players[0].fireCooldown = 0;
      step(s, { ...EMPTY_INPUT, aimX: 50, aimZ: 0, fire: true }, TICK_DT);
    }
    expect(s.players[0].kills).toBe(1);
    expect(s.players[0].score).toBe(ZOMBIE.killScore);
    expect(s.zombies.find((z) => z.id === 99)).toBeUndefined();
    expect(s.events.some((e) => e.type === 'kill')).toBe(true);
  });

  it('zombies in contact damage the player and eventually end the game', () => {
    const s = createState(3);
    for (let t = 0; t < 60 * 120 && !s.gameOver; t++) {
      // Keep a zombie permanently on the player.
      if (s.zombies.length === 0 || s.zombies[0].hp <= 0) {
        s.zombies.unshift({ id: 1000 + t, kind: 'walker', x: 0.5, z: 0, prevX: 0.5, prevZ: 0, hp: 99, speed: 0, attackCooldown: 0, blinkTimer: 0, telegraph: 0, shootTimer: 0, lastHitBy: 0 });
      }
      step(s, EMPTY_INPUT, TICK_DT);
    }
    expect(s.gameOver).toBe(true);
    expect(s.players[0].hp).toBe(0);
  });
});
