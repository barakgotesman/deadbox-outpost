import { describe, expect, it } from 'vitest';
import { BARRELS, COOP, ENEMIES, PICKUPS, PLAYER, REVIVE, TICK_DT } from '../../shared/config/game';
import { createState } from '../../shared/state/createState';
import { step } from '../../shared/state/step';
import { EMPTY_INPUT, type GameState, type InputSnapshot } from '../../shared/state/types';

/** Fires along +x. */
const FIRE_RIGHT: InputSnapshot = { ...EMPTY_INPUT, aimX: 500, aimZ: 0, fire: true };

/**
 * Builds a co-op state with no barrels, players placed explicitly and everyone facing +x.
 * @param count Number of players.
 * @param positions Start position of each player.
 */
function coop(count: number, positions: readonly (readonly [number, number])[]): GameState {
  const s = createState(3, count);
  s.barrels.length = 0;
  s.barrelTimer = 9999;
  s.pickupTimer = 9999;
  s.players.forEach((p, i) => {
    p.x = p.prevX = positions[i][0];
    p.z = p.prevZ = positions[i][1];
    p.dirX = 1;
    p.dirZ = 0;
  });
  return s;
}

/**
 * Adds a stationary enemy.
 * @param s State to add to.
 * @param id Enemy id.
 * @param x World x.
 * @param z World z.
 * @param hp Hit points.
 * @param speed Walking speed (0 for a target dummy).
 */
function addWalker(s: GameState, id: number, x: number, z: number, hp: number, speed = 0): void {
  s.zombies.push({ id, kind: 'walker', x, z, prevX: x, prevZ: z, hp, speed, attackCooldown: 0, lastHitBy: 0, blinkTimer: 0, telegraph: 0, shootTimer: 0 });
}

describe('co-op state', () => {
  it('creates up to four players, spread out, with their own stats', () => {
    const s = createState(5, 3);
    expect(s.players.map((p) => p.id)).toEqual([0, 1, 2]);
    expect(new Set(s.players.map((p) => `${p.x.toFixed(2)},${p.z.toFixed(2)}`)).size).toBe(3);
    for (const p of s.players) {
      expect(p.hp).toBe(PLAYER.maxHp);
      expect(p.connected).toBe(true);
      expect(p.unlocked).toEqual(['pistol']);
    }
    // Unlocks and combos are separate objects, not shared references.
    expect(s.players[0].unlocked).not.toBe(s.players[1].unlocked);
    expect(s.players[0].combo).not.toBe(s.players[1].combo);
  });

  it('clamps the player count to 1..max', () => {
    expect(createState(1, 0).players.length).toBe(1);
    expect(createState(1, 99).players.length).toBe(COOP.maxPlayers);
  });

  it('a single input still drives player 0 only', () => {
    const s = coop(2, [[0, 0], [5, 5]]);
    step(s, { ...EMPTY_INPUT, moveX: 1, aimX: 50, aimZ: 0 }, TICK_DT);
    expect(s.players[0].x).toBeGreaterThan(0);
    expect(s.players[1].x).toBe(5);
  });

  it('each player follows their own input', () => {
    const s = coop(2, [[0, 0], [5, 5]]);
    step(s, [{ ...EMPTY_INPUT, moveX: 1, aimX: 50, aimZ: 0 }, { ...EMPTY_INPUT, moveZ: -1, aimX: 5, aimZ: -50 }], TICK_DT);
    expect(s.players[0].x).toBeGreaterThan(0);
    expect(s.players[1].z).toBeLessThan(5);
    expect(s.players[1].x).toBe(5);
  });
});

