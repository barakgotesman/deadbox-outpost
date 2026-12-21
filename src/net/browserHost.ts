import Peer, { type DataConnection } from 'peerjs';
import { NET } from '../../shared/config/net';
import { Room } from '../../shared/room/room';
import { FixedStepper } from '../../shared/room/stepper';
import { LoopbackTransport, type Transport } from './transport';

/** Prefix that keeps our room codes apart from other apps' ids on the shared PeerJS broker. */
export const PEER_ID_PREFIX = 'deadbox-';

/** A room hosted in this browser tab. */
export interface BrowserHost {
  /** The 4-letter code friends type to join. */
  readonly code: string;
  /** Creates a transport for the host's own player (same code path as every guest). */
  connectLocal(): Transport;
  /** Ends the room: drops every guest, stops the simulation and unregisters the code. */
  close(): void;
}

/**
 * Builds a timer that is not slowed down when the tab is in the background. Browsers throttle main-thread
 * timers in hidden tabs to about 1 per second, which would freeze the match for every guest; a worker's
 * timer keeps its pace and wakes the main thread with a message.
 * @param intervalMs Milliseconds between ticks.
 * @param onTick Called on the main thread at each tick.
 * @returns A function that stops the timer.
 */
function startBackgroundSafeTimer(intervalMs: number, onTick: () => void): () => void {
  const source = `setInterval(() => postMessage(0), ${intervalMs});`;
  const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
  const worker = new Worker(url);
  worker.onmessage = onTick;
  return () => {
    worker.terminate();
    URL.revokeObjectURL(url);
  };
}

/**
 * Registers a Peer under a room code, retrying with a new code if someone already holds it.
 * @param makeRoom Creates a room (and so a fresh random code) for each attempt.
 * @returns The open peer and its room.
 * @throws If the broker cannot be reached, or no free code was found after several attempts.
 */
async function registerRoom(makeRoom: () => Room): Promise<{ peer: Peer; room: Room }> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const room = makeRoom();
    const peer = new Peer(PEER_ID_PREFIX + room.code);
    const result = await new Promise<'open' | 'taken' | Error>((resolve) => {
      peer.on('open', () => resolve('open'));
      peer.on('error', (e) => resolve(e.type === 'unavailable-id' ? 'taken' : new Error(`Could not reach the matchmaking service (${e.type})`)));
    });
    if (result === 'open') return { peer, room };
    peer.destroy();
    if (result !== 'taken') throw result;
  }
  throw new Error('Could not find a free room code, try again');
}

/**
 * Opens a room in this browser: the authoritative simulation runs here and friends connect to it over
 * WebRTC with the room code. The host's own player joins through {@link BrowserHost.connectLocal}.
 * Guests' messages go through the same `Room` validation, size cap and rate limits as on the LAN host.
 * @returns The running host.
 * @throws If the matchmaking service is unreachable or no free code could be reserved.
 */
export async function openBrowserHost(): Promise<BrowserHost> {
  const { peer, room } = await registerRoom(() => new Room({ now: () => performance.now(), random: Math.random }));
  const stepper = new FixedStepper((dt) => room.tick(dt), performance.now());
  const stopTimer = startBackgroundSafeTimer(8, () => stepper.advance(performance.now()));
  let closed = false;

  peer.on('connection', (conn: DataConnection) => {
    conn.on('open', () => {
      const handle = room.connect({
        send: (text) => {
          if (conn.open) conn.send(text);
        },
        close: () => conn.close(),
      });
      conn.on('data', (data) => {
        // The protocol is JSON text only; anything else is ignored. Size is checked by the Room.
        if (typeof data === 'string') handle.receive(data);
      });
      conn.on('close', () => handle.disconnect());
      conn.on('error', () => handle.disconnect());
    });
  });
  // A broker hiccup must not end a running match: existing data channels are peer-to-peer.
  peer.on('error', (e) => console.warn('Matchmaking service error:', e.type));

  return {
    code: room.code,
    connectLocal: () => {
      let handle: ReturnType<Room['connect']> | null = null;
      return new LoopbackTransport(
        (text) => handle?.receive(text),
        () => handle?.disconnect(),
        (toClient, closeClient) => {
          handle = room.connect({ send: toClient, close: closeClient });
        },
      );
    },
    close: () => {
      if (closed) return;
      closed = true;
      stopTimer();
      peer.destroy();
    },
  };
}

/** Re-exported so callers can show the protocol's own limits next to the room code. */
export const ROOM_CODE_LENGTH = NET.roomCodeLength;
