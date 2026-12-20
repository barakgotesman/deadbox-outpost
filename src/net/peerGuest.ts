import Peer, { type DataConnection } from 'peerjs';
import { PEER_ID_PREFIX } from './browserHost';
import type { Transport } from './transport';

/** Close code used when no room answers to the code (private range, like `NET` protocol codes). */
export const CLOSE_ROOM_NOT_FOUND = 4404;
/** Close code used when the WebRTC link could not be set up in time. */
export const CLOSE_TIMEOUT = 4408;
/** Milliseconds to wait for the data channel to open before giving up. */
const CONNECT_TIMEOUT_MS = 12_000;

/** A guest's link to the matchmaking service; creates one transport per connection attempt. */
export interface GuestLink {
  /** Creates a transport that connects to the room with this code. */
  connect(code: string): Transport;
  /** Releases the connection to the matchmaking service. */
  destroy(): void;
}

/** A {@link Transport} over a PeerJS data channel to a browser-hosted room. */
class PeerTransport implements Transport {
  onopen: (() => void) | null = null;
  onmessage: ((text: string) => void) | null = null;
  onclose: ((code: number, reason: string) => void) | null = null;

  private ended = false;
  private readonly conn: DataConnection;
  private readonly timer: ReturnType<typeof setTimeout>;

  /**
   * @param peer This guest's registered peer.
   * @param code Room code to connect to.
   * @param onUnavailable Registers a callback for "no room has this code" reported by the broker.
   */
  constructor(peer: Peer, code: string, onUnavailable: (cb: () => void) => void) {
    // `raw` sends our JSON strings as they are, with no extra framing.
    this.conn = peer.connect(PEER_ID_PREFIX + code, { reliable: true, serialization: 'raw' });
    this.conn.on('open', () => {
      clearTimeout(this.timer);
      this.onopen?.();
    });
    this.conn.on('data', (data) => {
      if (typeof data === 'string') this.onmessage?.(data);
    });
    this.conn.on('close', () => this.end(1006, 'connection lost'));
    this.conn.on('error', () => this.end(1006, 'connection error'));
    onUnavailable(() => this.end(CLOSE_ROOM_NOT_FOUND, 'room not found'));
    this.timer = setTimeout(() => this.end(CLOSE_TIMEOUT, 'could not connect'), CONNECT_TIMEOUT_MS);
  }

  /** True while the data channel is open. */
  get isOpen(): boolean {
    return !this.ended && this.conn.open;
  }

  /** Sends a text message if the channel is open. */
  send(text: string): void {
    if (this.isOpen) this.conn.send(text);
  }

  /** Closes the data channel. */
  close(code: number, reason: string): void {
    this.end(code, reason);
  }

  /**
   * Ends the transport once and notifies the client.
   * @param code Close code.
   * @param reason Reason text.
   */
  private end(code: number, reason: string): void {
    if (this.ended) return;
    this.ended = true;
    clearTimeout(this.timer);
    this.conn.close();
    this.onclose?.(code, reason);
  }
}

/**
 * Registers this browser with the matchmaking service so it can reach a room.
 * @returns A link that creates transports to rooms by code.
 * @throws If the matchmaking service cannot be reached.
 */
export async function openGuestLink(): Promise<GuestLink> {
  const peer = new Peer();
  await new Promise<void>((resolve, reject) => {
    peer.on('open', () => resolve());
    peer.on('error', (e) => reject(new Error(`Could not reach the matchmaking service (${e.type})`)));
  });
  const unavailableListeners = new Set<() => void>();
  // The broker answers a connect to an unknown id with `peer-unavailable`.
  peer.on('error', (e) => {
    if (e.type === 'peer-unavailable') for (const cb of [...unavailableListeners]) cb();
  });
  return {
    connect: (code) => new PeerTransport(peer, code, (cb) => unavailableListeners.add(cb)),
    destroy: () => peer.destroy(),
  };
}
