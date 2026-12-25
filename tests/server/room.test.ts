import { describe, expect, it } from 'vitest';
import { PLAYER, TICK_DT } from '../../shared/config/game';
import { NET } from '../../shared/config/net';
import { parseServerMessage, type ServerMessage } from '../../shared/protocol/messages';
import { Room, sanitizeName, type ClientHandle, type Connection } from '../../shared/room/room';

/** A fake transport that records what the room sends. */
class FakeConn implements Connection {
  texts: string[] = [];
  closed: { code: number; reason: string } | null = null;
  handle!: ClientHandle;

  /** Records a sent message. */
  send(text: string): void {
    this.texts.push(text);
  }

  /** Records the close. */
  close(code: number, reason: string): void {
    this.closed = { code, reason };
  }

  /** Every message received so far, parsed (an invalid host message fails the test). */
  get msgs(): ServerMessage[] {
    return this.texts.map((t) => {
      const m = parseServerMessage(t);
      if (!m) throw new Error(`host sent an invalid message: ${t.slice(0, 80)}`);
      return m;
    });
  }

  /**
   * The messages of one type.
   * @param type Message type.
   */
  ofType<T extends ServerMessage['t']>(type: T): Extract<ServerMessage, { t: T }>[] {
    return this.msgs.filter((m): m is Extract<ServerMessage, { t: T }> => m.t === type);
  }

  /** Sends a message as this client. */
  say(msg: object | string): void {
    this.handle.receive(typeof msg === 'string' ? msg : JSON.stringify(msg));
  }
}

/** A room with a fixed clock and a deterministic random source. */
function makeRoom(): { room: Room; clock: { t: number } } {
  const clock = { t: 0 };
  let seed = 1;
  const room = new Room({
    joinUrls: ['http://192.168.1.5:3000'],
    now: () => clock.t,
    random: () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    },
  });
  return { room, clock };
}

/**
 * Connects a fake client and sends hello.
 * @param room Room to join.
 * @param name Display name.
 * @param extra Extra hello fields.
 */
function join(room: Room, name: string, extra: object = {}): FakeConn {
  const c = new FakeConn();
  c.handle = room.connect(c);
  c.say({ t: 'hello', v: NET.protocolVersion, name, ...extra });
  return c;
}

/** Runs `n` host ticks. */
function ticks(room: Room, n: number): void {
  for (let i = 0; i < n; i++) room.tick(TICK_DT);
}

const INPUT = { t: 'input', seq: 1, moveX: 0, moveZ: 0, aimX: 10, aimZ: 0, fire: false, weapon: null };

