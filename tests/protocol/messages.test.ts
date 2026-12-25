import { describe, expect, it } from 'vitest';
import { ENEMIES, TICK_DT } from '../../shared/config/game';
import { NET } from '../../shared/config/net';
import {
  ENEMY_KIND_ORDER,
  parseClientMessage,
  parseServerMessage,
  snapshotSchema,
} from '../../shared/protocol/messages';
import { encodeSnapshot } from '../../shared/protocol/snapshot';
import { createState } from '../../shared/state/createState';
import { step } from '../../shared/state/step';
import { EMPTY_INPUT, type GameEvent } from '../../shared/state/types';

/** A valid input message to mutate in tests. */
const INPUT = { t: 'input', seq: 1, moveX: 0.5, moveZ: -1, aimX: 10, aimZ: -4, fire: true, weapon: null };

describe('client messages', () => {
  it('accepts every valid message', () => {
    expect(parseClientMessage(JSON.stringify({ t: 'hello', v: 1, name: 'Ana' }))).toMatchObject({ t: 'hello', name: 'Ana' });
    expect(parseClientMessage(JSON.stringify({ t: 'hello', v: 1, name: 'Ana', roomCode: 'AB3D' }))).toMatchObject({ roomCode: 'AB3D' });
    expect(parseClientMessage(JSON.stringify({ t: 'start' }))).toEqual({ t: 'start' });
    expect(parseClientMessage(JSON.stringify(INPUT))).toMatchObject({ t: 'input', fire: true });
    expect(parseClientMessage(JSON.stringify({ ...INPUT, weapon: 'shotgun' }))).toMatchObject({ weapon: 'shotgun' });
    expect(parseClientMessage(JSON.stringify({ t: 'ping', ts: 123.5 }))).toEqual({ t: 'ping', ts: 123.5 });
    expect(parseClientMessage(JSON.stringify({ t: 'leave' }))).toEqual({ t: 'leave' });
  });

  it('rejects anything that is not a valid message', () => {
    const bad: unknown[] = [
      'not json at all',
      '[]',
      'null',
      '42',
      '{}',
      { t: 'dance' },
      { t: 'hello', v: 1 },
      { t: 'hello', v: 1.5, name: 'x' },
      { t: 'hello', v: 1, name: '' },
      { t: 'hello', v: 1, name: 'x'.repeat(NET.nameMaxLength * 4 + 1) },
      { t: 'hello', v: 1, name: 5 },
      { ...INPUT, moveX: '1' },
      { ...INPUT, moveX: null },
      { ...INPUT, fire: 'yes' },
      { ...INPUT, weapon: 'laser' },
      { ...INPUT, seq: -1 },
      { ...INPUT, seq: 1.5 },
      { t: 'ping' },
      { t: 'ping', ts: 'now' },
    ];
    for (const m of bad) {
      expect(parseClientMessage(typeof m === 'string' ? m : JSON.stringify(m)), JSON.stringify(m)).toBeNull();
    }
  });

  it('strips unknown fields instead of passing them through', () => {
    const parsed = parseClientMessage(JSON.stringify({ ...INPUT, hp: 9999, x: 1, score: 1e9 }));
    expect(parsed).not.toBeNull();
    expect(parsed).not.toHaveProperty('hp');
    expect(parsed).not.toHaveProperty('score');
  });

  it('never carries authoritative values: a client cannot send position, health or score', () => {
    const keys = Object.keys(parseClientMessage(JSON.stringify(INPUT)) ?? {});
    expect(keys.sort()).toEqual(['aimX', 'aimZ', 'fire', 'moveX', 'moveZ', 'seq', 't', 'weapon']);
  });
});