describe('enemy targeting', () => {
  it('enemies chase the nearest living player', () => {
    const s = coop(2, [[0, -10], [15, 20]]);
    addWalker(s, 1, 0, 20, 3, 2);
    for (let t = 0; t < 60; t++) step(s, EMPTY_INPUT, TICK_DT);
    const z = s.zombies.find((e) => e.id === 1);
    // Player 1 is 15 m away, player 0 is 30 m away: it heads for +x, not -z.
    expect(z?.x).toBeGreaterThan(0.5);
    expect(z?.z).toBeGreaterThan(19);
  });

  it('ignores downed players', () => {
    const s = coop(2, [[0, 0], [30, 0]]);
    s.players[0].hp = 0;
    addWalker(s, 1, 10, 0, 3, 2);
    for (let t = 0; t < 60; t++) step(s, EMPTY_INPUT, TICK_DT);
    expect(s.zombies.find((e) => e.id === 1)?.x).toBeGreaterThan(11);
  });
});

describe('individual scoring', () => {
  it('credits a kill, its points and its combo to the shooter only', () => {
    const s = coop(2, [[0, 20], [0, 0]]);
    addWalker(s, 1, 4, 0, 1);
    step(s, [EMPTY_INPUT, FIRE_RIGHT], TICK_DT);
    expect(s.players[1].score).toBe(ENEMIES.walker.killScore);
    expect(s.players[1].kills).toBe(1);
    expect(s.players[1].combo.streak).toBe(1);
    expect(s.players[0].score).toBe(0);
    expect(s.players[0].kills).toBe(0);
    expect(s.players[0].combo.streak).toBe(0);
    const kill = s.events.find((e) => e.type === 'kill');
    expect(kill && kill.type === 'kill' && kill.player).toBe(1);
  });

  it('unlocks weapons per player', () => {
    const s = coop(2, [[0, 20], [0, 0]]);
    // Player 1 is one kill away from the next multiplier step.
    s.players[1].combo = { streak: 5, timer: 1.5, multiplier: 1 };
    addWalker(s, 1, 4, 0, 1);
    step(s, [EMPTY_INPUT, FIRE_RIGHT], TICK_DT);
    expect(s.players[1].unlocked).toContain('shotgun');
    expect(s.players[1].weapon).toBe('shotgun');
    expect(s.players[0].unlocked).toEqual(['pistol']);
    expect(s.players[0].weapon).toBe('pistol');
    expect(s.events.some((e) => e.type === 'unlock' && e.player === 1)).toBe(true);
  });

  it('credits barrel kills to whoever shot the barrel', () => {
    const s = coop(2, [[0, 20], [0, 0]]);
    s.barrels.push({ id: 90, x: 8, z: 0, radius: BARRELS.radius, hp: 1, fuse: -1, owner: 0 });
    addWalker(s, 1, 8, 3, 1);
    step(s, [EMPTY_INPUT, FIRE_RIGHT], TICK_DT);
    expect(s.players[1].kills).toBe(1);
    expect(s.players[0].kills).toBe(0);
  });
});

describe('friendly fire is off', () => {
  it('a barrel blast hurts only the player who shot it', () => {
    // Player 1 stands inside the blast (and on the line of fire); player 0 shoots from outside it.
    const s = coop(2, [[0, 0], [5.5, 0]]);
    s.players[1].dirX = 1;
    s.barrels.push({ id: 90, x: 8, z: 0, radius: BARRELS.radius, hp: 1, fuse: -1, owner: 0 });
    step(s, [FIRE_RIGHT, EMPTY_INPUT], TICK_DT);
    expect(s.events.some((e) => e.type === 'explosion')).toBe(true);
    // Bullets pass through teammates, so the barrel was hit; the teammate in the blast is unharmed.
    expect(s.players[1].hp).toBe(PLAYER.maxHp);
  });

  it('the shooter still takes blast damage', () => {
    const s = coop(2, [[0, 0], [30, 30]]);
    s.barrels.push({ id: 90, x: 3, z: 0, radius: BARRELS.radius, hp: 1, fuse: -1, owner: 0 });
    step(s, [FIRE_RIGHT, EMPTY_INPUT], TICK_DT);
    expect(s.players[0].hp).toBeLessThan(PLAYER.maxHp);
    expect(s.players[1].hp).toBe(PLAYER.maxHp);
  });
});

