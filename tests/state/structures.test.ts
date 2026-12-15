import { describe, expect, it } from 'vitest';
import { BARREL_BUILD, DEFENCE, STRUCTURES } from '../../shared/config/defence';
import { ARENA_HALF_SIZE, ENEMIES, TICK_DT, type EnemyKind } from '../../shared/config/game';
import { applyBuild, canPlace, snapToGrid } from '../../shared/engine/structures';
import { createState } from '../../shared/state/createState';
import { step } from '../../shared/state/step';
import { EMPTY_INPUT, type GameState, type Zombie } from '../../shared/state/types';

/**
 * A quiet Defence state with no starting structures, so tests control exactly what stands.
 * @returns The state.
 */
function bare(): GameState {
  const s = createState(9, 1, 'defence');
  s.barrels = [];
  s.barrelTimer = 9999;
  s.pickupTimer = 9999;
  s.structures = [];
  s.wave!.timer = 9999;
  return s;
}

/**
 * Adds a stationary zombie.
 * @param s State.
 * @param x World x.
 * @param z World z.
 * @param kind Enemy kind.
 * @returns The zombie.
 */
function addZombie(s: GameState, x: number, z: number, kind: EnemyKind = 'walker'): Zombie {
  const z0: Zombie = {
    id: s.nextId++, kind, x, z, prevX: x, prevZ: z, hp: ENEMIES[kind].hp, speed: 0, attackCooldown: 0,
    lastHitBy: 0, blinkTimer: 0, telegraph: 0, shootTimer: 0,
  };
  s.zombies.push(z0);
  return z0;
}

/**
 * Runs ticks with no input.
 * @param s State.
 * @param n Tick count.
 */
function run(s: GameState, n: number): void {
  for (let i = 0; i < n; i++) step(s, EMPTY_INPUT, TICK_DT);
}

/** A free cell close to the player's start (just south of the house). */
const FREE = { x: -1.8, z: 5.4 };

describe('building anywhere, barrels and free stock', () => {
  it('lets a player build far from the base, as long as they are within reach', () => {
    const s = bare();
    const p = s.players[0];
    p.x = 30;
    p.z = 30;
    expect(canPlace(s, p, 'mgTurret', 32.4, 30.6)).toMatchObject({ ok: true });
    expect(canPlace(s, p, 'mgTurret', 10, 10)).toMatchObject({ ok: false, reason: 'far' });
  });

  it('buys a barrel into the barrel list and charges money', () => {
    const s = bare();
    const p = s.players[0];
    p.money = 100;
    applyBuild(s, p, { kind: 'place', structure: 'barrel', ...FREE });
    expect(s.barrels).toHaveLength(1);
    expect(s.barrels[0]).toMatchObject({ bought: true, fuse: -1, owner: p.id });
    expect(s.structures).toHaveLength(0);
    expect(p.money).toBe(100 - BARREL_BUILD.cost);
  });

  it('spends free stock before money, then falls back to money', () => {
    const s = bare();
    const p = s.players[0];
    p.money = 0;
    p.buildStock = { mgTurret: 1 };
    expect(canPlace(s, p, 'mgTurret', FREE.x, FREE.z)).toMatchObject({ ok: true, cost: 0, free: true });
    applyBuild(s, p, { kind: 'place', structure: 'mgTurret', ...FREE });
    expect(s.structures).toHaveLength(1);
    expect(p.money).toBe(0);
    expect(p.buildStock.mgTurret).toBe(0);
    expect(canPlace(s, p, 'mgTurret', FREE.x + 3.6, FREE.z)).toMatchObject({ ok: false, reason: 'money' });
  });
});

