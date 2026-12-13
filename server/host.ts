import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { WebSocket, WebSocketServer } from 'ws';
import { TICK_DT } from '../shared/config/game';
import { NET } from '../shared/config/net';
import { Room } from './room';

/** Options for {@link startHost}. */
export interface HostOptions {
  /** TCP port; 0 picks a free one (used by tests). */
  port: number;
  /** Interface to bind: `127.0.0.1` keeps the host private, `0.0.0.0` opens it to the LAN. */
  host: string;
  /** Folder with the built client (`dist`), or undefined to serve only the WebSocket. */
  staticDir?: string;
  /** URLs to show in the lobby so other players know where to join. */
  joinUrls?: readonly string[];
}

/** A running host. */
export interface HostHandle {
  /** The port actually bound. */
  port: number;
  room: Room;
  /** Stops the loop, disconnects everyone and closes the port. */
  close(): Promise<void>;
}

/** Content types for the built client's files. */
const MIME: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

/**
 * Serves a file from the built client, with SPA fallback to `index.html`. Paths that escape the
 * folder are refused.
 * @param root Absolute path of the client folder.
 * @param req Request.
 * @param res Response.
 */
function serveStatic(root: string, req: IncomingMessage, res: ServerResponse): void {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  let pathname: string;
  try {
    pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
  } catch {
    res.writeHead(400).end('Bad request');
    return;
  }
  // Resolve inside the root and refuse anything that climbs out of it (path traversal).
  const target = resolve(root, '.' + normalize(pathname));
  if (target !== root && !target.startsWith(root + sep)) {
    res.writeHead(403).end('Forbidden');
    return;
  }
  let file = target;
  if (!existsSync(file) || statSync(file).isDirectory()) {
    // Unknown paths with no extension are client routes; anything else is a real 404.
    if (extname(pathname) !== '' && pathname !== '/') {
      res.writeHead(404).end('Not found');
      return;
    }
    file = join(root, 'index.html');
    if (!existsSync(file)) {
      res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' }).end('The client has not been built. Run: npm run build');
      return;
    }
  }
  const body = readFileSync(file);
  res.writeHead(200, {
    'Content-Type': MIME[extname(file)] ?? 'application/octet-stream',
    'Content-Length': body.length,
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(req.method === 'HEAD' ? undefined : body);
}

/**
 * Starts the LAN host: one HTTP port serving the built client and a WebSocket at `/ws`, with one
 * room whose authoritative simulation runs at the fixed tick rate.
 * @param options Port, interface, static folder and join URLs.
 * @returns A handle with the bound port and a `close` function.
 */
export async function startHost(options: HostOptions): Promise<HostHandle> {
  const room = new Room({ joinUrls: options.joinUrls });
  const root = options.staticDir ? resolve(options.staticDir) : null;

  const http: Server = createServer((req, res) => {
    // Room status for the menu (no secrets: just who is in and what phase it is).
    if (req.method === 'GET' && (req.url ?? '').split('?')[0] === '/api/room') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(room.info()));
      return;
    }
    if (root) serveStatic(root, req, res);
    else res.writeHead(404).end('Not found');
  });
  // `maxPayload` makes the socket itself reject oversized messages before they reach any parsing.
  const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: NET.clientMessageMaxBytes });
  const alive = new WeakMap<WebSocket, boolean>();

  wss.on('connection', (ws) => {
    alive.set(ws, true);
    const handle = room.connect({
      send: (text) => {
        if (ws.readyState === WebSocket.OPEN) ws.send(text);
      },
      close: (code, reason) => ws.close(code, reason.slice(0, 100)),
    });
    ws.on('pong', () => alive.set(ws, true));
    ws.on('message', (data, isBinary) => {
      // The protocol is JSON text only.
      if (isBinary) {
        ws.close(1003, 'text only');
        return;
      }
      handle.receive(data.toString());
    });
    ws.on('close', () => handle.disconnect());
    ws.on('error', (e) => console.warn('Socket error:', e.message));
  });

  // Fixed-step loop: accumulate real time and run whole ticks, capping catch-up after a stall.
  let last = performance.now();
  let acc = 0;
  const loop = setInterval(() => {
    const now = performance.now();
    acc += Math.min((now - last) / 1000, NET.maxCatchUpSeconds);
    last = now;
    while (acc >= TICK_DT) {
      room.tick(TICK_DT);
      acc -= TICK_DT;
    }
  }, 8);

  // Keep-alive: ping everyone; a client that did not answer the previous ping is dead.
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (alive.get(ws) === false) {
        ws.terminate();
        continue;
      }
      alive.set(ws, false);
      ws.ping();
    }
  }, NET.heartbeatSeconds * 1000);

  await new Promise<void>((resolveListen, rejectListen) => {
    http.once('error', rejectListen);
    http.listen(options.port, options.host, resolveListen);
  });
  const address = http.address();
  const port = typeof address === 'object' && address ? address.port : options.port;

  return {
    port,
    room,
    close: async () => {
      clearInterval(loop);
      clearInterval(heartbeat);
      for (const ws of wss.clients) ws.terminate();
      await new Promise<void>((done) => wss.close(() => done()));
      await new Promise<void>((done) => http.close(() => done()));
    },
  };
}