describe('joining', () => {
  it('makes the first player the host and tells everyone who is here', () => {
    const { room } = makeRoom();
    const a = join(room, 'Ana');
    const b = join(room, 'Ben');
    expect(a.ofType('welcome')[0]).toMatchObject({ playerId: 0, isHost: true, roomCode: room.code });
    expect(b.ofType('welcome')[0]).toMatchObject({ playerId: 1, isHost: false });
    const lobby = a.ofType('lobby').at(-1);
    expect(lobby?.players.map((p) => p.name)).toEqual(['Ana', 'Ben']);
    expect(lobby?.players.map((p) => p.isHost)).toEqual([true, false]);
    expect(lobby?.joinUrls).toEqual(['http://192.168.1.5:3000']);
    expect(lobby?.phase).toBe('lobby');
    expect(b.ofType('lobby').at(-1)).toEqual(lobby);
  });

  it('holds at most four players', () => {
    const { room } = makeRoom();
    const players = ['A', 'B', 'C', 'D'].map((n) => join(room, n));
    const fifth = join(room, 'E');
    expect(fifth.ofType('error')[0].code).toBe('room_full');
    expect(fifth.closed).not.toBeNull();
    expect(room.size).toBe(4);
    expect(players.every((p) => p.closed === null)).toBe(true);
  });

  it('reuses the lowest free slot when someone leaves', () => {
    const { room } = makeRoom();
    join(room, 'A');
    const b = join(room, 'B');
    join(room, 'C');
    b.handle.disconnect();
    const d = join(room, 'D');
    expect(d.ofType('welcome')[0].playerId).toBe(1);
  });

  it('cleans, defaults and de-duplicates names', () => {
    expect(sanitizeName('  Ana\u0000\u0007  Maria\n  ')).toBe('Ana Maria');
    expect(sanitizeName('x'.repeat(100))).toHaveLength(NET.nameMaxLength);
    const { room } = makeRoom();
    join(room, 'Ana');
    join(room, 'ana');
    join(room, '   \u0001  ');
    const names = room.lobbyMessage().players.map((p) => p.name);
    expect(names[0]).toBe('Ana');
    expect(names[1]).toBe('ana 2');
    expect(names[2]).toBe('Player 3');
  });

  it('refuses a mismatched protocol version with a clear error', () => {
    const { room } = makeRoom();
    const c = join(room, 'Old', { v: NET.protocolVersion + 1 });
    expect(c.ofType('error')[0].code).toBe('version_mismatch');
    expect(c.closed).not.toBeNull();
    expect(room.size).toBe(0);
  });

  it('checks the room code when one is given (case-insensitively)', () => {
    const { room } = makeRoom();
    expect(join(room, 'A', { roomCode: 'ZZZZ' }).ofType('error')[0].code).toBe('wrong_room');
    const ok = join(room, 'B', { roomCode: room.code.toLowerCase() });
    expect(ok.ofType('welcome')).toHaveLength(1);
  });

  it('refuses a second hello and any message before hello', () => {
    const { room } = makeRoom();
    const a = join(room, 'A');
    a.say({ t: 'hello', v: NET.protocolVersion, name: 'again' });
    expect(a.ofType('error')[0].code).toBe('bad_message');
    expect(room.size).toBe(1);

    const stranger = new FakeConn();
    stranger.handle = room.connect(stranger);
    stranger.say(INPUT);
    stranger.say({ t: 'start' });
    expect(stranger.ofType('error').map((e) => e.code)).toEqual(['not_joined', 'not_joined']);
    // Latency probes are harmless before joining.
    stranger.say({ t: 'ping', ts: 5 });
    expect(stranger.ofType('pong')[0].ts).toBe(5);
  });
});

describe('malformed messages', () => {
  it('answers garbage with an error but keeps the connection', () => {
    const { room } = makeRoom();
    const a = join(room, 'A');
    a.say('{not json');
    a.say({ t: 'dance' });
    expect(a.ofType('error').map((e) => e.code)).toEqual(['bad_message', 'bad_message']);
    expect(a.closed).toBeNull();
    expect(room.size).toBe(1);
  });

  it('closes a connection that sends an oversized message', () => {
    const { room } = makeRoom();
    const a = join(room, 'A');
    a.say('x'.repeat(NET.clientMessageMaxBytes + 1));
    expect(a.closed).not.toBeNull();
    expect(room.size).toBe(0);
  });
});

describe('rate limiting', () => {
  it('drops a burst of input beyond the allowance silently and keeps the connection', () => {
    const { room } = makeRoom();
    const a = join(room, 'A');
    // 200 messages in zero time: the burst allowance passes, the rest are dropped, strikes stay under the limit.
    for (let i = 0; i < 200; i++) a.say({ ...INPUT, seq: i });
    expect(a.closed).toBeNull();
    expect(a.ofType('error')).toHaveLength(0);
  });

  it('disconnects a client that keeps flooding past the limit', () => {
    const { room } = makeRoom();
    const a = join(room, 'A');
    for (let i = 0; i < 2000; i++) a.say({ t: 'ping', ts: i });
    expect(a.closed?.reason).toBe('rate_limited');
    expect(a.ofType('error').at(-1)?.code).toBe('rate_limited');
    expect(room.size).toBe(0);
  });

  it('lets normal traffic through as time passes', () => {
    const { room, clock } = makeRoom();
    const a = join(room, 'A');
    for (let i = 0; i < 100; i++) {
      clock.t += 1000 / NET.inputRatePerSecond;
      a.say({ ...INPUT, seq: i });
    }
    expect(a.closed).toBeNull();
    for (let i = 0; i < 20; i++) {
      clock.t += 1000;
      a.say({ t: 'ping', ts: i });
    }
    expect(a.ofType('pong')).toHaveLength(20);
  });
});

