import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { NET } from '../../shared/config/net';
import { parseServerMessage, type ServerMessage } from '../../shared/protocol/messages';
import { startHost, type HostHandle } from '../../server/host';

let host: HostHandle;
let dir: string;
const open: WebSocket[] = [];

/** A socket client that records every message the host sends. */
interface TestClient {
  ws: WebSocket;
  msgs: ServerMessage[];
  closeCode: number | null;
  /** Resolves with the first (existing or future) message that matches. */
  waitFor(pred: (m: ServerMessage) => boolean, ms?: number): Promise<ServerMessage>;
  /** Sends a JSON message. */
  say(msg: object): void;
}

/**
 * Connects a client to the test host and waits for the socket to open.
 * @param path WebSocket path.
 */
async function connect(path = '/ws'): Promise<TestClient> {
  const ws = new WebSocket(`ws://127.0.0.1:${host.port}${path}`);
  open.push(ws);
  const client: TestClient = {
    ws,
    msgs: [],
    closeCode: null,
    waitFor: (pred, ms = 3000) =>
      new Promise((resolve, reject) => {
        const found = client.msgs.find(pred);
        if (found) return resolve(found);
        const timer = setTimeout(() => reject(new Error('timed out waiting for a message')), ms);
        /** Checks each new message against the predicate. */
        const onMessage = (): void => {
          const m = client.msgs.find(pred);
          if (m) {
            clearTimeout(timer);
            ws.off('message', onMessage);
            resolve(m);
          }
        };
        ws.on('message', onMessage);
      }),
    say: (msg) => ws.send(JSON.stringify(msg)),
  };
  ws.on('message', (data) => {
    const m = parseServerMessage(data.toString());
    if (m) client.msgs.push(m);
  });
  ws.on('close', (code) => {
    client.closeCode = code;
  });
  await new Promise<void>((resolve, reject) => {
    ws.once('open', () => resolve());
    ws.once('error', reject);
  });
  return client;
}

/**
 * Resolves when a socket closes.
 * @param ws The socket.
 */
function closed(ws: WebSocket): Promise<number> {
  return new Promise((resolve) => {
    if (ws.readyState === WebSocket.CLOSED) resolve(1006);
    ws.once('close', (code) => resolve(code));
  });
}

/**
 * Makes a raw GET so the path reaches the server unnormalised (fetch would collapse `..`).
 * @param path Raw request path.
 */
function rawGet(path: string): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port: host.port, path, method: 'GET' }, (res) => {
      let body = '';
      res.on('data', (c: Buffer) => (body += c.toString()));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body }));
    });
    req.on('error', reject);
    req.end();
  });
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'deadbox-host-'));
  mkdirSync(join(dir, 'assets'));
  writeFileSync(join(dir, 'index.html'), '<!doctype html><title>game</title>');
  writeFileSync(join(dir, 'assets', 'app.js'), 'console.log(1)');
  writeFileSync(join(dir, '..', 'deadbox-secret.txt'), 'top secret');
  host = await startHost({ port: 0, host: '127.0.0.1', staticDir: dir, joinUrls: ['http://192.168.1.9:3000'] });
});

afterAll(async () => {
  for (const ws of open) ws.terminate();
  await host.close();
  rmSync(dir, { recursive: true, force: true });
  rmSync(join(dir, '..', 'deadbox-secret.txt'), { force: true });
});

describe('static files', () => {
  it('serves the client, assets with the right type, and falls back to index.html for routes', async () => {
    const root = await rawGet('/');
    expect(root.status).toBe(200);
    expect(root.body).toContain('<title>game</title>');
    const route = await rawGet('/lobby/abc');
    expect(route.body).toContain('<title>game</title>');
    const js = await fetch(`http://127.0.0.1:${host.port}/assets/app.js`);
    expect(js.headers.get('content-type')).toContain('javascript');
    expect(js.headers.get('x-content-type-options')).toBe('nosniff');
    expect((await rawGet('/assets/missing.js')).status).toBe(404);
  });

  it('refuses paths that climb out of the folder', async () => {
    for (const p of ['/..%2fdeadbox-secret.txt', '/%2e%2e/deadbox-secret.txt', '/assets/..%2f..%2fdeadbox-secret.txt']) {
      const r = await rawGet(p);
      expect(r.status, p).not.toBe(200);
      expect(r.body).not.toContain('top secret');
    }
  });

  it('only allows GET and HEAD', async () => {
    const res = await fetch(`http://127.0.0.1:${host.port}/`, { method: 'POST' });
    expect(res.status).toBe(405);
  });
});

