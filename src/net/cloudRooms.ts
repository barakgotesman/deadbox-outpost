import {
  createRoomResponseSchema,
  roomListSchema,
  serverHealthSchema,
  type RoomListing,
  type ServerHealth,
} from '../../shared/protocol/messages';
import { NET } from '../../shared/config/net';

/** How long to wait for the cloud room server before treating it as unreachable (ms). */
const REQUEST_TIMEOUT_MS = 4000;

/**
 * Turns a configured server address into an `http(s)://host[:port]` base with no trailing slash.
 * Accepts `https://…`, `wss://…` or a bare host name (assumed https).
 * @param raw The configured value.
 * @returns The base URL, or null when empty or not a valid address.
 */
export function normalizeServerBase(raw: string | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;
  const withScheme = /^[a-z]+:\/\//i.test(value) ? value : `https://${value}`;
  try {
    const url = new URL(withScheme.replace(/^ws(s?):/i, 'http$1:'));
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * The cloud room server this build was configured with (`VITE_ROOM_SERVER_URL`).
 * @returns Its base URL, or null when none is configured.
 */
export function cloudServerBase(): string | null {
  return normalizeServerBase(import.meta.env.VITE_ROOM_SERVER_URL);
}

/**
 * WebSocket address of one room on the cloud server.
 * @param base Server base URL.
 * @param code Room code.
 * @returns `wss://host/ws/CODE` (or `ws://` for a plain-http server in development).
 */
export function cloudSocketUrl(base: string, code: string): string {
  return `${base.replace(/^http/, 'ws')}/ws/${encodeURIComponent(code.toUpperCase())}`;
}

/**
 * `fetch` with a timeout.
 * @param url Address.
 * @param init Request options.
 * @returns The response.
 * @throws If the request fails or takes longer than {@link REQUEST_TIMEOUT_MS}.
 */
async function fetchWithTimeout(url: string, init: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, cache: 'no-store', signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Asks the cloud server if it is up and speaks this game's protocol.
 * @param base Server base URL.
 * @returns The validated health report.
 * @throws If it is unreachable, answers badly or runs a different protocol version.
 */
export async function checkCloudServer(base: string): Promise<ServerHealth> {
  const res = await fetchWithTimeout(`${base}/healthz`);
  if (!res.ok) throw new Error(`The game server answered ${res.status}`);
  const parsed = serverHealthSchema.safeParse(await res.json());
  if (!parsed.success || !parsed.data.ok) throw new Error('The game server is not healthy');
  if (parsed.data.protocol !== NET.protocolVersion) throw new Error('The game server runs a different version of the game');
  return parsed.data;
}

/** Player-facing text for the cloud server's refusals. */
const CREATE_ERRORS: Readonly<Record<number, string>> = {
  403: 'This site is not allowed to open rooms on the game server.',
  429: 'You opened rooms too quickly. Wait a minute and try again.',
  503: 'The game server is full. Try again in a few minutes.',
};

/**
 * Opens a new room on the cloud server.
 * @param base Server base URL.
 * @param listed False for a private room (hidden from Browse rooms).
 * @returns The new room's code.
 * @throws With a sentence for the player if the server refuses or cannot be reached.
 */
export async function createCloudRoom(base: string, listed: boolean): Promise<string> {
  let res: Response;
  try {
    res = await fetchWithTimeout(`${base}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ listed }),
    });
  } catch {
    throw new Error('Could not reach the game server.');
  }
  if (!res.ok) throw new Error(CREATE_ERRORS[res.status] ?? `The game server answered ${res.status}.`);
  const parsed = createRoomResponseSchema.safeParse(await res.json());
  if (!parsed.success) throw new Error('The game server sent an unexpected answer.');
  return parsed.data.code;
}

/**
 * Fetches the public rooms on the cloud server.
 * @param base Server base URL.
 * @returns The validated list.
 * @throws If the server is unreachable or answers badly.
 */
export async function fetchCloudRooms(base: string): Promise<RoomListing[]> {
  const res = await fetchWithTimeout(`${base}/api/rooms`);
  if (!res.ok) throw new Error(`The game server answered ${res.status}`);
  const parsed = roomListSchema.safeParse(await res.json());
  if (!parsed.success) throw new Error('The game server sent an unexpected room list');
  return parsed.data.rooms;
}
