import { describe, expect, it } from 'vitest';
import { AUDIO } from '../../shared/config/audio';
import { PLAYER } from '../../shared/config/game';
import { createState } from '../../shared/state/createState';
import type { GameState, Zombie } from '../../shared/state/types';
import {
  crowdIntensity,
  dangerLevel,
  heartbeatState,
  IntensitySmoother,
  layerGains,
  muffleCutoff,
  readAdaptiveInput,
} from '../../src/services/audio/adaptiveAudio';

/**
 * Adds enemies around a point.
 * @param s State to change.
 * @param count How many to add.
 * @param x Centre x.
 * @param z Centre z.
 * @param kind Enemy kind.
 */
function addZombies(s: GameState, count: number, x: number, z: number, kind: Zombie['kind'] = 'walker'): void {
  for (let i = 0; i < count; i++) {
    s.zombies.push({ id: 1000 + s.zombies.length, kind, x, z, prevX: x, prevZ: z, hp: 3, speed: 1, attackCooldown: 0, lastHitBy: 0, blinkTimer: 0, telegraph: 0, shootTimer: 0 });
  }
}

describe('crowd intensity', () => {
  it('is calm with nobody around and full with a big crowd close by', () => {
    const s = createState(1, 1);
    s.zombies.length = 0;
    expect(crowdIntensity(s, 0, 0)).toBe(0);
    addZombies(s, 60, 5, 5);
    expect(crowdIntensity(s, 0, 0)).toBe(1);
  });

  it('ignores enemies beyond the radius', () => {
    const s = createState(1, 1);
    s.zombies.length = 0;
    addZombies(s, 60, AUDIO.adaptive.radius + 5, 0);
    expect(crowdIntensity(s, 0, 0)).toBe(0);
  });

  it('counts a heavy for more than a walker', () => {
    const a = createState(1, 1);
    a.zombies.length = 0;
    addZombies(a, 5, 3, 0, 'walker');
    const b = createState(1, 1);
    b.zombies.length = 0;
    addZombies(b, 5, 3, 0, 'heavy');
    expect(crowdIntensity(b, 0, 0)).toBeGreaterThan(crowdIntensity(a, 0, 0));
  });
});

describe('readAdaptiveInput', () => {
  it('reports health as a fraction and the crowd around the local player', () => {
    const s = createState(1, 1);
    s.zombies.length = 0;
    const me = s.players[0];
    me.hp = PLAYER.maxHp / 4;
    addZombies(s, 20, me.x + 3, me.z);
    const input = readAdaptiveInput(s, 0);
    expect(input.healthFraction).toBeCloseTo(0.25);
    expect(input.intensity).toBeCloseTo(0.5);
  });

  it('is quiet once the match is over, so the game-over sting stands alone', () => {
    const s = createState(1, 1);
    s.players[0].hp = 1;
    addZombies(s, 60, s.players[0].x, s.players[0].z);
    s.gameOver = true;
    expect(readAdaptiveInput(s, 0)).toEqual({ intensity: 0, healthFraction: 1 });
  });

  it('keeps the music calm during a Defence build break but still reports health', () => {
    const s = createState(1, 1, 'defence');
    s.zombies.length = 0;
    addZombies(s, 60, s.players[0].x, s.players[0].z);
    s.players[0].hp = 10;
    if (s.wave) s.wave.phase = 'build';
    const input = readAdaptiveInput(s, 0);
    expect(input.intensity).toBe(0);
    expect(input.healthFraction).toBeCloseTo(0.1);
  });
});

describe('layers', () => {
  it('always plays calm and brings in pulse, then peak, as intensity grows', () => {
    expect(layerGains(0)).toEqual([1, 0, 0]);
    const mid = layerGains(0.3);
    expect(mid[0]).toBe(1);
    expect(mid[1]).toBeGreaterThan(0);
    expect(mid[2]).toBe(0);
    expect(layerGains(1)).toEqual([1, 1, 1]);
  });

  it('only ever increases each layer as intensity rises', () => {
    let last = layerGains(0);
    for (let i = 1; i <= 20; i++) {
      const g = layerGains(i / 20);
      for (let k = 0; k < 3; k++) expect(g[k]).toBeGreaterThanOrEqual(last[k]);
      last = g;
    }
  });
});

describe('intensity smoother', () => {
  it('rises faster than it falls', () => {
    const up = new IntensitySmoother();
    const riseAfterOneSecond = up.update(1, 1);
    const down = new IntensitySmoother();
    down.update(1, 10);
    const fallAfterOneSecond = 1 - down.update(0, 1);
    expect(riseAfterOneSecond).toBeGreaterThan(fallAfterOneSecond);
  });

  it('settles on the target and restarts calm after a reset', () => {
    const sm = new IntensitySmoother();
    expect(sm.update(0.8, 60)).toBeCloseTo(0.8);
    sm.reset();
    expect(sm.update(0, 1)).toBe(0);
  });
});

describe('low-health audio', () => {
  it('has no danger at or above the threshold and full danger at zero health', () => {
    expect(dangerLevel(1)).toBe(0);
    expect(dangerLevel(AUDIO.lowHealth.threshold)).toBe(0);
    expect(dangerLevel(0)).toBe(1);
    expect(dangerLevel(AUDIO.lowHealth.threshold / 2)).toBeCloseTo(0.5);
  });

  it('is silent with no danger and gets louder and faster as danger grows', () => {
    expect(heartbeatState(0).gain).toBe(0);
    const low = heartbeatState(0.2);
    const high = heartbeatState(1);
    expect(low.gain).toBeGreaterThan(0);
    expect(high.gain).toBeGreaterThan(low.gain);
    expect(high.gain).toBeLessThanOrEqual(1);
    expect(high.rate).toBeCloseTo(AUDIO.lowHealth.rateMax);
    expect(low.rate).toBeLessThan(high.rate);
  });

  it('leaves the sound open with no danger and closes the filter as danger grows', () => {
    expect(muffleCutoff(0)).toBeCloseTo(AUDIO.lowHealth.cutoffOpen);
    expect(muffleCutoff(1)).toBeCloseTo(AUDIO.lowHealth.cutoffClosed);
    expect(muffleCutoff(0.5)).toBeLessThan(muffleCutoff(0.25));
  });
});