describe('placement rules', () => {
  it('snaps to the build grid', () => {
    expect(snapToGrid(1.0)).toBeCloseTo(1.8);
    expect(snapToGrid(-0.4)).toBe(0);
    const r = canPlace(bare(), bare().players[0], 'barricade', FREE.x + 0.3, FREE.z - 0.2);
    expect(r.ok && Math.abs(r.x - FREE.x) < 1e-9 && Math.abs(r.z - FREE.z) < 1e-9).toBe(true);
  });

  it('accepts a free cell near the player and base', () => {
    const s = bare();
    expect(canPlace(s, s.players[0], 'barricade', FREE.x, FREE.z)).toMatchObject({ ok: true, cost: STRUCTURES.barricade.cost });
  });

  it('refuses on top of the house, an occupied cell, or a standing player', () => {
    const s = bare();
    const p = s.players[0];
    expect(canPlace(s, p, 'barricade', 0, 0)).toMatchObject({ ok: false, reason: 'blocked' });
    applyBuild(s, p, { kind: 'place', structure: 'barricade', ...FREE });
    expect(canPlace(s, p, 'barricade', FREE.x, FREE.z)).toMatchObject({ ok: false, reason: 'blocked' });
    expect(canPlace(s, p, 'barricade', snapToGrid(p.x), snapToGrid(p.z))).toMatchObject({ ok: false, reason: 'blocked' });
  });

  it('refuses outside the arena, out of reach, without money, when dead, and in Classic', () => {
    const s = bare();
    const p = s.players[0];
    expect(canPlace(s, p, 'barricade', ARENA_HALF_SIZE + 10, 0)).toMatchObject({ ok: false, reason: 'far' });
    p.x = 0;
    p.z = 14;
    expect(canPlace(s, p, 'barricade', 0, -9)).toMatchObject({ ok: false, reason: 'far' });
    p.z = 4.8;
    p.money = STRUCTURES.barricade.cost - 1;
    expect(canPlace(s, p, 'barricade', FREE.x, FREE.z)).toMatchObject({ ok: false, reason: 'money' });
    p.money = 999;
    p.hp = 0;
    expect(canPlace(s, p, 'barricade', FREE.x, FREE.z)).toMatchObject({ ok: false, reason: 'dead' });
    const c = createState(1);
    expect(canPlace(c, c.players[0], 'barricade', 1.8, 1.8)).toMatchObject({ ok: false, reason: 'mode' });
  });

  it('refuses garbage coordinates', () => {
    const s = bare();
    expect(canPlace(s, s.players[0], 'barricade', NaN, 0)).toMatchObject({ ok: false, reason: 'invalid' });
  });
});

describe('building, selling and repairing', () => {
  it('place charges the cost, creates the structure for its owner and emits an event', () => {
    const s = bare();
    const p = s.players[0];
    const before = p.money;
    applyBuild(s, p, { kind: 'place', structure: 'mgTurret', ...FREE });
    expect(s.structures).toHaveLength(1);
    expect(s.structures[0]).toMatchObject({ kind: 'mgTurret', owner: p.id, hp: STRUCTURES.mgTurret.hp });
    expect(p.money).toBe(before - STRUCTURES.mgTurret.cost);
    expect(s.events.some((e) => e.type === 'built')).toBe(true);
  });

  it('a refused placement costs nothing', () => {
    const s = bare();
    const p = s.players[0];
    p.money = 10;
    applyBuild(s, p, { kind: 'place', structure: 'rocketTurret', ...FREE });
    expect(s.structures).toHaveLength(0);
    expect(p.money).toBe(10);
  });

  it('sell refunds part of the cost, only to the owner', () => {
    const s = bare();
    const p = s.players[0];
    applyBuild(s, p, { kind: 'place', structure: 'barricade', ...FREE });
    const id = s.structures[0].id;
    s.players.push({ ...p, id: 1 });
    applyBuild(s, s.players[1], { kind: 'sell', id });
    expect(s.structures).toHaveLength(1);
    const before = p.money;
    applyBuild(s, p, { kind: 'sell', id });
    expect(s.structures).toHaveLength(0);
    expect(p.money).toBe(before + Math.floor(STRUCTURES.barricade.cost * DEFENCE.sellRefund));
  });

  it('repair restores a chunk of HP for money, anyone can repair, and it stops at the limit', () => {
    const s = bare();
    const p = s.players[0];
    applyBuild(s, p, { kind: 'place', structure: 'barricade', ...FREE });
    const wall = s.structures[0];
    wall.hp = 50;
    const money = p.money;
    applyBuild(s, p, { kind: 'repair', id: wall.id });
    expect(wall.hp).toBeGreaterThan(50);
    expect(wall.hp).toBeLessThanOrEqual(50 + STRUCTURES.barricade.hp * DEFENCE.repairChunk);
    expect(p.money).toBeLessThan(money);
    p.money = 0;
    const hp = wall.hp;
    applyBuild(s, p, { kind: 'repair', id: wall.id });
    expect(wall.hp).toBe(hp);
  });

  it('cannot repair the base with money', () => {
    const s = bare();
    s.base!.hp = 500;
    const money = s.players[0].money;
    // The base is not a structure; no id (not even 0) reaches it.
    for (const id of [0, 1, -1]) applyBuild(s, s.players[0], { kind: 'repair', id });
    expect(s.base!.hp).toBe(500);
    expect(s.players[0].money).toBe(money);
  });
});

