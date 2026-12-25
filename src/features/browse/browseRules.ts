import { DIFFICULTY } from '../../../shared/config/difficulty';
import type { BrowseResult, BrowsedRoom } from '../../net/roomBrowser';

/** Ping at or under this (ms) is shown as good. */
export const PING_GOOD_MS = 80;
/** Ping at or under this (ms) is shown as playable; above it, as poor. */
export const PING_OK_MS = 150;

/**
 * All rooms in one list: joinable rooms first, then the lowest ping, then by code so the order is stable
 * between refreshes.
 * @param r What both sources returned.
 * @returns The sorted rows.
 */
export function sortRooms(r: BrowseResult): BrowsedRoom[] {
  return [...r.lan.rooms, ...r.server.rooms].sort(
    (a, b) => Number(b.open) - Number(a.open) || (a.pingMs ?? Infinity) - (b.pingMs ?? Infinity) || a.code.localeCompare(b.code),
  );
}

/**
 * Short state of a room for its badge.
 * @param room The room.
 * @returns `Open`, `Full` or `In match`.
 */
export function roomState(room: BrowsedRoom): 'Open' | 'Full' | 'In match' {
  if (room.phase === 'playing') return 'In match';
  return room.players >= room.maxPlayers ? 'Full' : 'Open';
}

/**
 * How good a ping is, for its colour.
 * @param ms Round trip, or null if unknown.
 * @returns A quality bucket.
 */
export function pingQuality(ms: number | null): 'good' | 'ok' | 'poor' | 'unknown' {
  if (ms === null) return 'unknown';
  if (ms <= PING_GOOD_MS) return 'good';
  return ms <= PING_OK_MS ? 'ok' : 'poor';
}

/**
 * The ping as text.
 * @param ms Round trip, or null if unknown.
 * @returns For example `42 ms`, or a dash.
 */
export function pingText(ms: number | null): string {
  return ms === null ? '—' : `${ms} ms`;
}

/**
 * Mode and difficulty as one line, for example `Defence · Expert`.
 * @param room The room.
 * @returns The line, or an empty string when the host did not report them.
 */
export function roomDetails(room: BrowsedRoom): string {
  const parts: string[] = [];
  if (room.mode) parts.push(room.mode === 'defence' ? 'Defence' : 'Classic');
  if (room.difficulty) parts.push(DIFFICULTY[room.difficulty].label);
  return parts.join(' · ');
}

/**
 * Where the Join button leads: the join screen with the code filled in, and for a game-server room a
 * marker so the join goes to the server even on a page a LAN host served.
 * @param room The room.
 * @returns The app path.
 */
export function joinPath(room: BrowsedRoom): string {
  const code = `code=${encodeURIComponent(room.code)}`;
  return room.kind === 'server' ? `/room/join?${code}&via=server` : `/room/join?${code}`;
}

/**
 * The line above the list naming each reachable source and its ping, for example
 * `Game server (Europe): 64 ms · LAN host: 3 ms`.
 * @param r What both sources returned.
 * @returns The line, or an empty string when no source answered.
 */
export function sourceSummary(r: BrowseResult): string {
  const parts: string[] = [];
  if (r.server.status === 'ok') parts.push(`Game server${r.server.region ? ` (${r.server.region})` : ''}: ${pingText(r.server.pingMs)}`);
  if (r.lan.status === 'ok') parts.push(`LAN host: ${pingText(r.lan.pingMs)}`);
  return parts.join(' · ');
}

/**
 * The line under the list when there is nothing to show (or a source is unreachable).
 * @param r What both sources returned, or null before the first answer.
 * @param count Number of rooms listed.
 * @returns A sentence for the player, or null when rooms are listed and every source answered.
 */
export function listNote(r: BrowseResult | null, count: number): string | null {
  if (!r) return 'Looking for rooms...';
  if (r.server.status === 'down') return 'The game server is not answering right now. You can still host a peer-to-peer game.';
  if (count > 0) return null;
  if (r.lan.status === 'off' && r.server.status === 'off') {
    return 'No room list here. Join with a code from your friend, or open the address a LAN host prints to see its room.';
  }
  return 'No open rooms right now. Host one and it will show up here.';
}
