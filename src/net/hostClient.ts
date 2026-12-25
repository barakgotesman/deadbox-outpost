import { NET } from '../../shared/config/net';
import {
  parseServerMessage,
  roomInfoSchema,
  type ClientMessage,
  type RoomInfo,
  type ServerMessage,
} from '../../shared/protocol/messages';
import { WebSocketTransport, type Transport } from './transport';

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
 * round-trip latency. If the socket drops after the player has joined, it retries with the session
 * token from `welcome` (exponential backoff, for `NET.reconnectWindowMs`) so the host can give the
 * player their slot back; listeners stay attached across the reconnect. A refusal from the host
 * (room closed, session expired) or leaving on purpose ends the connection for good.
 */
export class HostClient {
  /** Latest measured round-trip time in milliseconds (0 until the first reply). */
  latencyMs = 0;
  /** `performance.now()` of the last message from the host (drives the "waiting for the host" notice). */
  lastMessageAt = performance.now();

  private ws!: Transport;
  private readonly createTransport: () => Transport;
  private readonly messageListeners = new Set<(m: ServerMessage) => void>();
  private readonly closeListeners = new Set<(info: CloseInfo) => void>();
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private closed = false;
  /** Session token from the last `welcome`; without it a dropped connection cannot be resumed. */
  private token: string | null = null;
  /** True once the host refused us or ended the room: retrying would be pointless. */
  private refused = false;
  /** `performance.now()` when the current outage began, or null while connected. */
  private outageStartedAt: number | null = null;
  private attempts = 0;

  /**
   * Opens the connection.
   * @param target WebSocket URL of the host, or a factory that creates a fresh transport (called
   *   again for every reconnect attempt), e.g. a WebRTC data channel to a browser-hosted room.
   * @param options Display name, optional room code and ping interval.
   * @throws If the URL is not a valid WebSocket URL.
   */
  constructor(
    target: string | (() => Transport),
    private readonly options: HostClientOptions,
  ) {
    this.createTransport = typeof target === 'string' ? () => new WebSocketTransport(target) : target;
    this.open();
  }

  /** True while the connection is open. */
  get isOpen(): boolean {
    return !this.closed && this.ws.isOpen;
  }

  /** Whole seconds before a reconnect attempt gives up (0 while connected). */
  get reconnectSecondsLeft(): number {
    if (this.outageStartedAt === null) return 0;
    return Math.max(0, Math.ceil((NET.reconnectWindowMs - (performance.now() - this.outageStartedAt)) / 1000));
  }

  /** True while the connection is down and the client is trying to get back in. */
  get reconnecting(): boolean {
    return !this.closed && this.outageStartedAt !== null;
  }

  /**
   * Opens one socket (the first, or a reconnect attempt) and wires its events. Events from a socket
   * that has since been replaced are ignored.
   * @throws If the URL is not a valid WebSocket URL.
   */
  private open(): void {
    const ws = this.createTransport();
    this.ws = ws;
    ws.onopen = () => {
      if (ws !== this.ws) return;
      this.send({
        t: 'hello',
        v: NET.protocolVersion,
        name: this.options.name,
        roomCode: this.options.roomCode,
        resume: this.token ?? undefined,
      });
      // Each probe also reports the latest measured round trip, which the lobby shows next to our name.
      this.pingTimer = setInterval(
        () => this.send({ t: 'ping', ts: performance.now(), ...(this.latencyMs > 0 ? { rtt: Math.round(this.latencyMs) } : {}) }),
        this.options.pingIntervalMs ?? 2000,
      );
    };
    ws.onmessage = (text) => {
      if (ws !== this.ws) return;
      // The host is trusted for rules but its data is still validated, like all network input.
      const msg = parseServerMessage(text);
      if (!msg) {
        console.warn('Ignored an invalid message from the host');
        return;
      }
      this.lastMessageAt = performance.now();
      if (msg.t === 'pong') this.latencyMs = Math.max(0, performance.now() - msg.ts);
      if (msg.t === 'welcome') {
        // Joined (or got our slot back): remember how to resume, and the outage is over.
        this.token = msg.token;
        this.outageStartedAt = null;
        this.attempts = 0;
      }
      if (msg.t === 'error') this.refused = true;
      for (const cb of this.messageListeners) cb(msg);
    };
    ws.onclose = (code, reason) => {
      if (ws !== this.ws) return;
      this.stopPing();
      this.onSocketClosed({ code, reason });
    };
  }

  /**
   * Decides between giving up and retrying after the socket closed.
   * @param info Close code and reason.
   */
  private onSocketClosed(info: CloseInfo): void {
    if (this.closed) return;
    const now = performance.now();
    this.outageStartedAt ??= now;
    const canRetry = !this.refused && this.token !== null && now - this.outageStartedAt < NET.reconnectWindowMs;
    if (!canRetry) {
      this.finish(info);
      return;
    }
    // Backoff: 0.5 s, 1 s, 2 s, then every 3 s, until the window ends.
    const delay = Math.min(NET.reconnectBaseDelayMs * 2 ** this.attempts, NET.reconnectMaxDelayMs);
    this.attempts++;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (this.closed) return;
      try {
        this.open();
      } catch {
        this.onSocketClosed(info);
      }
    }, delay);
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
   * Subscribes to the connection ending for good (by either side, or after reconnecting failed).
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
    this.ws.send(JSON.stringify(msg));
  }

  /** Leaves politely and closes the socket. */
  close(): void {
    if (this.ws.isOpen) this.send({ t: 'leave' });
    this.ws.close(1000, 'client left');
    this.finish({ code: 1000, reason: 'client left' });
  }

  /** Stops the latency probe timer. */
  private stopPing(): void {
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = null;
  }

  /**
   * Stops timers and tells listeners once that the connection ended.
   * @param info Close code and reason.
   */
  private finish(info: CloseInfo): void {
    if (this.closed) return;
    this.closed = true;
    this.stopPing();
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    for (const cb of this.closeListeners) cb(info);
    this.closeListeners.clear();
    this.messageListeners.clear();
  }
}