describe('a LAN match over real sockets', () => {
  it('lets two players join, the host start, and both receive the same snapshots', async () => {
    const a = await connect();
    const b = await connect();
    a.say({ t: 'hello', v: NET.protocolVersion, name: 'Ana' });
    const welcomeA = await a.waitFor((m) => m.t === 'welcome');
    expect(welcomeA).toMatchObject({ playerId: 0, isHost: true, roomCode: host.room.code });
    b.say({ t: 'hello', v: NET.protocolVersion, name: 'Ben', roomCode: host.room.code });
    await b.waitFor((m) => m.t === 'welcome');
    const lobby = await a.waitFor((m) => m.t === 'lobby' && m.players.length === 2);
    expect(lobby).toMatchObject({ phase: 'lobby', joinUrls: ['http://192.168.1.9:3000'] });

    b.say({ t: 'start' });
    await b.waitFor((m) => m.t === 'error' && m.code === 'not_host');
    a.say({ t: 'start' });
    await a.waitFor((m) => m.t === 'lobby' && m.phase === 'playing');

    // Ana runs right; both clients must see her move in the host's authoritative state.
    a.say({ t: 'input', seq: 1, moveX: 1, moveZ: 0, aimX: 30, aimZ: 0, fire: false, weapon: null });
    const moved = await b.waitFor((m) => m.t === 'snap' && m.players[0].x > 0.5, 4000);
    expect(moved.t === 'snap' && moved.players).toHaveLength(2);
    await a.waitFor((m) => m.t === 'snap' && m.tick >= 30);

    // The host's tick counter is the single source of truth: snapshots with the same tick are identical.
    const snapsA = a.msgs.filter((m) => m.t === 'snap');
    const snapsB = b.msgs.filter((m) => m.t === 'snap');
    const common = snapsA.find((s) => s.t === 'snap' && s.tick > 0 && snapsB.some((o) => o.t === 'snap' && o.tick === s.tick));
    expect(common).toBeDefined();
    const sameTick = snapsB.find((o) => o.t === 'snap' && common?.t === 'snap' && o.tick === common.tick);
    expect(JSON.stringify(sameTick)).toBe(JSON.stringify(common));

    // A polite leave ends the room at once (a dropped socket would get a reconnect grace period instead).
    a.say({ t: 'leave' });
    await b.waitFor((m) => m.t === 'error' && m.code === 'host_left');
    expect(await closed(b.ws)).toBe(1000);
  });
});

describe('hostile clients', () => {
  it('closes a connection that sends an oversized message', async () => {
    const c = await connect();
    c.ws.send('x'.repeat(NET.clientMessageMaxBytes * 3));
    expect(await closed(c.ws)).toBe(1009);
  });

  it('closes a connection that sends binary data', async () => {
    const c = await connect();
    c.ws.send(Buffer.from([1, 2, 3]));
    expect(await closed(c.ws)).toBe(1003);
  });

  it('answers garbage with an error and survives', async () => {
    const c = await connect();
    c.ws.send('{{{');
    await c.waitFor((m) => m.t === 'error' && m.code === 'bad_message');
    c.say({ t: 'ping', ts: 7 });
    expect(await c.waitFor((m) => m.t === 'pong')).toMatchObject({ ts: 7 });
    expect(host.room.size).toBe(0);
  });

  it('rejects an old client with a version error', async () => {
    const c = await connect();
    c.say({ t: 'hello', v: 0, name: 'Old' });
    await c.waitFor((m) => m.t === 'error' && m.code === 'version_mismatch');
    expect(await closed(c.ws)).toBe(1008);
  });

  it('does not accept sockets on other paths', async () => {
    await expect(connect('/elsewhere')).rejects.toBeDefined();
  });
});
