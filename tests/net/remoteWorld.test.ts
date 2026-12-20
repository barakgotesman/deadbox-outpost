import { describe, expect, it } from 'vitest';
import { TICK_DT } from '../../shared/config/game';
import { NET } from '../../shared/config/net';
import { encodeSnapshot } from '../../shared/protocol/snapshot';
import { createState } from '../../shared/state/createState';
import { step } from '../../shared/state/step';
import { EMPTY_INPUT, type GameState, type Zombie } from '../../shared/state/types';
import { buildHudSnapshot, spectateTarget } from '../../src/game/session/hudSnapshot';
import { RemoteWorld } from '../../src/game/session/remoteWorld';

const INTERVAL = 1000 / NET.snapshotRate;

/**
 * An enemy to put into a host state.
 * @param id Enemy id.
 * @param x World x.
 * @param z World z.
 * @param kind Enemy kind.
 */
function zombie(id: number, x: number, z: number, kind: Zombie['kind'] = 'walker'): Zombie {
  return { id, kind, x, z, prevX: x, prevZ: z, hp: 3, speed: 0, attackCooldown: 0, lastHitBy: 0, blinkTimer: 0, telegraph: 0, shootTimer: 0 };
}

/**
 * Round-trips a host state through the wire format, like a real client would see it.
 * @param s Host state.
 */
function snap(s: GameState): ReturnType<typeof encodeSnapshot> {
  return JSON.parse(JSON.stringify(encodeSnapshot(s, s.events)));
}

describe('RemoteWorld', () => {
  it('is not ready until the first snapshot, then shows the host state', () => {
    const world = new RemoteWorld();
    expect(world.ready).toBe(false);
    const host = createState(3, 2);
    host.zombies.push(zombie(7, 5, 5, 'runner'), zombie(8, -5, 2, 'lobber'));
    host.zombies[1].telegraph = 0.3;
    world.apply(snap(host), 0);
    expect(world.ready).toBe(true);
    expect(world.state.players).toHaveLength(2);
    expect(world.state.zombies.map((z) => z.kind)).toEqual(['runner', 'lobber']);
    expect(world.state.zombies[1].telegraph).toBe(0.3);
    expect(world.state.barrels).toHaveLength(host.barrels.length);
    // Nothing to interpolate from yet.
    expect(world.state.zombies[0].prevX).toBe(5);
    expect(world.state.players[0].prevX).toBe(world.state.players[0].x);
  });

  it('keeps the previous position of entities it has seen, so the renderer can interpolate', () => {
    const world = new RemoteWorld();
    const host = createState(3, 2);
    host.zombies.push(zombie(7, 5, 5));
    world.apply(snap(host), 0);
    host.zombies[0].x = 6;
    host.players[0].x = 1.5;
    world.apply(snap(host), INTERVAL);
    expect(world.state.zombies[0]).toMatchObject({ x: 6, prevX: 5 });
    expect(world.state.players[0]).toMatchObject({ x: 1.5, prevX: 0 });
  });

  it('starts new entities where they appear', () => {
    const world = new RemoteWorld();
    const host = createState(3, 1);
    world.apply(snap(host), 0);
    host.zombies.push(zombie(9, 12, -3));
    world.apply(snap(host), INTERVAL);
    expect(world.state.zombies[0]).toMatchObject({ x: 12, prevX: 12, prevZ: -3 });
  });

  it('does not slide an enemy that teleported across the arena', () => {
    const world = new RemoteWorld();
    const host = createState(3, 1);
    host.zombies.push(zombie(7, 20, 20, 'flicker'));
    world.apply(snap(host), 0);
    host.zombies[0].x = 2;
    host.zombies[0].z = 3;
    world.apply(snap(host), INTERVAL);
    expect(world.state.zombies[0]).toMatchObject({ x: 2, prevX: 2, prevZ: 3 });
  });

  it('does not interpolate across a restart (the tick goes backwards)', () => {
    const world = new RemoteWorld();
    const host = createState(3, 1);
    host.zombies.push(zombie(7, 5, 5));
    for (let i = 0; i < 30; i++) step(host, EMPTY_INPUT, TICK_DT);
    world.apply(snap(host), 0);
    const fresh = createState(4, 1);
    fresh.zombies.push(zombie(7, 6, 6));
    world.apply(snap(fresh), INTERVAL);
    expect(world.state.tick).toBe(0);
    expect(world.state.zombies[0]).toMatchObject({ x: 6, prevX: 6 });
  });

  it('interpolates over one snapshot interval and holds if the next one is late', () => {
    const world = new RemoteWorld();
    world.apply(snap(createState(3, 1)), 1000);
    expect(world.alpha(1000)).toBe(0);
    expect(world.alpha(1000 + INTERVAL / 2)).toBeCloseTo(0.5, 5);
    expect(world.alpha(1000 + INTERVAL * 3)).toBe(1);
    expect(world.alpha(900)).toBe(0);
  });

  it('returns the events once and skips enemy kinds it does not know', () => {
    const world = new RemoteWorld();
    const host = createState(3, 1);
    host.events.push({ type: 'explosion', x: 1, z: 2, radius: 6 });
    const msg = snap(host);
    msg.zombies.push([99, 42, 1, 1, 3, 0]);
    const events = world.apply(msg, 0);
    expect(events).toEqual([{ type: 'explosion', x: 1, z: 2, radius: 6 }]);
    expect(world.state.zombies).toHaveLength(0);
    expect(world.state.events).toEqual([]);
  });

  it('follows the player-to-player state the host sends (scores, ammo, downed)', () => {
    const world = new RemoteWorld();
    const host = createState(3, 2);
    host.players[1].score = 1200;
    host.players[1].hp = 0;
    host.players[1].ammo.shotgun = 17;
    world.apply(snap(host), 0);
    expect(world.state.players[1]).toMatchObject({ score: 1200, hp: 0 });
    expect(world.state.players[1].ammo.shotgun).toBe(17);
  });
});