describe('turrets', () => {
  it('a machine-gun turret shoots enemies in range and pays its owner', () => {
    const s = bare();
    const p = s.players[0];
    applyBuild(s, p, { kind: 'place', structure: 'mgTurret', ...FREE });
    const turret = s.structures[0];
    turret.cooldown = 0;
    const z = addZombie(s, turret.x, turret.z + 6);
    z.hp = 2;
    const before = p.money;
    run(s, 40);
    expect(s.zombies).toHaveLength(0);
    expect(p.money).toBe(before + ENEMIES.walker.bounty);
    expect(s.events.some((e) => e.type === 'turretShot')).toBe(true);
  });

  it('ignores enemies out of range', () => {
    const s = bare();
    applyBuild(s, s.players[0], { kind: 'place', structure: 'mgTurret', ...FREE });
    s.structures[0].cooldown = 0;
    const z = addZombie(s, FREE.x, FREE.z + STRUCTURES.mgTurret.range + 8);
    run(s, 30);
    expect(z.hp).toBe(ENEMIES.walker.hp);
  });

  it('shoots over friendly barricades', () => {
    const s = bare();
    const p = s.players[0];
    applyBuild(s, p, { kind: 'place', structure: 'mgTurret', ...FREE });
    applyBuild(s, p, { kind: 'place', structure: 'barricade', x: FREE.x, z: FREE.z + 1.8 });
    s.structures[0].cooldown = 0;
    const z = addZombie(s, FREE.x, FREE.z + 8);
    run(s, 60);
    expect(z.hp).toBeLessThan(ENEMIES.walker.hp);
  });

  it('a rocket turret hits a whole group with one blast', () => {
    const s = bare();
    const p = s.players[0];
    p.money = 999;
    applyBuild(s, p, { kind: 'place', structure: 'rocketTurret', ...FREE });
    s.structures[0].cooldown = 0;
    const group = [addZombie(s, FREE.x, FREE.z + 10), addZombie(s, FREE.x + 1, FREE.z + 10), addZombie(s, FREE.x - 1, FREE.z + 10.5)];
    run(s, 2);
    for (const z of group) expect(z.hp).toBeLessThan(ENEMIES.walker.hp);
    expect(s.events.some((e) => e.type === 'rocket')).toBe(true);
  });

  it('turret kills credit the turret owner even when the player is far away', () => {
    const s = bare();
    const p = s.players[0];
    applyBuild(s, p, { kind: 'place', structure: 'mgTurret', ...FREE });
    p.x = -10;
    p.z = 10;
    s.structures[0].cooldown = 0;
    const z = addZombie(s, FREE.x, FREE.z + 7);
    z.hp = 1;
    run(s, 30);
    expect(p.kills).toBe(1);
  });
});