describe('starting a match', () => {
  it('only the host can start, and only from the lobby', () => {
    const { room } = makeRoom();
    const a = join(room, 'Ana');
    const b = join(room, 'Ben');
    b.say({ t: 'start' });
    expect(b.ofType('error')[0].code).toBe('not_host');
    expect(room.phase).toBe('lobby');
    expect(room.state).toBeNull();

    a.say({ t: 'start' });
    expect(room.phase).toBe('playing');
    expect(room.state?.players).toHaveLength(2);
    expect(a.ofType('lobby').at(-1)?.phase).toBe('playing');
    expect(b.ofType('snap')).toHaveLength(1);
  });

  it('starts the mode and difficulty the host picks, shows them in the lobby and keeps them for a rematch', () => {
    const { room } = makeRoom();
    const a = join(room, 'Ana');
    const b = join(room, 'Ben');
    expect(a.ofType('lobby').at(-1)).toMatchObject({ mode: 'classic', difficulty: 'intermediate' });
    a.say({ t: 'start', mode: 'defence', difficulty: 'expert' });
    expect(room.state).toMatchObject({ mode: 'defence', difficulty: 'expert' });
    expect(room.state?.base).not.toBeNull();
    expect(b.ofType('lobby').at(-1)).toMatchObject({ mode: 'defence', difficulty: 'expert' });
    expect(b.ofType('snap').at(-1)).toMatchObject({ mode: 'defence' });
    // A start without a choice (the "play again" button) keeps the last one.
    room.phase = 'over';
    a.say({ t: 'start' });
    expect(room.state).toMatchObject({ mode: 'defence', difficulty: 'expert' });
  });

  it('ignores a mode choice from a guest', () => {
    const { room } = makeRoom();
    join(room, 'Ana');
    const b = join(room, 'Ben');
    b.say({ t: 'start', mode: 'defence' });
    expect(b.ofType('error')[0].code).toBe('not_host');
    expect(room.mode).toBe('classic');
  });

  it('applies a guest build command once in Defence, and ignores it in Classic', () => {
    const { room } = makeRoom();
    const a = join(room, 'Ana');
    const b = join(room, 'Ben');
    a.say({ t: 'start', mode: 'defence' });
    const state = room.state!;
    const guest = state.players[1];
    guest.money = 1000;
    const before = state.structures.length;
    // Place a barricade a few steps in front of the guest, inside build range.
    const x = guest.x + guest.dirX * 2;
    const z = guest.z + guest.dirZ * 2;
    b.say({ t: 'input', seq: 1, moveX: 0, moveZ: 0, aimX: x, aimZ: z, fire: false, weapon: null, build: { kind: 'place', structure: 'barricade', x, z } });
    ticks(room, 2);
    expect(state.structures.length).toBe(before + 1);
    // One-shot: more ticks do not place it again.
    ticks(room, 10);
    expect(state.structures.length).toBe(before + 1);

    const classic = makeRoom().room;
    const c = join(classic, 'Cy');
    c.say({ t: 'start' });
    c.say({ t: 'input', seq: 1, moveX: 0, moveZ: 0, aimX: 1, aimZ: 1, fire: false, weapon: null, build: { kind: 'place', structure: 'barricade', x: 1, z: 1 } });
    ticks(classic, 2);
    expect(classic.state?.structures).toEqual([]);
  });

  it('delivers a guest ping to everyone once, limits spam, and clamps the point', () => {
    const { room } = makeRoom();
    const a = join(room, 'Ana');
    const b = join(room, 'Ben');
    a.say({ t: 'start' });
    const ping = (x: number, z: number, kind = 'danger') => ({ t: 'input', seq: 1, moveX: 0, moveZ: 0, aimX: 0, aimZ: 0, fire: false, weapon: null, ping: { kind, x, z } });
    b.say(ping(5, 6));
    // A second ping in the same instant is inside the cooldown and is dropped.
    ticks(room, 1);
    b.say(ping(1, 1, 'help'));
    ticks(room, 12);
    const seen = (c: FakeConn) => c.ofType('snap').flatMap((m) => m.events).filter((e) => e.type === 'ping');
    expect(seen(a)).toEqual([{ type: 'ping', player: 1, kind: 'danger', x: 5, z: 6 }]);
    expect(seen(b)).toHaveLength(1);

    // A point far outside the arena is pulled back to its edge, and an unknown kind is refused as a bad message.
    ticks(room, 60);
    b.say(ping(99999, -99999));
    ticks(room, 12);
    const far = seen(a).at(-1);
    expect(far).toMatchObject({ player: 1, x: 40, z: -40 });
    b.say(ping(1, 1, 'dance'));
    expect(b.ofType('error').at(-1)?.code).toBe('bad_message');
  });

  it('refuses newcomers once the match is running', () => {
    const { room } = makeRoom();
    const a = join(room, 'Ana');
    a.say({ t: 'start' });
    expect(join(room, 'Late').ofType('error')[0].code).toBe('game_started');
  });

  it('leaves empty slots downed and disconnected', () => {
    const { room } = makeRoom();
    const a = join(room, 'A');
    const b = join(room, 'B');
    const c = join(room, 'C');
    b.handle.disconnect();
    a.say({ t: 'start' });
    const players = room.state?.players ?? [];
    expect(players).toHaveLength(3);
    expect(players.map((p) => p.connected)).toEqual([true, false, true]);
    expect(players[1].hp).toBe(0);
    expect(c.ofType('welcome')[0].playerId).toBe(2);
  });
});