describe('Defence messages', () => {
  it('start may carry a known mode and difficulty, nothing else', () => {
    expect(parseClientMessage(JSON.stringify({ t: 'start', mode: 'defence', difficulty: 'nightmare' }))).toEqual({ t: 'start', mode: 'defence', difficulty: 'nightmare' });
    expect(parseClientMessage(JSON.stringify({ t: 'start', mode: 'zombie-tag' }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ t: 'start', difficulty: 'easy' }))).toBeNull();
  });

  it('input accepts the four build commands and rejects malformed ones', () => {
    const good = [
      { kind: 'place', structure: 'mgTurret', x: 3, z: -4 },
      { kind: 'place', structure: 'barrel', x: 0, z: 0 },
      { kind: 'sell', id: 7 },
      { kind: 'repair', id: 7 },
      { kind: 'startWave' },
    ];
    for (const build of good) expect(parseClientMessage(JSON.stringify({ ...INPUT, build })), JSON.stringify(build)).toMatchObject({ build });
    const bad = [{ kind: 'place', structure: 'nuke', x: 0, z: 0 }, { kind: 'place', structure: 'barricade', x: 'a', z: 0 }, { kind: 'sell', id: 1.5 }, { kind: 'demolish', id: 1 }];
    for (const build of bad) expect(parseClientMessage(JSON.stringify({ ...INPUT, build })), JSON.stringify(build)).toBeNull();
    expect(parseClientMessage(JSON.stringify({ ...INPUT, build: null }))).not.toBeNull();
  });

  it('a Defence snapshot carries the base, wave and structures and stays valid', () => {
    const s = createState(3, 2, 'defence', 'expert');
    const msg = encodeSnapshot(s, []);
    const parsed = snapshotSchema.safeParse(JSON.parse(JSON.stringify(msg)));
    expect(parsed.success).toBe(true);
    expect(msg.mode).toBe('defence');
    expect(msg.difficulty).toBe('expert');
    expect(msg.base).not.toBeNull();
    expect(msg.wave?.phase).toBe('build');
    expect(msg.structures.length).toBe(s.structures.length);
    expect(msg.players[0].money).toBe(s.players[0].money);
  });

  it('a Classic snapshot has no base, wave or structures', () => {
    const msg = encodeSnapshot(createState(3, 1), []);
    expect(msg.mode).toBe('classic');
    expect(msg.base).toBeNull();
    expect(msg.wave).toBeNull();
    expect(msg.structures).toEqual([]);
  });
});

describe('server messages', () => {
  it('accepts welcome, lobby, pong and error', () => {
    expect(parseServerMessage(JSON.stringify({ t: 'welcome', v: 1, playerId: 0, isHost: true, roomCode: 'AB3D', token: 'TOKEN' }))).not.toBeNull();
    expect(
      parseServerMessage(
        JSON.stringify({
          t: 'lobby',
          phase: 'lobby',
          roomCode: 'AB3D',
          mode: 'defence',
          difficulty: 'expert',
          maxPlayers: 4,
          joinUrls: ['http://192.168.1.2:3000'],
          players: [{ id: 0, name: 'Ana', isHost: true, connected: true }],
        }),
      ),
    ).not.toBeNull();
    expect(parseServerMessage(JSON.stringify({ t: 'pong', ts: 1 }))).not.toBeNull();
    expect(parseServerMessage(JSON.stringify({ t: 'error', code: 'room_full', message: 'full' }))).not.toBeNull();
  });

  it('rejects unknown error codes, too many players and garbage', () => {
    expect(parseServerMessage(JSON.stringify({ t: 'error', code: 'nope', message: 'x' }))).toBeNull();
    const five = Array.from({ length: 5 }, (_, i) => ({ id: i, name: 'p', isHost: false, connected: true }));
    expect(
      parseServerMessage(JSON.stringify({ t: 'lobby', phase: 'lobby', roomCode: 'AB3D', mode: 'classic', difficulty: 'beginner', maxPlayers: 4, joinUrls: [], players: five })),
    ).toBeNull();
    expect(parseServerMessage('{{')).toBeNull();
  });
});

