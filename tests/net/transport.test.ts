import { describe, expect, it, vi } from 'vitest';
import { TICK_DT } from '../../shared/config/game';
import { NET } from '../../shared/config/net';
import { parseServerMessage, type ServerMessage } from '../../shared/protocol/messages';
import { Room } from '../../shared/room/room';
import { FixedStepper } from '../../shared/room/stepper';
import { HostClient } from '../../src/net/hostClient';
import { LoopbackTransport, type Transport } from '../../src/net/transport';

/**
 * Connects a loopback transport to a room, like the browser host does for its own player.
 * @param room The room to join.
 * @returns A transport for `HostClient`.
 */
function loopbackTo(room: Room): Transport {
  let handle: ReturnType<Room['connect']> | null = null;
  return new LoopbackTransport(
    (text) => handle?.receive(text),
    () => handle?.disconnect(),
    (toClient, closeClient) => {
      handle = room.connect({ send: toClient, close: closeClient });
    },
  );
}

describe('LoopbackTransport', () => {
  it('opens asynchronously, carries messages both ways and closes once', async () => {
    const room = new Room({ now: () => performance.now(), random: Math.random });
    const t = loopbackTo(room);
    const received: ServerMessage[] = [];
    const closes: number[] = [];
    t.onmessage = (text) => {
      const m = parseServerMessage(text);
      if (m) received.push(m);
    };
    t.onclose = (code) => closes.push(code);
    const opened = new Promise<void>((resolve) => (t.onopen = resolve));
    // Events are never delivered synchronously, so setting handlers after construction is safe.
    expect(received).toHaveLength(0);
    await opened;
    expect(t.isOpen).toBe(true);

    t.send(JSON.stringify({ t: 'hello', v: NET.protocolVersion, name: 'Ana' }));
    await vi.waitFor(() => expect(received.some((m) => m.t === 'welcome')).toBe(true));
    expect(room.size).toBe(1);

    t.close(1000, 'bye');
    t.close(1000, 'again');
    await vi.waitFor(() => expect(closes).toEqual([1000]));
    expect(room.size).toBe(0);
    expect(t.isOpen).toBe(false);
  });

  it('lets the room close the client side', async () => {
    const room = new Room({ now: () => performance.now(), random: Math.random });
    const t = loopbackTo(room);
    const closes: number[] = [];
    t.onclose = (code) => closes.push(code);
    t.send(JSON.stringify({ t: 'hello', v: NET.protocolVersion + 1, name: 'Old' }));
    // A version mismatch makes the room close the connection.
    await vi.waitFor(() => expect(closes).toHaveLength(1));
    expect(t.isOpen).toBe(false);
  });

  it('works with HostClient end to end: join, then a second client sees the lobby', async () => {
    const room = new Room({ now: () => performance.now(), random: Math.random });
    const host = new HostClient(() => loopbackTo(room), { name: 'Host' });
    const guest = new HostClient(() => loopbackTo(room), { name: 'Guest', roomCode: room.code });
    const lobbies: number[] = [];
    guest.onMessage((m) => {
      if (m.t === 'lobby') lobbies.push(m.players.length);
    });
    await vi.waitFor(() => expect(lobbies.at(-1)).toBe(2));
    host.close();
    guest.close();
  });
});

describe('FixedStepper', () => {
  it('runs one tick per elapsed TICK_DT and carries the remainder', () => {
    const tick = vi.fn();
    const s = new FixedStepper(tick, 0);
    s.advance(TICK_DT * 1000 * 0.5);
    expect(tick).toHaveBeenCalledTimes(0);
    s.advance(TICK_DT * 1000 * 1.0);
    expect(tick).toHaveBeenCalledTimes(1);
    // advance() takes absolute time: 2.5 more tick lengths pass, so two ticks run and half a tick carries over.
    s.advance(TICK_DT * 1000 * 3.5);
    expect(tick).toHaveBeenCalledTimes(3);
    expect(tick).toHaveBeenCalledWith(TICK_DT);
  });

  it('caps the catch-up after a long stall', () => {
    const tick = vi.fn();
    const s = new FixedStepper(tick, 0);
    s.advance(60_000);
    expect(tick.mock.calls.length).toBeLessThanOrEqual(Math.ceil(NET.maxCatchUpSeconds / TICK_DT));
  });
});