describe('HUD snapshot for a remote player', () => {
  it('shows the local player and every player on the scoreboard', () => {
    const world = new RemoteWorld();
    const host = createState(3, 3);
    host.players[0].score = 500;
    host.players[1].score = 900;
    host.players[2].connected = false;
    host.players[2].hp = 0;
    world.apply(snap(host), 0);
    const names = ['Ana', 'Ben', 'Cy'];
    const hud = buildHudSnapshot(world.state, 1, (id) => names[id], null);
    expect(hud.score).toBe(900);
    expect(hud.localId).toBe(1);
    expect(hud.localAlive).toBe(true);
    expect(hud.spectating).toBeNull();
    // A slot nobody ever used (no score) is hidden; everyone else is listed in id order.
    expect(hud.scoreboard.map((r) => [r.name, r.isLocal])).toEqual([['Ana', false], ['Ben', true]]);
  });

  it('keeps a player who left on the board once they have a score, greyed out', () => {
    const host = createState(3, 2);
    host.players[1].score = 300;
    host.players[1].connected = false;
    host.players[1].hp = 0;
    const world = new RemoteWorld();
    world.apply(snap(host), 0);
    const hud = buildHudSnapshot(world.state, 0, (id) => `P${id}`, null);
    expect(hud.scoreboard.map((r) => [r.id, r.connected, r.alive])).toEqual([[0, true, true], [1, false, false]]);
  });

  it('a downed player spectates the first player still up', () => {
    const world = new RemoteWorld();
    const host = createState(3, 3);
    host.players[0].hp = 0;
    host.players[1].hp = 0;
    world.apply(snap(host), 0);
    expect(spectateTarget(world.state, 0)?.id).toBe(2);
    const hud = buildHudSnapshot(world.state, 0, (id) => ['Ana', 'Ben', 'Cy'][id], null);
    expect(hud.localAlive).toBe(false);
    expect(hud.spectating).toBe('Cy');
  });

  it('a living player watches themselves, and nobody is watched once everyone is down', () => {
    const host = createState(3, 2);
    const world = new RemoteWorld();
    world.apply(snap(host), 0);
    expect(spectateTarget(world.state, 1)?.id).toBe(1);
    host.players.forEach((p) => (p.hp = 0));
    world.apply(snap(host), INTERVAL);
    expect(spectateTarget(world.state, 1)).toBeNull();
    expect(buildHudSnapshot(world.state, 1, () => 'x', null).spectating).toBeNull();
  });
});

describe('RemoteWorld in Defence', () => {
  it('shows the mode, base, wave, structures and money of the host, and the Defence HUD works from them', () => {
    const host = createState(5, 2, 'defence', 'nightmare');
    host.players[1].money = 321;
    host.players[1].buildStock = { barricade: 2 };
    const world = new RemoteWorld();
    world.apply(snap(host), 0);
    const s = world.state;
    expect(s.mode).toBe('defence');
    expect(s.difficulty).toBe('nightmare');
    expect(s.base).toEqual(host.base);
    expect(s.wave).toEqual(host.wave);
    expect(s.structures.map((st) => st.id)).toEqual(host.structures.map((st) => st.id));
    expect(s.players[1].money).toBe(321);
    expect(s.players[1].buildStock).toEqual({ barricade: 2 });
    expect(buildHudSnapshot(s, 1, () => 'x', null).defence).not.toBeNull();
  });

  it('goes back to a plain Classic world when the next match is Classic', () => {
    const world = new RemoteWorld();
    world.apply(snap(createState(5, 2, 'defence')), 0);
    world.apply(snap(createState(5, 2)), INTERVAL);
    expect(world.state.mode).toBe('classic');
    expect(world.state.base).toBeNull();
    expect(world.state.wave).toBeNull();
    expect(world.state.structures).toEqual([]);
  });
});
