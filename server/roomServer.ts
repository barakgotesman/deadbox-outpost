import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { NET } from '../shared/config/net';
import { createRoomRequestSchema, type ServerHealth } from '../shared/protocol/messages';
import { TokenBucket } from '../shared/room/rateLimit';
import { RoomRegistry } from '../shared/room/registry';
import { attachRoomSockets } from './host';

/** Options for {@link startRoomServer}. */
export interface RoomServerOptions {
  /** TCP port; 0 picks a free one (tests). */
  port: number;
  /** Interface to bind. */
  host: string;
  /** Page origins allowed to open rooms and connect; `*` allows any. */
  allowedOrigins: readonly string[];
  /** Most rooms open at once. */
  maxRooms: number;
  /** True behind a platform proxy: the client address comes from `X-Forwarded-For`. */
  trustProxy: boolean;
  /** True to also accept pages served from a local network address (a LAN host page); defaults to false. */
  allowLanOrigins?: boolean;
  /** Optional label reported on `/healthz`. */
  region?: string;
  /** How long an empty room lives (ms); defaults to `NET.cloudRoomIdleMs`. */
  idleMs?: number;
  /** Milliseconds between idle-room sweeps. */
  sweepIntervalMs?: number;
}

/** A running cloud room server. */
export interface RoomServerHandle {
  /** The port actually bound. */
  port: number;
  registry: RoomRegistry;
  /** Stops the loop, disconnects everyone and closes the port. */
  close(): Promise<void>;
}

/** Largest request body accepted on `POST /api/rooms` (bytes). */
const MAX_BODY_BYTES = 1024;
/** Forget an address's creation bucket after this long without requests (ms), so the map cannot grow forever. */
const BUCKET_TTL_MS = 10 * 60_000;

/**
 * True for a page origin on this computer or a private network (localhost, 127.x, 10.x, 172.16-31.x,
 * 192.168.x, IPv6 loopback, `.local` names): the address a LAN host's page has.
 * @param origin The `Origin` header.
 * @returns Whether it is a local network origin.
 */
export function isLanOrigin(origin: string): boolean {
  let host: string;
  try {
    const url = new URL(origin);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
    host = url.hostname;
  } catch {
    return false;
  }
  if (host === 'localhost' || host === '[::1]' || host.endsWith('.local')) return true;
  const ip = /^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(host);
  if (!ip) return false;
  const a = Number(ip[1]);
  const b = Number(ip[2]);
  return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
}

/** Matches a game socket path, `/ws/<CODE>`. */
const WS_PATH = /^\/ws\/([A-Za-z0-9]{1,8})$/;

/**
 * Sends a JSON response.
 * @param res Response.
 * @param status HTTP status.
 * @param body Value to serialise.
 * @param headers Extra headers (CORS).
 */
function sendJson(res: ServerResponse, status: number, body: unknown, headers: Record<string, string>): void {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(body));
}

/**
 * Reads a small request body.
 * @param req Request.
 * @returns The body text, or null if it is larger than {@link MAX_BODY_BYTES}.
 */
async function readBody(req: IncomingMessage): Promise<string | null> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    const buf = chunk as Buffer;
    size += buf.length;
    if (size > MAX_BODY_BYTES) return null;
    chunks.push(buf);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/**
 * Starts the cloud room server: one port with `GET /healthz`, `GET /api/rooms` (public rooms),
 * `POST /api/rooms` (open a room) and game sockets at `/ws/<CODE>`. It hosts many rooms at once, each
 * running the same authoritative `Room` as the LAN host, all stepped from one fixed-rate loop. It is
 * configured entirely by its options (read from the environment), so the same build runs on Railway,
 * Fly.io or any container host.
 * @param options Port, interface, allowed origins and limits.
 * @returns A handle with the bound port, the registry and a `close` function.
 */