describe('difficulty scaling', () => {
  /**
   * Runs idle ticks with immortal players and returns the horde size.
   * @param players Players in the match.
   * @param connected How many of them are still connected.
   */
  const horde = (players: number, connected = players): number => {
    const s = createState(8, players);
    s.time = 60;
    s.players.forEach((p, i) => {
      p.hp = 1e6;
      p.connected = i < connected;
    });
    for (let t = 0; t < 200; t++) step(s, EMPTY_INPUT, TICK_DT);
    return s.zombies.length;
  };

  it('a bigger party faces a bigger horde, and leavers lower it again', () => {
    const solo = horde(1);
    const squad = horde(4);
    expect(squad).toBeGreaterThan(solo * 2);
    expect(horde(4, 2)).toBeLessThan(squad);
    expect(horde(4, 2)).toBeGreaterThan(solo);
  });

  it('never exceeds the scaled population cap', () => {
    const s = createState(8, 4);
    s.time = 5000;
    s.players.forEach((p) => (p.hp = 1e6));
    for (let t = 0; t < 400; t++) step(s, EMPTY_INPUT, TICK_DT);
    expect(s.zombies.length).toBeLessThanOrEqual(310);
  });
});

describe('spectating', () => {
  it('the match continues until every player is down', () => {
    const s = coop(2, [[0, 0], [5, 5]]);
    s.players[0].hp = 0;
    step(s, EMPTY_INPUT, TICK_DT);
    expect(s.gameOver).toBe(false);
    s.players[1].hp = 0;
    step(s, EMPTY_INPUT, TICK_DT);
    expect(s.gameOver).toBe(true);
    expect(s.events.some((e) => e.type === 'gameOver')).toBe(true);
  });

  it('a downed player cannot move or shoot', () => {
    const s = coop(2, [[0, 0], [5, 5]]);
    s.players[0].hp = 0;
    step(s, [{ ...FIRE_RIGHT, moveX: 1 }, EMPTY_INPUT], TICK_DT);
    expect(s.players[0].x).toBe(0);
    expect(s.events.some((e) => e.type === 'shot')).toBe(false);
  });

  it('a downed player cannot collect health boxes', () => {
    const s = coop(2, [[0, 0], [30, 30]]);
    s.players[0].hp = 0;
    s.pickups.push({ id: 91, x: 0, z: 0, life: 10 });
    step(s, EMPTY_INPUT, TICK_DT);
    expect(s.pickups.length).toBe(1);
    expect(s.players[0].hp).toBe(0);
  });
});

describe('health boxes in co-op', () => {
  it('heal the hurt player who reaches them, not a healthy one', () => {
    const s = coop(2, [[0, 0], [30, 30]]);
    s.players[1].hp = 40;
    s.pickups.push({ id: 91, x: 0, z: 0, life: 10 }, { id: 92, x: 30, z: 30, life: 10 });
    step(s, EMPTY_INPUT, TICK_DT);
    // Player 0 is at full health and stands on box 91, so it stays; player 1 takes box 92.
    expect(s.pickups.map((p) => p.id)).toEqual([91]);
    expect(s.players[1].hp).toBe(40 + PICKUPS.healAmount);
    expect(s.events.some((e) => e.type === 'heal' && e.player === 1)).toBe(true);
  });

  it('spawn near the most hurt player', () => {
    const s = coop(2, [[-30, -30], [30, 30]]);
    s.players[0].hp = 60;
    s.players[1].hp = 20;
    s.pickupTimer = 0;
    step(s, EMPTY_INPUT, TICK_DT);
    expect(s.pickups.length).toBe(1);
    const pk = s.pickups[0];
    expect(Math.hypot(pk.x - 30, pk.z - 30)).toBeLessThan(Math.hypot(pk.x + 30, pk.z + 30));
  });
});

