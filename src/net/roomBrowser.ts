import type { Difficulty } from '../../shared/config/difficulty';
import type { RoomInfo } from '../../shared/protocol/messages';
import type { GameMode } from '../../shared/state/types';
import { checkCloudServer, cloudServerBase, fetchCloudRooms } from './cloudRooms';
import { fetchRoomInfo } from './hostClient';

/** Where a listed room runs: the LAN host that served this page, or the game server. */
export type RoomKind = 'lan' | 'server';

/** One joinable (or soon joinable) room on the Browse rooms page. */
export interface BrowsedRoom {
  kind: RoomKind;
  code: string;
  hostName: string;
  players: number;
  maxPlayers: number;
  phase: 'lobby' | 'playing' | 'over';
  mode: GameMode | null;
  difficulty: Difficulty | null;
  /** True when a new player can join right now. */
  open: boolean;
  /** Round trip to where the room runs (ms), or null if it could not be measured. */
  pingMs: number | null;
}

/** State of one source of rooms. */
export interface SourceResult {
  /** `off`: not available on this page; `down`: available but not answering; `ok`: answered. */
  status: 'off' | 'down' | 'ok';
  rooms: BrowsedRoom[];
  pingMs: number | null;
  /** Label of the game server's region, if it reports one. */
  region?: string;
}

/** Everything the Browse rooms page shows. */
export interface BrowseResult {
  lan: SourceResult;
  server: SourceResult;
}

/**
 * Times a request: the smaller of two round trips, so a one-off hiccup (or the first request's
 * connection setup) does not inflate the ping.
 * @param run Performs one request.
 * @returns The quicker round trip in ms, and the first request's result.
 */
async function timed<T>(run: () => Promise<T>): Promise<{ ms: number; value: T }> {
  const t0 = performance.now();
  const value = await run();
  const first = performance.now() - t0;
  const t1 = performance.now();
  await run();
  return { ms: Math.round(Math.min(first, performance.now() - t1)), value };
}

/**
 * Turns a LAN host's room status into a list row.
 * @param info Room status from `/api/room`.
 * @param pingMs Round trip to the LAN host.
 * @returns The row, or null when no room is open there yet.
 */
export function lanRoomFromInfo(info: RoomInfo, pingMs: number | null): BrowsedRoom | null {
  if (!info.hasHost) return null;
  return {
    kind: 'lan',
    code: info.roomCode,
    hostName: info.hostName ?? 'Host',
    players: info.players,
    maxPlayers: info.maxPlayers,
    phase: info.phase,
    mode: info.mode ?? null,
    difficulty: info.difficulty ?? null,
    open: info.phase !== 'playing' && info.players < info.maxPlayers,
    pingMs,
  };
}

/**
 * Asks the LAN host that served this page (if any) for its room.
 * @returns The LAN source: `off` on a page no LAN host serves.
 */
async function browseLan(): Promise<SourceResult> {
  try {
    const { ms, value } = await timed(() => fetchRoomInfo());
    const room = lanRoomFromInfo(value, ms);
    return { status: 'ok', rooms: room ? [room] : [], pingMs: ms };
  } catch {
    // A static site answers `/api/room` with the app page (or 404): there is simply no LAN host here.
    return { status: 'off', rooms: [], pingMs: null };
  }
}

/**
 * Asks the configured game server for its public rooms and measures the ping to it.
 * @returns The server source: `off` when this build has no game server.
 */
async function browseServer(): Promise<SourceResult> {
  const base = cloudServerBase();
  if (!base) return { status: 'off', rooms: [], pingMs: null };
  try {
    const { ms, value: health } = await timed(() => checkCloudServer(base));
    const listings = await fetchCloudRooms(base);
    const rooms = listings.map((l): BrowsedRoom => ({ kind: 'server', ...l, pingMs: ms }));
    return { status: 'ok', rooms, pingMs: ms, region: health.region };
  } catch {
    return { status: 'down', rooms: [], pingMs: null };
  }
}

/**
 * Collects the rooms this page can reach: the LAN host's room (only when a LAN host served the page;
 * a browser cannot scan the network) and the game server's public rooms, each with its ping.
 * @returns Both sources; neither throws.
 */
export async function browseRooms(): Promise<BrowseResult> {
  const [lan, server] = await Promise.all([browseLan(), browseServer()]);
  return { lan, server };
}
