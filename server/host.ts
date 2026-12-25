import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { WebSocket, WebSocketServer } from 'ws';
import { FixedStepper } from '../shared/room/stepper';
import { NET } from '../shared/config/net';
import { joinUrlsFor } from './lan';
import { Room } from '../shared/room/room';

/** Options for {@link startHost}. */
export interface HostOptions {
  /** TCP port; 0 picks a free one (used by tests). */
  port: number;
  /** Interface to bind: `0.0.0.0` opens it to the network, `127.0.0.1` keeps it on this computer. */
  host: string;
  /** Folder with the built client (`dist`), or undefined to serve only the WebSocket. */
  staticDir?: string;
  /** URLs to show in the lobby; by default the machine's network addresses plus the bound port. */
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
 * Answers `GET /api/room` (who is in the room and the addresses to share) if that is what was asked.
 * @param room The room.
 * @param req Request.
 * @param res Response.
 * @returns True if the request was handled.
 */
export function serveRoomInfo(room: Room, req: IncomingMessage, res: ServerResponse): boolean {
  if (req.method !== 'GET' || (req.url ?? '').split('?')[0] !== '/api/room') return false;
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(room.info()));
  return true;
}

/** Options for {@link attachGameSocket}. */
export interface AttachOptions {
  /**
   * True (standalone host): a WebSocket upgrade for any other path is refused. False (inside the Vite
   * dev server): such upgrades are left alone, because Vite's own live-reload socket uses them.
   */
  rejectOtherUpgrades: boolean;
}

/**
 * Decides which room a WebSocket upgrade is for: the room, `null` for a game path whose room does not
 * exist (the socket is accepted and closed with the "room not found" code), or `'ignore'` for a path
 * that is not a game socket at all.
 */
export type RoomResolver = (pathname: string) => Room | null | 'ignore';

/** Options for {@link attachRoomSockets}. */
export interface AttachRoomsOptions extends AttachOptions {
  /** Maps an upgrade path to its room. */
  resolve: RoomResolver;
  /** Runs one fixed simulation tick in every room. */
  tick: (dt: number) => void;
  /** Returns false to refuse an upgrade from this page origin (header may be missing); all are allowed when absent. */
  allowOrigin?: (origin: string | undefined) => boolean;
}

/**
 * Connects an existing HTTP server to one or more rooms: accepts game sockets on the paths the resolver
 * knows, runs the fixed-step match loop and keeps the connections alive. Shared by the LAN host, the dev
 * server and the cloud room server.
 * @param http The HTTP server to listen on.
 * @param options Room resolver, tick function, origin check and upgrade behaviour.
 * @returns A `stop` function that ends the loop and drops every connection.
 */
export function attachRoomSockets(http: Server, options: AttachRoomsOptions): { stop(): void } {
  // `noServer` plus our own `upgrade` listener: with `path` set, `ws` would reject every other upgrade
  // (and break Vite's hot-reload socket). `maxPayload` makes the socket reject oversized messages itself.
  const wss = new WebSocketServer({ noServer: true, maxPayload: NET.clientMessageMaxBytes });
  const alive = new WeakMap<WebSocket, boolean>();

  /**
   * Accepts game socket upgrades.
   * @param req Upgrade request.
   * @param socket Raw socket.
   * @param head First bytes after the headers.
   */
  const onUpgrade = (req: IncomingMessage, socket: import('node:stream').Duplex, head: Buffer): void => {
    const pathname = (req.url ?? '').split('?')[0];
    const room = options.resolve(pathname);
    if (room === 'ignore') {
      if (options.rejectOtherUpgrades) socket.destroy();
      return;
    }
    if (options.allowOrigin && !options.allowOrigin(req.headers.origin)) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      // An unknown code still gets a real socket, so the browser can read the close code and say why.
      if (!room) ws.close(NET.roomNotFoundCloseCode, 'room not found');
      else wss.emit('connection', ws, room);
    });
  };
  http.on('upgrade', onUpgrade);

  wss.on('connection', (ws: WebSocket, room: Room) => {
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
  const stepper = new FixedStepper(options.tick, performance.now());
  const loop = setInterval(() => stepper.advance(performance.now()), 8);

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

  return {
    stop: () => {
      clearInterval(loop);
      clearInterval(heartbeat);
      http.off('upgrade', onUpgrade);
      for (const ws of wss.clients) ws.terminate();
      wss.close();
    },
  };
}

/**
 * Connects an existing HTTP server to a single room on `/ws` (the LAN host and the dev server).
 * @param http The HTTP server to listen on.
 * @param room The room that players join.
 * @param options Upgrade behaviour.
 * @returns A `stop` function that ends the loop and drops every connection.
 */
export function attachGameSocket(http: Server, room: Room, options: AttachOptions): { stop(): void } {
  return attachRoomSockets(http, {
    ...options,
    resolve: (pathname) => (pathname === '/ws' ? room : 'ignore'),
    tick: (dt) => room.tick(dt),
  });
}

/**
 * Starts the host: one HTTP port serving the built client, `GET /api/room` and a WebSocket at `/ws`,
 * with one room whose authoritative simulation runs at the fixed tick rate.
 * @param options Port, interface, static folder and join URLs.
 * @returns A handle with the bound port and a `close` function.
 */
export async function startHost(options: HostOptions): Promise<HostHandle> {
  const room = new Room({ joinUrls: options.joinUrls, now: () => performance.now(), random: Math.random });
  const root = options.staticDir ? resolve(options.staticDir) : null;

  const http: Server = createServer((req, res) => {
    if (serveRoomInfo(room, req, res)) return;
    if (root) serveStatic(root, req, res);
    else res.writeHead(404).end('Not found');
  });
  const attached = attachGameSocket(http, room, { rejectOtherUpgrades: true });

  await new Promise<void>((resolveListen, rejectListen) => {
    http.once('error', rejectListen);
    http.listen(options.port, options.host, resolveListen);
  });
  const address = http.address();
  const port = typeof address === 'object' && address ? address.port : options.port;
  // Unless told otherwise, share this machine's network addresses (real adapters first).
  if (!options.joinUrls) room.setJoinUrls(joinUrlsFor(port));

  return {
    port,
    room,
    close: async () => {
      attached.stop();
      await new Promise<void>((done) => http.close(() => done()));
    },
  };
}
