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

describe('rock border', () => {
  const map = generateMap(MAP.seed);
  const c = MAP.outcrops;

  /**
   * How far into the arena an outcrop's edge reaches, measured along the nearest edge axis.
   * @param o Outcrop circle.
   */
  const reach = (o: { x: number; z: number; radius: number }): number => ARENA_HALF_SIZE - (Math.max(Math.abs(o.x), Math.abs(o.z)) - o.radius);

  it('has outcrops on every side and in every corner, and is deterministic', () => {
    expect(JSON.stringify(generateMap(MAP.seed).outcrops)).toBe(JSON.stringify(map.outcrops));
    const sides = { east: 0, west: 0, south: 0, north: 0 };
    for (const o of map.outcrops) {
      if (Math.abs(o.x) < ARENA_HALF_SIZE - 10 && Math.abs(o.z) < ARENA_HALF_SIZE - 10) continue;
      if (o.x > ARENA_HALF_SIZE - 10 && Math.abs(o.z) < ARENA_HALF_SIZE - c.cornerRadius) sides.east++;
      if (o.x < -(ARENA_HALF_SIZE - 10) && Math.abs(o.z) < ARENA_HALF_SIZE - c.cornerRadius) sides.west++;
      if (o.z > ARENA_HALF_SIZE - 10 && Math.abs(o.x) < ARENA_HALF_SIZE - c.cornerRadius) sides.south++;
      if (o.z < -(ARENA_HALF_SIZE - 10) && Math.abs(o.x) < ARENA_HALF_SIZE - c.cornerRadius) sides.north++;
    }
    for (const n of Object.values(sides)) expect(n).toBeGreaterThanOrEqual(2);
    expect(map.outcrops.filter((o) => o.radius === c.cornerRadius)).toHaveLength(4);
  });

  it('juts into the arena by an uneven amount but never reaches the middle', () => {
    const reaches = map.outcrops.map(reach);
    // Every outcrop pokes inside the edge line, none further than its configured reach (plus rounding).
    for (const r of reaches) {
      expect(r).toBeGreaterThanOrEqual(c.reachMin - 1e-6);
      expect(r).toBeLessThanOrEqual(Math.max(c.reachMax, c.cornerReach) + 1e-6);
    }
    // The depth varies, which is what makes the border irregular and not a straight wall.
    expect(Math.max(...reaches) - Math.min(...reaches)).toBeGreaterThan(2);
    for (const o of map.outcrops) expect(Math.hypot(o.x, o.z) - o.radius).toBeGreaterThan(MAP.safeRadius + 20);
  });

  it('keeps trees, rocks and decor out of the outcrops', () => {
    for (const o of map.outcrops) {
      for (const t of map.obstacles) expect(Math.hypot(t.x - o.x, t.z - o.z)).toBeGreaterThanOrEqual(o.radius + t.radius);
      for (const d of map.decor) expect(Math.hypot(d.x - o.x, d.z - o.z)).toBeGreaterThanOrEqual(o.radius);
    }
  });

  it('keeps the forest outside the rock band', () => {
    for (const t of map.outerTrees) {
      expect(Math.max(Math.abs(t.x), Math.abs(t.z))).toBeGreaterThanOrEqual(ARENA_HALF_SIZE + MAP.rockBand);
      expect(Math.max(Math.abs(t.x), Math.abs(t.z))).toBeLessThanOrEqual(ARENA_HALF_SIZE + MAP.forestDepth);
    }
  });
});
