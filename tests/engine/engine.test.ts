import { describe, expect, it } from 'vitest';
import { COMBO } from '../../shared/config/game';
import { rayCircle, resolveStatic } from '../../shared/engine/collision';
import { createCombo, multiplierFor, registerKill, tickCombo } from '../../shared/engine/combo';
import { createRng, nextFloat } from '../../shared/engine/rng';
import { SpatialGrid } from '../../shared/engine/spatialGrid';

describe('rng', () => {
  it('is deterministic per seed and within [0,1)', () => {
    const a = createRng(5);
    const b = createRng(5);
    for (let i = 0; i < 100; i++) {
      const v = nextFloat(a);
      expect(v).toBe(nextFloat(b));
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('collision', () => {
  const rock = [{ x: 0, z: 0, radius: 2, kind: 'rock' as const, variant: 0 }];

  it('pushes a circle out of an obstacle', () => {
    const p = { x: 1, z: 0 };
    resolveStatic(p, 0.5, rock, 100);
    expect(Math.hypot(p.x, p.z)).toBeCloseTo(2.5);
  });

  it('handles a mover exactly at the obstacle centre', () => {
    const p = { x: 0, z: 0 };
    resolveStatic(p, 0.5, rock, 100);
    expect(Number.isFinite(p.x)).toBe(true);
    expect(Math.hypot(p.x, p.z)).toBeCloseTo(2.5);
  });

  it('clamps inside the arena', () => {
    const p = { x: 500, z: -500 };
    resolveStatic(p, 0.5, [], 10);
    expect(p).toEqual({ x: 9.5, z: -9.5 });
  });

  it('ray hits a circle ahead and misses one behind', () => {
    expect(rayCircle(0, 0, 1, 0, 5, 0, 1)).toBeCloseTo(4);
    expect(rayCircle(0, 0, 1, 0, -5, 0, 1)).toBe(-1);
    expect(rayCircle(0, 0, 1, 0, 5, 3, 1)).toBe(-1);
  });
});

describe('combo', () => {
  it('raises the multiplier every killsPerStep and caps it', () => {
    expect(multiplierFor(1)).toBe(1);
    expect(multiplierFor(COMBO.killsPerStep)).toBe(1);
    expect(multiplierFor(COMBO.killsPerStep + 1)).toBe(2);
    expect(multiplierFor(10_000)).toBe(COMBO.maxMultiplier);
  });

  it('continues within the window and resets after it', () => {
    const c = createCombo();
    registerKill(c);
    registerKill(c);
    expect(c.streak).toBe(2);
    tickCombo(c, COMBO.window + 0.01);
    expect(c.streak).toBe(0);
    expect(c.multiplier).toBe(1);
    registerKill(c);
    expect(c.streak).toBe(1);
  });
});

describe('spatial grid', () => {
  it('returns nearby items and skips far ones', () => {
    const g = new SpatialGrid(2);
    g.insert(0, 0.5, 0.5);
    g.insert(1, 2.5, 0.5);
    g.insert(2, 30, 30);
    const seen: number[] = [];
    g.forNeighbours(0.5, 0.5, (i) => seen.push(i));
    expect(seen.sort()).toEqual([0, 1]);
  });
});