describe('running a match', () => {
  it('sends snapshots at the configured rate, identical for every player', () => {
    const { room } = makeRoom();
    const a = join(room, 'Ana');
    const b = join(room, 'Ben');
    a.say({ t: 'start' });
    ticks(room, NET.hostTickRate);
    // One immediate snapshot at the start plus one every hostTickRate / snapshotRate ticks.
    expect(a.ofType('snap')).toHaveLength(1 + NET.snapshotRate);
    expect(b.texts.filter((t) => t.includes('"t":"snap"'))).toEqual(a.texts.filter((t) => t.includes('"t":"snap"')));
    const snaps = a.ofType('snap');
    expect(snaps.at(-1)?.tick).toBe(NET.hostTickRate);
    expect(snaps.at(-1)?.players).toHaveLength(2);
  });

  it('moves each player by their own input, clamped to the speed limit', () => {
    const { room } = makeRoom();
    const a = join(room, 'Ana');
    const b = join(room, 'Ben');
    a.say({ t: 'start' });
    const [p0, p1] = room.state?.players ?? [];
    const start = { x0: p0.x, x1: p1.x, z1: p1.z };
    // Ana asks for an absurd speed; Ben stands still.
    a.say({ ...INPUT, moveX: 9999, aimX: 1e9, aimZ: 1e9 });
    b.say({ ...INPUT, seq: 2 });
    ticks(room, 30);
    const walked = p0.x - start.x0;
    expect(walked).toBeGreaterThan(1);
    expect(walked).toBeLessThanOrEqual(PLAYER.speed * 30 * TICK_DT + 1e-6);
    expect(p1.x).toBe(start.x1);
    expect(p1.z).toBe(start.z1);
  });

  it('ignores a request for a weapon the player has not unlocked', () => {
    const { room } = makeRoom();
    const a = join(room, 'Ana');
    a.say({ t: 'start' });
    a.say({ ...INPUT, weapon: 'minigun' });
    ticks(room, 5);
    expect(room.state?.players[0].weapon).toBe('pistol');
  });

  it('keeps going when a player leaves, and downs the leaver', () => {
    const { room, clock } = makeRoom();
    const a = join(room, 'Ana');
    const b = join(room, 'Ben');
    a.say({ t: 'start' });
    b.handle.disconnect();
    // The slot is held for the grace period; once it passes, the leaver is downed and gone.
    clock.t += NET.reconnectGraceMs + 1;
    ticks(room, 10);
    const p1 = room.state?.players[1];
    expect(p1?.connected).toBe(false);
    expect(p1?.hp).toBe(0);
    expect(room.phase).toBe('playing');
    expect(a.ofType('lobby').at(-1)?.players.map((p) => p.name)).toEqual(['Ana']);
  });

  it('ends when everyone is down, sends a final snapshot, and the host can start again', () => {
    const { room } = makeRoom();
    const a = join(room, 'Ana');
    a.say({ t: 'start' });
    if (room.state) room.state.players[0].hp = 0;
    ticks(room, 1);
    expect(room.phase).toBe('over');
    expect(a.ofType('snap').at(-1)?.over).toBe(true);
    expect(a.ofType('lobby').at(-1)?.phase).toBe('over');

    a.say({ t: 'start' });
    expect(room.phase).toBe('playing');
    expect(room.state?.tick).toBe(0);
    expect(room.state?.players[0].hp).toBe(PLAYER.maxHp);
  });
});

