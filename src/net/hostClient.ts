import { NET } from '../../shared/config/net';
import {
  parseServerMessage,
  roomInfoSchema,
  type ClientMessage,
  type RoomInfo,
  type ServerMessage,
} from '../../shared/protocol/messages';

/** Why a connection ended. */
export interface CloseInfo {
  code: number;
  reason: string;
}

/** Options for {@link HostClient}. */
export interface HostClientOptions {
  /** Display name sent in the first message. */
  name: string;
  /** Room code to check against the host's (optional). */
  roomCode?: string;
  /** Milliseconds between latency probes. */
  pingIntervalMs?: number;
}

/**
 * Builds the WebSocket URL of the host that served this page.
 * @param loc Location-like object (`window.location` in the browser).
 * @returns `ws://host:port/ws`, or `wss://` on https pages.
 */
export function hostSocketUrl(loc: { protocol: string; host: string }): string {
  return `${loc.protocol === 'https:' ? 'wss' : 'ws'}://${loc.host}/ws`;
}

/**
 * Asks the host about its room before joining.
 * @param origin Base URL of the host (empty for the page's own origin).
 * @returns The validated room info.
 * @throws If there is no host at that address or it answers with something unexpected.
 */
export async function fetchRoomInfo(origin = ''): Promise<RoomInfo> {
  const res = await fetch(`${origin}/api/room`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`The host answered ${res.status}`);
  const parsed = roomInfoSchema.safeParse(await res.json());
  if (!parsed.success) throw new Error('This is not a Deadbox Outpost host');
  return parsed.data;
}

/**
 * Browser side of the host connection: a typed, validated WebSocket. It sends `hello` as soon as the
 * socket opens, validates every incoming message (invalid ones are logged and ignored) and measures
 * round-trip latency. It does not reconnect: a player who drops is removed from the match by the host.
 */
export class HostClient {
  /** Latest measured round-trip time in milliseconds (0 until the first reply). */
  latencyMs = 0;

  private readonly ws: WebSocket;
  private readonly messageListeners = new Set<(m: ServerMessage) => void>();
  private readonly closeListeners = new Set<(info: CloseInfo) => void>();
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private closed = false;

  /**
   * Opens the connection.
   * @param url WebSocket URL of the host.
   * @param options Display name, optional room code and ping interval.
   * @throws If the URL is not a valid WebSocket URL.
   */
  constructor(url: string, options: HostClientOptions) {
    this.ws = new WebSocket(url);
    this.ws.addEventListener('open', () => {
      this.send({ t: 'hello', v: NET.protocolVersion, name: options.name, roomCode: options.roomCode });
      this.pingTimer = setInterval(() => this.send({ t: 'ping', ts: performance.now() }), options.pingIntervalMs ?? 2000);
    });
    this.ws.addEventListener('message', (e: MessageEvent) => {
      if (typeof e.data !== 'string') return;
      // The host is on our network but its data is still validated, like all network input.
      const msg = parseServerMessage(e.data);
      if (!msg) {
        console.warn('Ignored an invalid message from the host');
        return;
      }
      if (msg.t === 'pong') this.latencyMs = Math.max(0, performance.now() - msg.ts);
      for (const cb of this.messageListeners) cb(msg);
    });
    this.ws.addEventListener('close', (e: CloseEvent) => this.finish({ code: e.code, reason: e.reason }));
    // Browsers report failures through `close` as well, so `error` needs no extra handling.
    this.ws.addEventListener('error', () => undefined);
  }

  /** True while the socket is open. */
  get isOpen(): boolean {
    return !this.closed && this.ws.readyState === WebSocket.OPEN;
  }

  /**
   * Subscribes to validated host messages.
   * @param cb Listener.
   * @returns Unsubscribe function.
   */
  onMessage(cb: (m: ServerMessage) => void): () => void {
    this.messageListeners.add(cb);
    return () => this.messageListeners.delete(cb);
  }

  /**
   * Subscribes to the connection ending (by either side, or by a network failure).
   * @param cb Listener.
   * @returns Unsubscribe function.
   */
  onClose(cb: (info: CloseInfo) => void): () => void {
    this.closeListeners.add(cb);
    return () => this.closeListeners.delete(cb);
  }

  /**
   * Sends a message if the socket is open (silently dropped otherwise).
   * @param msg Message to send.
   */
  send(msg: ClientMessage): void {
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  /** Leaves politely and closes the socket. */
  close(): void {
    if (this.ws.readyState === WebSocket.OPEN) this.send({ t: 'leave' });
    this.ws.close(1000, 'client left');
    this.finish({ code: 1000, reason: 'client left' });
  }

  /**
   * Stops timers and tells listeners once that the connection ended.
   * @param info Close code and reason.
   */
  private finish(info: CloseInfo): void {
    if (this.closed) return;
    this.closed = true;
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = null;
    for (const cb of this.closeListeners) cb(info);
    this.closeListeners.clear();
    this.messageListeners.clear();
  }
}
