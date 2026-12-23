import { describe, expect, it } from 'vitest';
import { PLAYER, TICK_DT } from '../../shared/config/game';
import { step } from '../../shared/state/step';
import type { GameEvent } from '../../shared/state/types';
import { DEMO_IDS, DEMOS, type DemoId } from '../../src/game/session/demoScenarios';

/** What happened over one full pass of a clip. */
interface Outcome {
  types: Set<string>;
  kills: number;
  maxProjectiles: number;
  maxZombies: number;
  baseHpEnd: number | null;
  baseHpStart: number | null;
  structuresEnd: number;
  playerAlive: boolean;
}

/**
 * Plays a clip headless for its whole length, the way `DemoSession` does (invulnerable player, no rendering).
 * @param id Clip id.
 * @returns A summary of what the clip showed.
 */
function play(id: DemoId): Outcome {
  const run = DEMOS[id]();
  const { state } = run;
  const out: Outcome = {
    types: new Set(),
    kills: 0,
    maxProjectiles: 0,
    maxZombies: 0,
    baseHpEnd: null,
    baseHpStart: state.base?.hp ?? null,
    structuresEnd: 0,
    playerAlive: true,
  };
  for (let t = 0; t < run.seconds; t += TICK_DT) {
    step(state, run.tick(t), TICK_DT);
    state.players[0].hp = PLAYER.maxHp;
    for (const e of state.events as GameEvent[]) {
      out.types.add(e.type);
      if (e.type === 'kill') out.kills++;
    }
    state.events.length = 0;
    out.maxProjectiles = Math.max(out.maxProjectiles, state.projectiles.length);
    out.maxZombies = Math.max(out.maxZombies, state.zombies.length);
  }
  out.baseHpEnd = state.base?.hp ?? null;
  out.structuresEnd = state.structures.length;
  out.playerAlive = !state.gameOver;
  return out;
}

describe('Field guide demo clips', () => {
  it('has a clip for every enemy and every Defence building', () => {
    expect([...DEMO_IDS].sort()).toEqual(['barrel', 'barricade', 'base', 'flicker', 'heavy', 'lobber', 'mgTurret', 'mine', 'rocketTurret', 'runner', 'spikes', 'walker'].sort());
  });

  it.each(DEMO_IDS)('%s plays through without ending the run or throwing', (id) => {
    const o = play(id);
    expect(o.playerAlive).toBe(true);
    expect(o.maxZombies).toBeGreaterThan(0);
  });

  it('is deterministic: the same clip plays out the same way every time', () => {
    for (const id of DEMO_IDS) {
      const a = play(id);
      const b = play(id);
      expect([...a.types].sort(), id).toEqual([...b.types].sort());
      expect(a.kills, id).toBe(b.kills);
    }
  });

  it('walker, runner and heavy clips end with the enemy being shot down', () => {
    expect(play('walker').kills).toBeGreaterThanOrEqual(2);
    expect(play('runner').kills).toBeGreaterThanOrEqual(2);
    expect(play('heavy').kills).toBeGreaterThanOrEqual(1);
  });

  it('flicker clip shows the teleport', () => {
    expect(play('flicker').types.has('blink')).toBe(true);
  });

  it('lobber clip shows thrown projectiles', () => {
    expect(play('lobber').maxProjectiles).toBeGreaterThan(0);
  });

  it('barricade clip: enemies are held at the wall and killed', () => {
    const o = play('barricade');
    expect(o.structuresEnd).toBeGreaterThan(0);
    expect(o.types.has('structureHit')).toBe(true);
    expect(o.kills).toBeGreaterThanOrEqual(3);
  });

  it('machine-gun turret clip: the turret fires and kills a stream of enemies', () => {
    const o = play('mgTurret');
    expect(o.types.has('turretShot')).toBe(true);
    expect(o.kills).toBeGreaterThanOrEqual(8);
  });

  it('rocket turret clip: rockets explode on the clumps', () => {
    const o = play('rocketTurret');
    expect(o.types.has('rocket')).toBe(true);
    expect(o.types.has('explosion')).toBe(true);
    expect(o.kills).toBeGreaterThanOrEqual(7);
  });

  it('barrel clip: the barrel explodes among the enemies', () => {
    const o = play('barrel');
    expect(o.types.has('explosion')).toBe(true);
    expect(o.kills).toBeGreaterThanOrEqual(4);
  });

  it('base clip: enemies hit the house', () => {
    const o = play('base');
    expect(o.types.has('structureHit')).toBe(true);
    expect(o.baseHpEnd ?? 0).toBeLessThan(o.baseHpStart ?? 0);
  });
});
