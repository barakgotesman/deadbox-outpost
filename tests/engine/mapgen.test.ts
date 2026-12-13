import { describe, expect, it } from 'vitest';
import { ARENA_HALF_SIZE, MAP } from '../../shared/config/game';
import { generateMap } from '../../shared/engine/mapgen';

describe('mapgen', () => {
  const map = generateMap(MAP.seed);

  it('is deterministic per seed', () => {
    expect(JSON.stringify(generateMap(MAP.seed))).toBe(JSON.stringify(map));
    expect(JSON.stringify(generateMap(MAP.seed + 1))).not.toBe(JSON.stringify(map));
  });

  it('keeps the player start area clear and obstacles inside the arena', () => {
    for (const o of map.obstacles) {
      expect(Math.hypot(o.x, o.z)).toBeGreaterThanOrEqual(MAP.safeRadius);
      expect(Math.abs(o.x) + o.radius).toBeLessThanOrEqual(ARENA_HALF_SIZE);
      expect(Math.abs(o.z) + o.radius).toBeLessThanOrEqual(ARENA_HALF_SIZE);
    }
  });

  it('never overlaps obstacles and leaves room to walk between them', () => {
    for (let i = 0; i < map.obstacles.length; i++) {
      for (let j = i + 1; j < map.obstacles.length; j++) {
        const a = map.obstacles[i];
        const b = map.obstacles[j];
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(a.radius + b.radius + MAP.spacing - 1e-9);
      }
    }
  });

  it('places the requested amount of main features', () => {
    expect(map.obstacles.filter((o) => o.kind === 'tree').length).toBeGreaterThan(MAP.trees * 0.8);
    expect(map.obstacles.filter((o) => o.kind === 'rock').length).toBeGreaterThan(MAP.rocks * 0.8);
    expect(map.outerTrees.length).toBe(MAP.outerTrees);
  });
});
