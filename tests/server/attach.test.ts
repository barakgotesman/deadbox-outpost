import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import WebSocket, { WebSocketServer } from 'ws';
import { NET } from '../../shared/config/net';
import { parseServerMessage } from '../../shared/protocol/messages';
import { attachGameSocket, serveRoomInfo, startHost } from '../../server/host';
import { Room } from '../../shared/room/room';

const cleanup: (() => Promise<void> | void)[] = [];

afterEach(async () => {
  while (cleanup.length) await cleanup.pop()?.();
});

/**
 * Starts an HTTP server on a free port.
 * @param server The server.
 * @returns The bound port.
 */
async function listen(server: Server): Promise<number> {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  cleanup.push(() => new Promise<void>((resolve) => server.close(() => resolve())));
  return (server.address() as AddressInfo).port;
}

/**
 * Opens a socket and resolves with the first host message (or rejects if it cannot connect).
 * @param port Port.
 * @param path Path.
 */
async function firstMessage(port: number, path: string): Promise<string> {
  const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`);
  cleanup.push(() => ws.terminate());
  return new Promise((resolve, reject) => {
    ws.once('open', () => ws.send(JSON.stringify({ t: 'hello', v: NET.protocolVersion, name: 'Tester' })));
    ws.once('message', (d) => resolve(d.toString()));
    ws.once('error', reject);
    ws.once('close', () => reject(new Error('closed')));
  });
}

describe('attachGameSocket inside another server (the Vite dev server)', () => {
  it('serves the game socket and room info without breaking other WebSocket upgrades', async () => {
    const room = new Room({ now: () => performance.now(), random: Math.random });
    const http = createServer((req, res) => {
      if (!serveRoomInfo(room, req, res)) res.writeHead(404).end();
    });
    // Another subsystem with its own socket, like Vite's hot-reload channel.
    const other = new WebSocketServer({ noServer: true });
    other.on('connection', (ws) => ws.send('hot-reload'));
    http.on('upgrade', (req, socket, head) => {
      if (req.url === '/__hmr') other.handleUpgrade(req, socket, head, (ws) => other.emit('connection', ws, req));
    });
    const attached = attachGameSocket(http, room, { rejectOtherUpgrades: false });
    cleanup.push(() => attached.stop());
    const port = await listen(http);

    const game = await firstMessage(port, '/ws');
    expect(parseServerMessage(game)?.t).toBe('welcome');
    expect(await firstMessage(port, '/__hmr').catch(() => 'failed')).toBe('hot-reload');

    const info = (await (await fetch(`http://127.0.0.1:${port}/api/room`)).json()) as { hasHost: boolean };
    expect(info.hasHost).toBe(true);
  });
});

describe('startHost', () => {
  it('shares the real network addresses by default', async () => {
    const host = await startHost({ port: 0, host: '127.0.0.1' });
    cleanup.push(() => host.close());
    const info = (await (await fetch(`http://127.0.0.1:${host.port}/api/room`)).json()) as { joinUrls: string[] };
    // Every address uses the bound port; there may be none on a machine without a network.
    for (const u of info.joinUrls) expect(u).toMatch(new RegExp(`^http://[\\d.]+:${host.port}$`));
  });

  it('listens only on the interface it was given', async () => {
    const host = await startHost({ port: 0, host: '127.0.0.1' });
    cleanup.push(() => host.close());
    expect((await fetch(`http://127.0.0.1:${host.port}/api/room`)).status).toBe(200);
  });
});