describe('host leaving', () => {
  it('sends everyone home and reopens an empty room', () => {
    const { room } = makeRoom();
    const a = join(room, 'Ana');
    const b = join(room, 'Ben');
    a.say({ t: 'start' });
    a.say({ t: 'leave' });
    expect(b.ofType('error').at(-1)?.code).toBe('host_left');
    expect(b.closed).not.toBeNull();
    expect(room.size).toBe(0);
    expect(room.phase).toBe('lobby');
    expect(join(room, 'Cy').ofType('welcome')[0].isHost).toBe(true);
  });

  it('a polite leave message also disconnects the player', () => {
    const { room } = makeRoom();
    join(room, 'Ana');
    const b = join(room, 'Ben');
    b.say({ t: 'leave' });
    expect(b.closed).not.toBeNull();
    expect(room.size).toBe(1);
  });
});

describe('away players and reconnecting', () => {
  /** Starts a two-player match and returns the pieces the tests need. */
  function startTwo(): { room: Room; clock: { t: number }; a: FakeConn; b: FakeConn } {
    const { room, clock } = makeRoom();
    const a = join(room, 'Ana');
    const b = join(room, 'Ben');
    a.say({ t: 'start' });
    return { room, clock, a, b };
  }

  it('marks a player away when their input stops, and releases their held keys', () => {
    const { room, clock, a, b } = startTwo();
    a.say({ ...INPUT, moveX: 1 });
    b.say({ ...INPUT, seq: 2 });
    ticks(room, 10);
    const x = room.state?.players[0].x ?? 0;
    expect(x).toBeGreaterThan(0);
    // Ana's window is minimized: no more input arrives, only time passes.
    clock.t += NET.awayAfterMs + 1;
    b.say({ ...INPUT, seq: 3 });
    ticks(room, NET.hostTickRate);
    expect(room.state?.players[0].x).toBeCloseTo(room.state?.players[0].prevX ?? 0);
    const snap = b.ofType('snap').at(-1);
    expect(snap?.players.map((p) => p.away)).toEqual([true, false]);
    // Her input resumes: she is back and moves again.
    a.say({ ...INPUT, moveX: 1, seq: 4 });
    const before = room.state?.players[0].x ?? 0;
    ticks(room, 10);
    expect(room.state?.players[0].x).toBeGreaterThan(before);
  });

  it('holds a dropped player slot and gives it back to a client with the token', () => {
    const { room, clock, a, b } = startTwo();
    const token = b.ofType('welcome')[0].token;
    b.handle.disconnect();
    expect(a.ofType('lobby').at(-1)?.players.find((p) => p.name === 'Ben')?.connected).toBe(false);
    clock.t += 5000;
    ticks(room, 5);
    expect(room.state?.players[1].connected).toBe(true);

    const b2 = new FakeConn();
    b2.handle = room.connect(b2);
    b2.say({ t: 'hello', v: NET.protocolVersion, name: 'Ben', resume: token });
    expect(b2.ofType('welcome')[0]).toMatchObject({ playerId: 1, isHost: false, token });
    expect(b2.ofType('snap')).toHaveLength(1);
    expect(a.ofType('lobby').at(-1)?.players.find((p) => p.name === 'Ben')?.connected).toBe(true);
    // The old socket closing late must not drop the returned player again.
    b.handle.disconnect();
    expect(a.ofType('lobby').at(-1)?.players.find((p) => p.name === 'Ben')?.connected).toBe(true);
  });

  it('keeps the room alive while the host reconnects, and closes it when the grace ends', () => {
    const { room, clock, a, b } = startTwo();
    a.handle.disconnect();
    expect(b.ofType('error')).toHaveLength(0);
    clock.t += NET.reconnectGraceMs - 1000;
    ticks(room, 1);
    expect(room.size).toBe(2);
    clock.t += 2000;
    ticks(room, 1);
    expect(b.ofType('error').at(-1)?.code).toBe('host_left');
    expect(room.size).toBe(0);
  });

  it('refuses a resume with an unknown token', () => {
    const { room } = startTwo();
    const c = new FakeConn();
    c.handle = room.connect(c);
    c.say({ t: 'hello', v: NET.protocolVersion, name: 'X', resume: 'NOPE' });
    expect(c.ofType('error')[0].code).toBe('session_expired');
    expect(c.closed).not.toBeNull();
  });
});

