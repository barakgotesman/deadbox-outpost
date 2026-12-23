import { COOP } from './game';

/** Network tuning shared by the host and the browser client. */
export const NET = {
  /** Bump when the message contract changes; mismatched clients get a clear error. */
  protocolVersion: 5,
  maxPlayers: COOP.maxPlayers,
  /** Longest display name (characters). */
  nameMaxLength: 16,
  /** Longest message the host accepts from a client (bytes); anything bigger is dropped by the socket. */
  clientMessageMaxBytes: 1024,
  /** Host simulation rate (ticks per second); matches local play. */
  hostTickRate: 60,
  /** Snapshots sent to each client per second. */
  snapshotRate: 20,
  /** Longest real gap the host loop will try to catch up (s); longer stalls are dropped, not replayed. */
  maxCatchUpSeconds: 0.25,
  /** Room code length and alphabet (no look-alike characters). */
  roomCodeLength: 4,
  roomCodeAlphabet: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789',
  /** Input messages allowed per second per client (sustained), and the burst on top. */
  inputRatePerSecond: 90,
  inputBurst: 30,
  /** Non-input messages allowed per second per client, and the burst. */
  otherRatePerSecond: 5,
  otherBurst: 10,
  /** A client that exceeds its rate this many times is disconnected. */
  maxRateStrikes: 300,
  /** Seconds between WebSocket keep-alive pings; a client that misses one is dropped. */
  heartbeatSeconds: 15,
  /** A player who sent no input for this long (ms) is "away" (tab minimized or frozen): their input is released and others are told. */
  awayAfterMs: 1500,
  /** How long (ms) the host keeps a dropped player's slot, and the match running, waiting for them to reconnect. */
  reconnectGraceMs: 30_000,
  /** How long (ms) a browser keeps retrying to reconnect before giving up (a little under the host's grace). */
  reconnectWindowMs: 25_000,
  /** First delay (ms) between reconnect attempts; it doubles up to `reconnectMaxDelayMs`. */
  reconnectBaseDelayMs: 500,
  reconnectMaxDelayMs: 3000,
  /** A client that hears nothing from the host for this long (ms) shows "waiting for the host". */
  stallAfterMs: 2000,
  /** Largest world coordinate accepted in an aim point (m); anything beyond is clamped. */
  maxAimCoordinate: 1000,
} as const;
