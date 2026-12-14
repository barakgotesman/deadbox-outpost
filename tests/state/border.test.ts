import { describe, expect, it } from 'vitest';
import { ENEMIES, PLAYER, TICK_DT } from '../../shared/config/game';
import { ARENA } from '../../shared/engine/arena';
import { createState } from '../../shared/state/createState';
import { step } from '../../shared/state/step';
import { EMPTY_INPUT } from '../../shared/state/types';

/** The outcrop that reaches furthest into the arena along the east edge: the best one to walk into. */
const outcrop = ARENA.outcrops.filter((o) => o.x > 20 && Math.abs(o.z) < 30).sort((a, b) => a.x - a.radius - (b.x - b.radius))[0];

describe('the rock border', () => {
  it('stops the player: walking into an outcrop leaves them outside its circle', () => {
    expect(outcrop).toBeDefined();
    const s = createState(2);
    s.barrels = [];
    s.barrelTimer = 9999;
    s.pickupTimer = 9999;
    const p = s.players[0];
    p.hp = 1e6;
    // Start on the arena side of the outcrop, level with its centre, and walk straight at it.
    p.x = outcrop.x - outcrop.radius - 3;
    p.z = outcrop.z;
    p.prevX = p.x;
    p.prevZ = p.z;
    for (let i = 0; i < 240; i++) step(s, { ...EMPTY_INPUT, moveX: 1, aimX: p.x + 5, aimZ: p.z }, TICK_DT);
    expect(Math.hypot(p.x - outcrop.x, p.z - outcrop.z)).toBeGreaterThanOrEqual(outcrop.radius + PLAYER.radius - 1e-3);
    // They got right up to it: the rock really is in the way, not far off.
    expect(p.x).toBeGreaterThan(outcrop.x - outcrop.radius - 1.5);
  });

  it('never lets a zombie spawn or stand inside the rock', () => {
    const s = createState(8);
    s.barrels = [];
    s.barrelTimer = 9999;
    s.pickupTimer = 9999;
    s.players[0].hp = 1e6;
    s.time = 200;
    // Track the smallest gap between any zombie and any outcrop edge over the whole run, and assert once at the end:
    // thousands of expects in the loop would be slow.
    let tightest = Infinity;
    for (let t = 0; t < 900; t++) {
      step(s, EMPTY_INPUT, TICK_DT);
      for (const z of s.zombies) {
        for (const o of ARENA.outcrops) tightest = Math.min(tightest, Math.hypot(z.x - o.x, z.z - o.z) - o.radius - ENEMIES[z.kind].radius);
      }
    }
    expect(s.zombies.length).toBeGreaterThan(40);
    expect(tightest).toBeGreaterThanOrEqual(-0.05);
  });
});