describe('snapshots', () => {
  it('encode into a valid message', () => {
    const s = createState(4, 3);
    s.zombies.push({ id: 5, kind: 'lobber', x: 3.14159, z: -2, prevX: 3, prevZ: -2, hp: 3, speed: 2, attackCooldown: 0, lastHitBy: 0, blinkTimer: 0, telegraph: 0.25, shootTimer: 0 });
    const msg = encodeSnapshot(s, []);
    expect(snapshotSchema.safeParse(JSON.parse(JSON.stringify(msg))).success).toBe(true);
    expect(msg.players).toHaveLength(3);
    // Positions are rounded to centimetres and the kind is an index into the fixed order.
    expect(msg.zombies[0][2]).toBe(3.14);
    expect(ENEMY_KIND_ORDER[msg.zombies[0][1]]).toBe('lobber');
    expect(msg.zombies[0][5]).toBe(0.25);
  });

  it('every kind has a stable index and the order covers all enemy kinds', () => {
    expect(ENEMY_KIND_ORDER.sort()).toEqual(Object.keys(ENEMIES).sort());
  });

  it('carry every kind of gameplay event a real match produces', () => {
    const s = createState(6, 2);
    const seen = new Set<string>();
    const all: GameEvent[] = [];
    // Scripted play: shoot barrels and enemies, get hurt, die. Collect the events along the way.
    s.barrels.length = 0;
    s.barrels.push({ id: 90, x: 6, z: 0, radius: 0.5, hp: 1, fuse: -1, owner: 0 });
    s.players[0].x = 0;
    s.players[0].z = 0;
    s.players[0].hp = 40;
    s.zombies.push({ id: 91, kind: 'walker', x: 6, z: 3, prevX: 6, prevZ: 3, hp: 1, speed: 0, attackCooldown: 0, lastHitBy: 0, blinkTimer: 0, telegraph: 0, shootTimer: 0 });
    s.pickups.push({ id: 92, x: 0, z: 0, life: 10 });
    s.players[1].combo = { streak: 5, timer: 2, multiplier: 1 };
    for (let t = 0; t < 600 && !s.gameOver; t++) {
      step(s, [{ ...EMPTY_INPUT, aimX: 50, aimZ: 0, fire: t < 60 }, EMPTY_INPUT], TICK_DT);
      for (const e of s.events) {
        all.push(e);
        seen.add(e.type);
      }
      s.events.length = 0;
    }
    for (const type of ['shot', 'explosion', 'kill', 'heal', 'barrelHit']) expect(seen.has(type), type).toBe(true);
    const msg = encodeSnapshot(s, all);
    expect(snapshotSchema.safeParse(JSON.parse(JSON.stringify(msg))).success).toBe(true);
  });

  it('stay small for a full horde (bandwidth budget)', () => {
    const s = createState(2, 4);
    for (let i = 0; i < 300; i++) {
      s.zombies.push({ id: 100 + i, kind: i % 2 ? 'walker' : 'runner', x: i * 0.123, z: -i * 0.171, prevX: 0, prevZ: 0, hp: 3, speed: 2, attackCooldown: 0, lastHitBy: 0, blinkTimer: 0, telegraph: 0, shootTimer: 0 });
    }
    const bytes = JSON.stringify(encodeSnapshot(s, [])).length;
    // 300 enemies at 20 snapshots/s must stay far below what a LAN (and a phone on Wi-Fi) can carry.
    expect(bytes).toBeLessThan(16_000);
    expect((bytes * NET.snapshotRate * 8) / 1_000_000).toBeLessThan(3);
  });
});

describe('ping messages', () => {
  it('accepts a plain probe and one that reports the measured round trip', () => {
    expect(parseClientMessage(JSON.stringify({ t: 'ping', ts: 5 }))).toEqual({ t: 'ping', ts: 5 });
    expect(parseClientMessage(JSON.stringify({ t: 'ping', ts: 5, rtt: 42 }))).toEqual({ t: 'ping', ts: 5, rtt: 42 });
  });

  it('rejects a non-numeric round trip', () => {
    expect(parseClientMessage(JSON.stringify({ t: 'ping', ts: 5, rtt: 'fast' }))).toBeNull();
  });

  it('carries each player\'s ping in the lobby message, and still reads one without it', () => {
    const lobby = {
      t: 'lobby',
      phase: 'lobby',
      roomCode: 'ABCD',
      mode: 'classic',
      difficulty: 'intermediate',
      maxPlayers: 4,
      joinUrls: [],
      players: [
        { id: 0, name: 'Ana', isHost: true, connected: true, ping: 42 },
        { id: 1, name: 'Ben', isHost: false, connected: true },
      ],
    };
    const parsed = parseServerMessage(JSON.stringify(lobby));
    expect(parsed?.t === 'lobby' && parsed.players.map((p) => p.ping)).toEqual([42, undefined]);
    expect(parseServerMessage(JSON.stringify({ ...lobby, players: [{ ...lobby.players[0], ping: -1 }] }))).toBeNull();
  });
});
