import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFENCE, STRUCTURES, TRAPS } from '../../shared/config/defence';
import { ENEMIES, TICK_DT } from '../../shared/config/game';
import { applyBuild, canPlace } from '../../shared/engine/structures';
import { snapshotSchema } from '../../shared/protocol/messages';
import { encodeSnapshot } from '../../shared/protocol/snapshot';
import { createState } from '../../shared/state/createState';
import { debugAddZombie } from '../../shared/state/debug';
import { step } from '../../shared/state/step';
import { EMPTY_INPUT, type GameState, type Structure } from '../../shared/state/types';
import { loadRun, saveRun } from '../../src/storage/runSave';

/**
 * A quiet Defence arena: no waves, no loose zombies, barrels or pickups, with the player next to the base.
 * @returns The state.
 */
function arena(): GameState {
  const s = createState(7, 1, 'defence', 'intermediate');
  s.zombies.length = 0;
  s.barrels.length = 0;
  s.barrelTimer = 1e9;
  s.pickupTimer = 1e9;
  if (s.wave) s.wave.timer = 1e9;
  s.structures.length = 0;
  return s;
}

/**
 * Puts a trap in the world the way a build would.
 * @param s State (mutated).
 * @param kind Trap kind.
 * @param x World x.
 * @param z World z.
 * @param armed False leaves a mine still arming.
 * @returns The trap.
 */
function trap(s: GameState, kind: 'spikes' | 'mine', x: number, z: number, armed = true): Structure {
  const def = STRUCTURES[kind];
  const t: Structure = { id: s.nextId++, kind, x, z, radius: def.radius, hp: def.hp, owner: 0, cooldown: kind === 'mine' && !armed ? TRAPS.mine.armSeconds : 0, angle: 0, heat: 0, overheated: false };
  s.traps.push(t);
  return t;
}

/**
 * Runs idle ticks.
 * @param s State (mutated).
 * @param n Number of ticks.
 */
function run(s: GameState, n: number): void {
  for (let i = 0; i < n; i++) step(s, EMPTY_INPUT, TICK_DT);
}

/**
 * Makes an enemy stand where it is, so a test controls exactly when it meets a trap.
 * @param s State.
 * @param id Enemy id.
 */
function standStill(s: GameState, id: number): void {
  const z = s.zombies.find((e) => e.id === id);
  if (z) z.speed = 0;
}

describe('spikes', () => {
  it('hurt an enemy standing on them and wear down doing it', () => {
    const s = arena();
    const spikes = trap(s, 'spikes', 20, 20);
    const id = debugAddZombie(s, 'heavy', 20, 20);
    const z = s.zombies.find((e) => e.id === id)!;
    const hp = z.hp;
    run(s, 30);
    expect(z.hp).toBeLessThan(hp);
    expect(spikes.hp).toBeLessThan(STRUCTURES.spikes.hp);
  });

  it('do nothing to an enemy that is not on them', () => {
    const s = arena();
    const spikes = trap(s, 'spikes', 20, 20);
    debugAddZombie(s, 'heavy', 30, 30);
    run(s, 30);
    expect(spikes.hp).toBe(STRUCTURES.spikes.hp);
  });

  it('slow an enemy that crosses them', () => {
    const base = arena();
    const onSpikes = arena();
    trap(onSpikes, 'spikes', 20, 0);
    // Heavies are tough enough to stay alive while they cross.
    const a = debugAddZombie(base, 'heavy', 20.6, 0);
    const b = debugAddZombie(onSpikes, 'heavy', 20.6, 0);
    run(base, 20);
    run(onSpikes, 20);
    const moved = (s: GameState, id: number) => Math.hypot(20.6 - s.zombies.find((e) => e.id === id)!.x, s.zombies.find((e) => e.id === id)!.z);
    expect(moved(onSpikes, b)).toBeLessThan(moved(base, a));
  });

  it('are removed, with an event, when they wear out', () => {
    const s = arena();
    const spikes = trap(s, 'spikes', 20, 20);
    spikes.hp = 0.5;
    debugAddZombie(s, 'heavy', 20, 20);
    s.events.length = 0;
    run(s, 5);
    expect(s.traps).toHaveLength(0);
    expect(s.events.some((e) => e.type === 'structureDestroyed' && e.structure === 'spikes')).toBe(true);
  });

  it('pay their owner money for a kill but give no score or combo', () => {
    const s = arena();
    trap(s, 'spikes', 20, 20);
    debugAddZombie(s, 'walker', 20, 20, 0.05);
    const p = s.players[0];
    const money = p.money;
    run(s, 3);
    expect(s.zombies).toHaveLength(0);
    expect(p.kills).toBe(1);
    expect(p.money).toBeGreaterThan(money);
    expect(p.score).toBe(0);
    expect(p.combo.streak).toBe(0);
  });
});