describe('determinism', () => {
  it('same seed and inputs give the same state for four players', () => {
    /**
     * Runs a short four-player match with scripted inputs.
     * @param seed RNG seed.
     */
    const run = (seed: number): string => {
      const s = createState(seed, 4);
      for (let t = 0; t < 240; t++) {
        const inputs = s.players.map((_, i): InputSnapshot => ({
          moveX: Math.sin(t / 30 + i),
          moveZ: Math.cos(t / 40 + i),
          aimX: 20 * Math.sin(i),
          aimZ: 20 * Math.cos(i),
          fire: t % 3 === 0,
          selectWeapon: null,
        }));
        step(s, inputs, TICK_DT);
        s.events.length = 0;
      }
      return JSON.stringify(s);
    };
    expect(run(11)).toBe(run(11));
    expect(run(11)).not.toBe(run(12));
  });
});

describe('revive (second chance)', () => {
  /**
   * Co-op state where player 0 is down at the origin and player 1 stands at the given spot.
   * @param helperX Helper's x (the downed player is at 0,0).
   */
  function downedScene(helperX: number): GameState {
    const s = coop(2, [[0, 0], [helperX, 0]]);
    s.players[0].hp = 0;
    return s;
  }

  /**
   * Runs ticks.
   * @param s State.
   * @param seconds Simulated seconds.
   */
  function run(s: GameState, seconds: number): void {
    for (let t = 0; t < Math.round(seconds / TICK_DT); t++) step(s, EMPTY_INPUT, TICK_DT);
  }

  it('a teammate standing in the zone for 3 seconds revives the player at 70% hp', () => {
    const s = downedScene(1);
    run(s, REVIVE.durationSec + 0.2);
    expect(s.players[0].hp).toBeCloseTo(PLAYER.maxHp * REVIVE.hpFraction);
    expect(s.players[0].downed).toBe(false);
    expect(s.players[0].revivesLeft).toBe(0);
    expect(s.events.some((e) => e.type === 'revive' && e.player === 0)).toBe(true);
  });

  it('does not revive when the teammate is outside the zone', () => {
    const s = downedScene(REVIVE.radius + 2);
    run(s, REVIVE.durationSec + 1);
    expect(s.players[0].hp).toBe(0);
    expect(s.players[0].reviveProgress).toBe(0);
  });

  it('progress drains when the teammate walks away', () => {
    const s = downedScene(1);
    run(s, 1.5);
    const before = s.players[0].reviveProgress;
    expect(before).toBeGreaterThan(0.4);
    s.players[1].x = s.players[1].prevX = 30;
    run(s, 0.5);
    expect(s.players[0].reviveProgress).toBeLessThan(before);
  });

  it('only one revive per player: going down again is final', () => {
    const s = downedScene(1);
    run(s, REVIVE.durationSec + 0.2);
    s.players[0].hp = 0;
    run(s, REVIVE.durationSec + 0.5);
    expect(s.players[0].hp).toBe(0);
    expect(s.players[0].downed).toBe(false);
  });

  it('bleeds out when nobody comes, ending the second chance', () => {
    const s = downedScene(30);
    // Keep the far-away helper alive through the wait so zombies do not end the run first.
    s.players[1].hp = 1e6;
    run(s, REVIVE.bleedOutSec + 1);
    expect(s.players[0].downed).toBe(false);
    expect(s.players[0].revivesLeft).toBe(0);
    // A late teammate can no longer revive.
    s.players[1].x = s.players[1].prevX = 1;
    run(s, REVIVE.durationSec + 0.5);
    expect(s.players[0].hp).toBe(0);
  });

  it('a downed player is not attacked by zombies and does not keep a solo run alive', () => {
    const solo = createState(3, 1);
    solo.players[0].hp = 0;
    step(solo, EMPTY_INPUT, TICK_DT);
    expect(solo.gameOver).toBe(true);
  });

  it('a player who left cannot be revived', () => {
    const s = downedScene(1);
    s.players[0].connected = false;
    run(s, REVIVE.durationSec + 0.5);
    expect(s.players[0].hp).toBe(0);
    expect(s.players[0].downed).toBe(false);
  });
});
