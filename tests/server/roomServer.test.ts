import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { NET } from '../../shared/config/net';
import { parseServerMessage, roomListSchema, serverHealthSchema, type ServerMessage } from '../../shared/protocol/messages';
import { isLanOrigin, startRoomServer, type RoomServerHandle, type RoomServerOptions } from '../../server/roomServer';

const cleanup: (() => Promise<void> | void)[] = [];

afterEach(async () => {
  while (cleanup.length) await cleanup.pop()?.();
});

/** The page origin the tests pretend to be. */
const SITE = 'https://deadbox.example';

/**
 * Starts a room server on a free local port.
 * @param overrides Option overrides.
 * @returns The running server.
 */
async function start(overrides: Partial<RoomServerOptions> = {}): Promise<RoomServerHandle> {
  const server = await startRoomServer({ port: 0, host: '127.0.0.1', allowedOrigins: [SITE], maxRooms: 4, trustProxy: false, ...overrides });
  cleanup.push(() => server.close());
  return server;
}

/**
 * Asks the server to open a room.
 * @param server The server.
 * @param body Request body.
 * @param origin Page origin header.
 * @returns The response.
 */
async function createRoom(server: RoomServerHandle, body: object = {}, origin = SITE): Promise<Response> {
  return fetch(`http://127.0.0.1:${server.port}/api/rooms`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify(body),
  });
}

/** A test player: its socket, every message it got, and how it closed. */
interface Player {
  ws: WebSocket;
  msgs: ServerMessage[];
  closed: Promise<number>;
  waitFor(pred: (m: ServerMessage) => boolean): Promise<ServerMessage>;
}

/**
 * Connects a player to a room and says hello.
 * @param server The server.
 * @param code Room code in the path.
 * @param name Display name.
 * @param origin Page origin header.
 * @returns The player.
 */
function connect(server: RoomServerHandle, code: string, name: string, origin = SITE): Player {
  const ws = new WebSocket(`ws://127.0.0.1:${server.port}/ws/${code}`, { headers: { Origin: origin } });
  cleanup.push(() => ws.terminate());
  const msgs: ServerMessage[] = [];
  const listeners = new Set<() => void>();
  ws.on('open', () => ws.send(JSON.stringify({ t: 'hello', v: NET.protocolVersion, name, roomCode: code })));
  ws.on('message', (d) => {
    const m = parseServerMessage(d.toString());
    if (m) msgs.push(m);
    for (const l of listeners) l();
  });
  ws.on('error', () => undefined);
  const closed = new Promise<number>((resolve) => ws.on('close', (c) => resolve(c)));
  return {
    ws,
    msgs,
    closed,
    waitFor: (pred) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('timed out')), 3000);
        /** Resolves once a matching message has arrived. */
        const check = (): void => {
          const m = msgs.find(pred);
          if (m) {
            clearTimeout(timer);
            listeners.delete(check);
            resolve(m);
          }
        };
        listeners.add(check);
        check();
      }),
  };
}

