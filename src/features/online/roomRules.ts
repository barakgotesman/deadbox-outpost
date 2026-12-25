import { NET } from '../../../shared/config/net';
import type { RoomInfo } from '../../../shared/protocol/messages';
import { CLOSE_ROOM_NOT_FOUND, CLOSE_TIMEOUT } from '../../net/closeCodes';
import type { EndInfo, OnlineMode } from './types';

/**
 * Reads the room code from a shared link (`/room/join?code=ABCD`). The query string is untrusted, so
 * only letters and digits are kept and the length is capped.
 * @param search `window.location.search`.
 * @returns The cleaned code, or an empty string.
 */
export function codeFromLink(search: string): string {
  const raw = new URLSearchParams(search).get('code') ?? '';
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, NET.roomCodeLength);
}

/**
 * True when a shared or Browse rooms link points at a room on the game server (`&via=server`), so the
 * join goes there even on a page served by a LAN host.
 * @param search `window.location.search`.
 * @returns Whether the link names the game server.
 */
export function serverFromLink(search: string): boolean {
  return new URLSearchParams(search).get('via') === 'server';
}

/**
 * Explains why the chosen action is not possible right now on a LAN host, or null when it is.
 * @param mode Open or join.
 * @param info Latest room status, or null while unknown.
 * @param failed True if the status request failed (no host reachable).
 * @returns A sentence for the player, or null.
 */
export function blocker(mode: OnlineMode, info: RoomInfo | null, failed: boolean): string | null {
  if (failed) {
    return 'No host found at this address. One player runs "npm run host:lan" on their computer, then everyone opens the address it prints.';
  }
  if (!info) return 'Looking for the host...';
  if (mode === 'host') {
    return info.hasHost ? `A room is already open (code ${info.roomCode}). Choose Join room to enter it.` : null;
  }
  if (!info.hasHost) return 'No room is open yet. Ask the host to open one, then try again.';
  if (info.phase === 'playing') return 'A match is already running. Wait for it to finish.';
  if (info.players >= info.maxPlayers) return 'The room is full.';
  return null;
}

/** What the connection knew when it closed. */
export interface CloseFacts {
  /** Close code from the transport. */
  closeCode: number;
  /** Code of the last `error` message the host sent, if any (for example `host_left`). */
  errorCode: string | null;
  /** Text of that error message. */
  errorMessage: string | null;
  mode: OnlineMode;
}

/**
 * Turns the way a connection ended into words for the player and the "Disconnected" screen's options.
 * A host-sent error wins; otherwise the transport's close code decides.
 * @param facts Close code, last host error and mode.
 * @returns The message, plus the screen title and whether a retry makes sense.
 */
export function describeClose(facts: CloseFacts): { message: string; endInfo: EndInfo } {
  const { closeCode, errorCode, errorMessage, mode } = facts;
  const message =
    errorMessage ??
    (closeCode === CLOSE_ROOM_NOT_FOUND
      ? 'No room has this code. Check it with your friend.'
      : closeCode === CLOSE_TIMEOUT
        ? 'Could not connect to the room. Your networks may be blocking a direct connection.'
        : closeCode === 1000
          ? 'The room was closed.'
          : 'The connection to the host was lost.');
  // A plain drop: no word from the host and not a polite close.
  const lost = errorCode === null && closeCode !== 1000;
  const title = errorCode === 'host_left' ? 'The host left' : errorCode === 'session_expired' ? 'Your seat was given away' : lost ? 'Connection lost' : 'Room closed';
  // Only a plain drop is worth retrying: a closed room or a lost seat will not come back.
  return { message, endInfo: { title, retry: lost && mode === 'join' } };
}

/** What the join / open form needs to pick its status line. */
export interface FormStatusFacts {
  mode: OnlineMode;
  /** True when rooms are reached by code (the game server or a host's browser tab), false on a LAN host. */
  byCode: boolean;
  /** True when the room runs on the game server. */
  cloud: boolean;
  /** Message from the last failed attempt, or null. */
  message: string | null;
  /** Why the action is blocked on a LAN host, or null. */
  blockedBy: string | null;
  /** True while the room code is too short to join. */
  needsCode: boolean;
  info: RoomInfo | null;
}

/**
 * The single status line shown under the form fields: the latest problem first, then what is ready.
 * @param f Form facts.
 * @returns The line to show.
 */
export function formStatus(f: FormStatusFacts): string {
  if (f.message) return f.message;
  if (f.blockedBy) return f.blockedBy;
  if (f.needsCode) return `Enter the ${NET.roomCodeLength}-letter room code from your friend.`;
  if (f.mode === 'host') return f.cloud ? 'Ready: your room will run on the game server.' : 'Ready: you will be the host.';
  if (f.byCode) return 'Ready to join.';
  return `Room found (${f.info?.players ?? 0}/${f.info?.maxPlayers ?? NET.maxPlayers} players).`;
}