export async function startRoomServer(options: RoomServerOptions): Promise<RoomServerHandle> {
  const registry = new RoomRegistry({ now: () => performance.now(), random: Math.random, maxRooms: options.maxRooms, idleMs: options.idleMs });
  const anyOrigin = options.allowedOrigins.includes('*');
  const buckets = new Map<string, { bucket: TokenBucket; seen: number }>();

  /**
   * True if a page from this origin may open rooms and connect. Requests with no `Origin` header are
   * not from a web page (curl, tests); the header is a browser safeguard, not authentication.
   * @param origin The `Origin` header.
   * @returns Whether it is allowed.
   */
  const allowOrigin = (origin: string | undefined): boolean =>
    origin === undefined || anyOrigin || options.allowedOrigins.includes(origin) || (options.allowLanOrigins === true && isLanOrigin(origin));

  /**
   * CORS headers for a request from an allowed page origin.
   * @param origin The `Origin` header.
   * @returns Headers to add.
   */
  const corsFor = (origin: string | undefined): Record<string, string> =>
    origin && allowOrigin(origin) ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {};

  /**
   * The address that rate limits apply to.
   * @param req Request.
   * @returns The client address.
   */
  const clientAddress = (req: IncomingMessage): string => {
    const forwarded = req.headers['x-forwarded-for'];
    // The platform proxy appends the real client address; the first entry is the original client.
    if (options.trustProxy && typeof forwarded === 'string' && forwarded.trim()) return forwarded.split(',')[0].trim();
    return req.socket.remoteAddress ?? 'unknown';
  };

  /**
   * Spends one room-creation token for an address.
   * @param address Client address.
   * @returns False when the address is creating rooms too fast.
   */
  const takeCreateToken = (address: string): boolean => {
    const t = performance.now();
    let entry = buckets.get(address);
    if (!entry) {
      entry = { bucket: new TokenBucket(NET.cloudCreatePerMinute / 60, NET.cloudCreateBurst, t), seen: t };
      buckets.set(address, entry);
    }
    entry.seen = t;
    return entry.bucket.take(t);
  };

  /**
   * Opens a room for `POST /api/rooms`.
   * @param req Request.
   * @param res Response.
   * @param cors CORS headers.
   */
  const createRoom = async (req: IncomingMessage, res: ServerResponse, cors: Record<string, string>): Promise<void> => {
    if (!allowOrigin(req.headers.origin)) return sendJson(res, 403, { error: 'origin_not_allowed' }, cors);
    if (!takeCreateToken(clientAddress(req))) return sendJson(res, 429, { error: 'rate_limited' }, cors);
    const raw = await readBody(req);
    if (raw === null) return sendJson(res, 413, { error: 'too_large' }, cors);
    let body: unknown = {};
    try {
      if (raw.trim()) body = JSON.parse(raw);
    } catch {
      return sendJson(res, 400, { error: 'bad_request' }, cors);
    }
    const parsed = createRoomRequestSchema.safeParse(body);
    if (!parsed.success) return sendJson(res, 400, { error: 'bad_request' }, cors);
    const room = registry.create(parsed.data.listed ?? true);
    if (!room) return sendJson(res, 503, { error: 'server_full' }, cors);
    sendJson(res, 201, { code: room.code }, cors);
  };

  /**
   * Routes one HTTP request.
   * @param req Request.
   * @param res Response.
   */
  const onRequest = (req: IncomingMessage, res: ServerResponse): void => {
    const pathname = (req.url ?? '/').split('?')[0];
    const origin = req.headers.origin;
    const cors = corsFor(origin);
    if (req.method === 'OPTIONS' && pathname === '/api/rooms') {
      res.writeHead(204, { ...cors, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '600' }).end();
      return;
    }
    if (req.method === 'GET' && pathname === '/healthz') {
      const health: ServerHealth = { ok: true, protocol: NET.protocolVersion, rooms: registry.size, maxRooms: registry.maxRooms, ...(options.region ? { region: options.region } : {}) };
      // Read-only and public: any page may ask (the Browse page measures ping with it).
      return sendJson(res, 200, health, { 'Access-Control-Allow-Origin': '*' });
    }
    if (req.method === 'GET' && pathname === '/api/rooms') {
      return sendJson(res, 200, { rooms: registry.list() }, { 'Access-Control-Allow-Origin': '*' });
    }
    if (req.method === 'POST' && pathname === '/api/rooms') {
      createRoom(req, res, cors).catch((e: unknown) => {
        console.warn('Could not create a room:', e instanceof Error ? e.message : e);
        if (!res.headersSent) sendJson(res, 500, { error: 'internal' }, cors);
      });
      return;
    }
    sendJson(res, 404, { error: 'not_found' }, cors);
  };

  const http: Server = createServer(onRequest);
  const attached = attachRoomSockets(http, {
    rejectOtherUpgrades: true,
    allowOrigin,
    resolve: (pathname) => {
      const match = WS_PATH.exec(pathname);
      return match ? (registry.get(match[1]) ?? null) : 'ignore';
    },
    tick: (dt) => registry.tick(dt),
  });

  // Delete rooms nobody uses and forget quiet addresses' rate-limit buckets.
  const sweeper = setInterval(() => {
    for (const code of registry.sweep()) console.log(`Room ${code} closed (empty).`);
    const t = performance.now();
    for (const [address, entry] of buckets) if (t - entry.seen > BUCKET_TTL_MS) buckets.delete(address);
  }, options.sweepIntervalMs ?? 5000);

  await new Promise<void>((resolveListen, rejectListen) => {
    http.once('error', rejectListen);
    http.listen(options.port, options.host, resolveListen);
  });
  const address = http.address();
  const port = typeof address === 'object' && address ? address.port : options.port;

  return {
    port,
    registry,
    close: async () => {
      clearInterval(sweeper);
      attached.stop();
      await new Promise<void>((done) => http.close(() => done()));
    },
  };
}