describe('mines', () => {
  it('stay quiet while arming, then go off under the first enemy and are used up', () => {
    const s = arena();
    const mine = trap(s, 'mine', 20, 20, false);
    // The enemy stands still on it, so it is still there when the mine arms.
    standStill(s, debugAddZombie(s, 'heavy', 20, 20));
    run(s, 10);
    expect(s.traps).toHaveLength(1);
    expect(mine.heat).toBe(0);
    s.events.length = 0;
    run(s, Math.ceil(TRAPS.mine.armSeconds / TICK_DT) + 5);
    expect(s.traps).toHaveLength(0);
    expect(s.events.some((e) => e.type === 'explosion' && e.radius === TRAPS.mine.blastRadius)).toBe(true);
  });

  it('hurt every enemy in the blast, not those far away', () => {
    const s = arena();
    trap(s, 'mine', 20, 20);
    const near = debugAddZombie(s, 'heavy', 20, 20);
    const edge = debugAddZombie(s, 'heavy', 20 + TRAPS.mine.blastRadius - 0.8, 20);
    const far = debugAddZombie(s, 'heavy', 30, 30);
    const hp = (id: number) => s.zombies.find((e) => e.id === id)!.hp;
    const full = ENEMIES.heavy.hp;
    run(s, 2);
    expect(hp(near)).toBeLessThan(full);
    expect(hp(edge)).toBeLessThan(full);
    expect(hp(near)).toBeLessThan(hp(edge));
    expect(hp(far)).toBe(full);
  });

  it('kill a crowd and pay the owner money only', () => {
    const s = arena();
    trap(s, 'mine', 20, 20);
    for (let i = 0; i < 4; i++) debugAddZombie(s, 'walker', 20 + (i % 2) * 0.6, 20 + Math.floor(i / 2) * 0.6);
    const p = s.players[0];
    const money = p.money;
    run(s, 3);
    expect(s.zombies).toHaveLength(0);
    expect(p.kills).toBe(4);
    expect(p.money).toBeGreaterThan(money);
    expect(p.score).toBe(0);
  });

  it('never hurt the players', () => {
    const s = arena();
    const p = s.players[0];
    // Inside the blast, but out of the enemy's reach so only the mine could hurt them.
    p.x = p.prevX = 22;
    p.z = p.prevZ = 20;
    trap(s, 'mine', 20, 20);
    standStill(s, debugAddZombie(s, 'heavy', 20, 20));
    const hp = p.hp;
    run(s, 5);
    expect(s.traps).toHaveLength(0);
    expect(p.hp).toBe(hp);
  });
});