describe('turret kills and the combo', () => {
  it('pay money and count as kills, but never build combo, score, unlocks or ammo', () => {
    const s = bare();
    const p = s.players[0];
    applyBuild(s, p, { kind: 'place', structure: 'mgTurret', ...FREE });
    s.structures[0].cooldown = 0;
    const z = addZombie(s, FREE.x, FREE.z + 7);
    z.hp = 1;
    const before = { money: p.money, streak: p.combo.streak, mult: p.combo.multiplier, score: p.score };
    run(s, 40);
    expect(s.zombies).toHaveLength(0);
    expect(p.kills).toBe(1);
    expect(p.money).toBe(before.money + ENEMIES.walker.bounty);
    expect(p.combo.streak).toBe(before.streak);
    expect(p.combo.multiplier).toBe(before.mult);
    expect(p.score).toBe(before.score);
  });

  it('a kill the player finishes with their own gun still counts for their combo', () => {
    const s = bare();
    const p = s.players[0];
    const z = addZombie(s, p.x, p.z - 6);
    // A turret tagged it earlier, but the player's own shot is the last hit.
    z.lastHitTurret = true;
    z.hp = 1;
    z.x = p.x;
    z.z = p.z - 6;
    for (let i = 0; i < 20 && s.zombies.length > 0; i++) step(s, { ...EMPTY_INPUT, aimX: p.x, aimZ: p.z - 6, fire: true }, TICK_DT);
    expect(s.zombies).toHaveLength(0);
    expect(p.combo.streak).toBe(1);
    expect(p.score).toBeGreaterThan(0);
  });
});

describe('turret heat', () => {
  /**
   * Counts events of a type produced by running ticks.
   * @param s State.
   * @param ticks Tick count.
   * @param type Event type to count.
   * @returns How many such events were emitted.
   */
  function countEvents(s: GameState, ticks: number, type: string): number {
    let n = 0;
    for (let i = 0; i < ticks; i++) {
      step(s, EMPTY_INPUT, TICK_DT);
      n += s.events.filter((e) => e.type === type).length;
      s.events.length = 0;
    }
    return n;
  }

  /**
   * A state with one turret of a kind and one enemy it can never kill (enormous health) in range.
   * @param kind Turret kind.
   * @returns The state and the turret.
   */
  function withTurret(kind: 'mgTurret' | 'rocketTurret'): { s: GameState; turret: GameState['structures'][number] } {
    const s = bare();
    s.players[0].money = 999;
    applyBuild(s, s.players[0], { kind: 'place', structure: kind, ...FREE });
    const turret = s.structures[0];
    turret.cooldown = 0;
    const z = addZombie(s, FREE.x, FREE.z + 8);
    z.hp = 1e9;
    s.events.length = 0;
    return { s, turret };
  }

  it('a machine gun fires a burst, overheats and stops, instead of shooting forever', () => {
    const { s, turret } = withTurret('mgTurret');
    const burst = Math.ceil(1 / STRUCTURES.mgTurret.heatPerShot);
    // Plenty of time to fire far more than a burst, but not enough for it to cool and start again.
    expect(countEvents(s, 240, 'turretShot')).toBe(burst);
    expect(turret.overheated).toBe(true);
    expect(turret.heat).toBeGreaterThan(STRUCTURES.mgTurret.resumeHeat);
  });

  it('announces the overheat once', () => {
    const { s } = withTurret('mgTurret');
    expect(countEvents(s, 240, 'turretOverheat')).toBe(1);
  });

  it('cools down while locked up and then fires again', () => {
    const { s, turret } = withTurret('mgTurret');
    run(s, 200);
    expect(turret.overheated).toBe(true);
    const coolSeconds = (1 - STRUCTURES.mgTurret.resumeHeat) / STRUCTURES.mgTurret.coolPerSecond;
    run(s, Math.ceil((coolSeconds + 0.5) / TICK_DT));
    expect(turret.overheated).toBe(false);
    s.events.length = 0;
    expect(countEvents(s, 30, 'turretShot')).toBeGreaterThan(0);
  });

  it('an idle turret cools on its own', () => {
    const s = bare();
    applyBuild(s, s.players[0], { kind: 'place', structure: 'mgTurret', ...FREE });
    const turret = s.structures[0];
    turret.heat = 0.8;
    run(s, 120);
    expect(turret.heat).toBeLessThan(0.8 - STRUCTURES.mgTurret.coolPerSecond);
    expect(turret.heat).toBeGreaterThanOrEqual(0);
  });

  it('a rocket turret fires a few rockets, then has to cool', () => {
    const { s, turret } = withTurret('rocketTurret');
    const magazine = Math.ceil(1 / STRUCTURES.rocketTurret.heatPerShot);
    // Eight seconds: long enough for the whole magazine (one rocket every 2.2 s), too short to cool and reload.
    expect(countEvents(s, 480, 'rocket')).toBe(magazine);
    expect(turret.overheated).toBe(true);
  });
});
