import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { NET } from '../../shared/config/net';
import type { ServerMessage } from '../../shared/protocol/messages';
import { startHost, type HostHandle } from '../../server/host';
import { fetchRoomInfo, HostClient, hostSocketUrl, type CloseInfo } from '../../src/net/hostClient';

let host: HostHandle;
const clients: HostClient[] = [];

/**
 * Opens a client and records its messages.
 * @param name Display name.
 * @param extra Extra client options.
 */
function open(name: string, extra: { roomCode?: string; pingIntervalMs?: number } = {}): { client: HostClient; msgs: ServerMessage[]; closes: CloseInfo[] } {
  const client = new HostClient(`ws://127.0.0.1:${host.port}/ws`, { name, ...extra });
  clients.push(client);
  const msgs: ServerMessage[] = [];
  const closes: CloseInfo[] = [];
  client.onMessage((m) => msgs.push(m));
  client.onClose((c) => closes.push(c));
  return { client, msgs, closes };
}

beforeAll(async () => {
  host = await startHost({ port: 0, host: '127.0.0.1', joinUrls: ['http://192.168.1.9:3000'] });
});

afterAll(async () => {
  for (const c of clients) c.close();
  await host.close();
});

describe('hostSocketUrl', () => {
  it('uses ws for http pages and wss for https pages', () => {
    expect(hostSocketUrl({ protocol: 'http:', host: '192.168.1.5:3000' })).toBe('ws://192.168.1.5:3000/ws');
    expect(hostSocketUrl({ protocol: 'https:', host: 'example.test' })).toBe('wss://example.test/ws');
  });
});

describe('room info', () => {
  it('reports an empty room, then one with a host', async () => {
    const origin = `http://127.0.0.1:${host.port}`;
    const before = await fetchRoomInfo(origin);
    expect(before).toMatchObject({ hasHost: false, phase: 'lobby', players: 0, maxPlayers: NET.maxPlayers, joinUrls: ['http://192.168.1.9:3000'] });
    expect(before.roomCode).toBe(host.room.code);

    const a = open('Ana');
    await vi.waitFor(() => expect(a.msgs.some((m) => m.t === 'welcome')).toBe(true));
    const during = await fetchRoomInfo(origin);
    expect(during).toMatchObject({ hasHost: true, players: 1, phase: 'lobby' });
    a.client.close();
    await vi.waitFor(async () => expect((await fetchRoomInfo(origin)).hasHost).toBe(false));
  });

  it('fails clearly when nothing is listening or the answer is not a host', async () => {
    await expect(fetchRoomInfo('http://127.0.0.1:1')).rejects.toBeDefined();
    // The static fallback is not a JSON room description.
    await expect(fetchRoomInfo(`http://127.0.0.1:${host.port}/nope`)).rejects.toBeDefined();
  });
});

describe('HostClient', () => {
  it('says hello on its own, then receives welcome and lobby', async () => {
    const a = open('Ana');
    await vi.waitFor(() => expect(a.msgs.map((m) => m.t)).toEqual(expect.arrayContaining(['welcome', 'lobby'])));
    expect(a.msgs.find((m) => m.t === 'welcome')).toMatchObject({ playerId: 0, isHost: true });
    expect(a.client.isOpen).toBe(true);
    a.client.close();
    expect(a.client.isOpen).toBe(false);
    expect(a.closes).toHaveLength(1);
  });

  it('measures latency with pings', async () => {
    const a = open('Ana', { pingIntervalMs: 20 });
    await vi.waitFor(() => expect(a.msgs.some((m) => m.t === 'pong')).toBe(true));
    expect(a.client.latencyMs).toBeGreaterThanOrEqual(0);
    expect(a.client.latencyMs).toBeLessThan(500);
    a.client.close();
  });

  it('reports errors from the host and the connection closing', async () => {
    const a = open('Ana');
    await vi.waitFor(() => expect(a.msgs.some((m) => m.t === 'welcome')).toBe(true));
    const b = open('Wrong', { roomCode: 'ZZZZ' });
    await vi.waitFor(() => expect(b.msgs.some((m) => m.t === 'error' && m.code === 'wrong_room')).toBe(true));
    await vi.waitFor(() => expect(b.closes).toHaveLength(1));
    a.client.close();
  });

  it('tells listeners when the host goes away, exactly once', async () => {
    const a = open('Ana');
    const b = open('Ben');
    await vi.waitFor(() => expect(b.msgs.some((m) => m.t === 'welcome')).toBe(true));
    a.client.close();
    await vi.waitFor(() => expect(b.msgs.some((m) => m.t === 'error' && m.code === 'host_left')).toBe(true));
    await vi.waitFor(() => expect(b.closes).toHaveLength(1));
    expect(b.closes).toHaveLength(1);
  });

  it('ignores sends after it has closed', () => {
    const a = open('Ana');
    a.client.close();
    expect(() => a.client.send({ t: 'ping', ts: 1 })).not.toThrow();
  });
});