describe('cloud room server', () => {
  it('reports its health to anyone', async () => {
    const server = await start({ region: 'Europe' });
    const res = await fetch(`http://127.0.0.1:${server.port}/healthz`);
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    expect(serverHealthSchema.parse(await res.json())).toEqual({ ok: true, protocol: NET.protocolVersion, rooms: 0, maxRooms: 4, region: 'Europe' });
  });

  it('opens a room that a host and a guest join with its code', async () => {
    const server = await start();
    const res = await createRoom(server);
    expect(res.status).toBe(201);
    expect(res.headers.get('access-control-allow-origin')).toBe(SITE);
    const { code } = (await res.json()) as { code: string };

    const host = connect(server, code, 'Ana');
    const hostWelcome = await host.waitFor((m) => m.t === 'welcome');
    expect(hostWelcome).toMatchObject({ isHost: true, roomCode: code });

    const guest = connect(server, code.toLowerCase(), 'Ben');
    expect(await guest.waitFor((m) => m.t === 'welcome')).toMatchObject({ isHost: false, roomCode: code });
    const lobby = await host.waitFor((m) => m.t === 'lobby' && m.players.length === 2);
    expect(lobby).toMatchObject({ t: 'lobby', roomCode: code });
  });

  it('closes a socket for an unknown code with the room-not-found code', async () => {
    const server = await start();
    const player = connect(server, 'ZZZZ', 'Ana');
    expect(await player.closed).toBe(NET.roomNotFoundCloseCode);
  });

  it('refuses pages from origins it does not know', async () => {
    const server = await start();
    expect((await createRoom(server, {}, 'https://evil.example')).status).toBe(403);
    const { code } = (await (await createRoom(server)).json()) as { code: string };
    const intruder = connect(server, code, 'Eve', 'https://evil.example');
    // The upgrade is refused, so the socket never opens (1006: closed abnormally).
    expect(await intruder.closed).toBe(1006);
  });

  it('accepts a LAN host page only when local origins are allowed', async () => {
    const strict = await start();
    expect((await createRoom(strict, {}, 'http://192.168.1.20:3000')).status).toBe(403);
    const lanFriendly = await start({ allowLanOrigins: true });
    expect((await createRoom(lanFriendly, {}, 'http://192.168.1.20:3000')).status).toBe(201);
    expect((await createRoom(lanFriendly, {}, 'https://evil.example')).status).toBe(403);
  });

  it('recognises local network origins', () => {
    for (const o of ['http://localhost:3000', 'http://127.0.0.1:5173', 'http://10.0.0.5:3000', 'http://172.20.1.1', 'http://192.168.1.20:3000', 'http://deadbox.local']) {
      expect(isLanOrigin(o)).toBe(true);
    }
    for (const o of ['https://example.com', 'http://172.32.0.1', 'http://8.8.8.8', 'file://x', 'not a url']) expect(isLanOrigin(o)).toBe(false);
  });

  it('says when it is full', async () => {
    const server = await start({ maxRooms: 1 });
    expect((await createRoom(server)).status).toBe(201);
    expect((await createRoom(server)).status).toBe(503);
  });

  it('limits how fast one address opens rooms', async () => {
    const server = await start({ maxRooms: 64 });
    const statuses: number[] = [];
    for (let i = 0; i < NET.cloudCreateBurst + 1; i++) statuses.push((await createRoom(server)).status);
    expect(statuses.slice(0, NET.cloudCreateBurst).every((s) => s === 201)).toBe(true);
    expect(statuses.at(-1)).toBe(429);
  });

  it('rejects a malformed request body', async () => {
    const server = await start();
    expect((await createRoom(server, { listed: 'yes' })).status).toBe(400);
  });

  it('lists public rooms with a host, but not private ones', async () => {
    const server = await start();
    const pub = ((await (await createRoom(server, { listed: true })).json()) as { code: string }).code;
    const priv = ((await (await createRoom(server, { listed: false })).json()) as { code: string }).code;
    const a = connect(server, pub, 'Ana');
    const b = connect(server, priv, 'Ben');
    await a.waitFor((m) => m.t === 'welcome');
    await b.waitFor((m) => m.t === 'welcome');

    const res = await fetch(`http://127.0.0.1:${server.port}/api/rooms`);
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    const { rooms } = roomListSchema.parse(await res.json());
    expect(rooms.map((r) => r.code)).toEqual([pub]);
    expect(rooms[0]).toMatchObject({ hostName: 'Ana', players: 1, open: true });
  });

  it('answers the CORS preflight for allowed pages', async () => {
    const server = await start();
    const res = await fetch(`http://127.0.0.1:${server.port}/api/rooms`, { method: 'OPTIONS', headers: { Origin: SITE } });
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-origin')).toBe(SITE);
    expect(res.headers.get('access-control-allow-methods')).toContain('POST');
  });
});