describe('lobby pings', () => {
  it('shows each player\'s reported ping in the lobby, at most about once a second', () => {
    const { room, clock } = makeRoom();
    const a = join(room, 'Ana');
    const b = join(room, 'Ben');
    // Nobody has reported anything yet, so no ping is shown.
    expect(a.ofType('lobby').at(-1)?.players.every((p) => p.ping === undefined)).toBe(true);

    clock.t = 2000;
    a.say({ t: 'ping', ts: 1, rtt: 42.4 });
    b.say({ t: 'ping', ts: 1, rtt: 130 });
    const before = a.ofType('lobby').length;
    room.tick(TICK_DT);
    const lobby = a.ofType('lobby').at(-1);
    expect(a.ofType('lobby').length).toBe(before + 1);
    expect(lobby?.players.map((p) => p.ping)).toEqual([42, 130]);
    // Everyone gets the same message.
    expect(b.ofType('lobby').at(-1)).toEqual(lobby);

    // A changed ping inside the throttle window waits; an unchanged one sends nothing.
    clock.t = 2400;
    a.say({ t: 'ping', ts: 2, rtt: 60 });
    room.tick(TICK_DT);
    expect(a.ofType('lobby').length).toBe(before + 1);
    clock.t = 3000;
    room.tick(TICK_DT);
    expect(a.ofType('lobby').at(-1)?.players[0].ping).toBe(60);
    const sent = a.ofType('lobby').length;
    a.say({ t: 'ping', ts: 3, rtt: 60 });
    clock.t = 5000;
    room.tick(TICK_DT);
    expect(a.ofType('lobby').length).toBe(sent);
  });

  it('clamps an absurd reported ping and ignores one from a stranger', () => {
    const { room, clock } = makeRoom();
    const a = join(room, 'Ana');
    const stranger = new FakeConn();
    stranger.handle = room.connect(stranger);
    clock.t = 2000;
    stranger.say({ t: 'ping', ts: 1, rtt: 10 });
    a.say({ t: 'ping', ts: 1, rtt: 9_999_999 });
    room.tick(TICK_DT);
    expect(a.ofType('lobby').at(-1)?.players[0].ping).toBe(NET.maxReportedPingMs);
  });
});