describe('placing traps', () => {
  it('lets a player place spikes next to themselves, and arms a mine after a delay', () => {
    const s = arena();
    const p = s.players[0];
    p.money = 500;
    expect(canPlace(s, p, 'spikes', p.x, p.z + 3.6).ok).toBe(true);
    applyBuild(s, p, { kind: 'place', structure: 'spikes', x: p.x, z: p.z + 3.6 });
    applyBuild(s, p, { kind: 'place', structure: 'mine', x: p.x + 3.6, z: p.z });
    expect(s.traps.map((t) => t.kind)).toEqual(['spikes', 'mine']);
    expect(s.structures).toHaveLength(0);
    expect(s.traps[1].cooldown).toBe(TRAPS.mine.armSeconds);
    expect(p.money).toBe(500 - STRUCTURES.spikes.cost - STRUCTURES.mine.cost);
  });

  it('allows a line of adjacent grid cells and refuses a cell that is taken', () => {
    const s = arena();
    const p = s.players[0];
    p.money = 1000;
    const x0 = p.x + 3.6;
    for (let i = 0; i < 4; i++) applyBuild(s, p, { kind: 'place', structure: 'spikes', x: x0, z: p.z + i * DEFENCE.gridSize });
    expect(s.traps).toHaveLength(4);
    expect(canPlace(s, p, 'mine', x0, p.z)).toEqual({ ok: false, reason: 'blocked' });
  });

  it('stops at the trap limit', () => {
    const s = arena();
    const p = s.players[0];
    p.money = 1e6;
    for (let i = 0; i < DEFENCE.maxTraps; i++) trap(s, 'spikes', 30 + (i % 10) * 0.01, 30 + Math.floor(i / 10) * 0.01);
    expect(canPlace(s, p, 'spikes', p.x + 3.6, p.z)).toEqual({ ok: false, reason: 'limit' });
  });

  it('can be sold by the owner for part of the price, and spikes can be repaired', () => {
    const s = arena();
    const p = s.players[0];
    p.money = 500;
    applyBuild(s, p, { kind: 'place', structure: 'spikes', x: p.x + 3.6, z: p.z });
    const spikes = s.traps[0];
    spikes.hp = 10;
    const before = p.money;
    applyBuild(s, p, { kind: 'repair', id: spikes.id });
    expect(spikes.hp).toBeGreaterThan(10);
    expect(p.money).toBeLessThan(before);
    const cash = p.money;
    applyBuild(s, p, { kind: 'sell', id: spikes.id });
    expect(s.traps).toHaveLength(0);
    expect(p.money).toBe(cash + Math.floor(STRUCTURES.spikes.cost * DEFENCE.sellRefund));
  });
});

describe('traps over the network and in saves', () => {
  it('travel in a snapshot that passes validation', () => {
    const s = arena();
    trap(s, 'spikes', 5, 5);
    trap(s, 'mine', 9, 9);
    const snap = encodeSnapshot(s, []);
    expect(snap.traps.map((t) => t.kind)).toEqual(['spikes', 'mine']);
    expect(snapshotSchema.safeParse(snap).success).toBe(true);
    expect(snapshotSchema.safeParse({ ...snap, traps: [{ ...snap.traps[0], kind: 'lava' }] }).success).toBe(false);
  });

  describe('saved runs', () => {
    const store = new Map<string, string>();
    beforeEach(() => {
      store.clear();
      vi.stubGlobal('localStorage', {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
      });
    });
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('keep their traps, and an older save without any loads with none', () => {
      const s = arena();
      trap(s, 'spikes', 5, 5);
      trap(s, 'mine', 9, 9, false);
      // A run is only saved once it has started.
      run(s, 1);
      saveRun(s);
      const loaded = loadRun();
      expect(loaded?.state.traps.map((t) => t.kind)).toEqual(['spikes', 'mine']);
      expect(loaded?.state.traps[1].cooldown).toBeGreaterThan(0);

      const raw = JSON.parse(store.get('deadbox-outpost.run') as string) as { state: Record<string, unknown> };
      delete raw.state.traps;
      store.set('deadbox-outpost.run', JSON.stringify(raw));
      expect(loadRun()?.state.traps).toEqual([]);
    });
  });
});
