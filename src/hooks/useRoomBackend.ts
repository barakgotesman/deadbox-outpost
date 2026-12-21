import { useEffect, useState } from 'react';
import type { RoomInfo } from '../../shared/protocol/messages';
import { fetchRoomInfo } from '../net/hostClient';

/**
 * How rooms are reached: `lan` when this page is served by a LAN host process (one room, found by its
 * address), `web` when it is a plain static site where the host's own browser runs the room and friends
 * join by code. `checking` until the first status request answers.
 */
export type Backend = 'checking' | 'lan' | 'web';

/** Options for {@link useRoomBackend}. */
export interface RoomBackendOptions {
  /** Check only while true (the join form is open, or the title screen is showing). */
  enabled: boolean;
  /** Milliseconds between checks; 0 checks once. */
  pollMs: number;
}

/** What the page learned about where rooms live. */
export interface RoomBackendState {
  backend: Backend;
  /** Latest room status from a LAN host, or null. */
  info: RoomInfo | null;
  /** True if the latest status request failed. */
  infoFailed: boolean;
}

/**
 * Finds out where rooms live: a LAN host process serving this page answers `/api/room`, a static site
 * does not (so rooms live in the browser). The first answer decides the backend; a LAN host that stops
 * answering later keeps showing the "no host" notice instead of flipping to the browser backend.
 * @param options Whether to check and how often.
 * @returns The backend and the latest room status.
 */
export function useRoomBackend({ enabled, pollMs }: RoomBackendOptions): RoomBackendState {
  const [backend, setBackend] = useState<Backend>('checking');
  const [info, setInfo] = useState<RoomInfo | null>(null);
  const [infoFailed, setInfoFailed] = useState(false);
  // Once settled on a static site there is nothing left to ask. Depending on this flag (not on `backend`)
  // keeps the effect from re-running when "checking" turns into "lan".
  const settledOnWeb = backend === 'web';

  useEffect(() => {
    if (!enabled || settledOnWeb) return;
    let cancelled = false;
    /** Fetches the room status once and stores it. */
    const check = (): void => {
      fetchRoomInfo()
        .then((i) => {
          if (cancelled) return;
          setInfo(i);
          setInfoFailed(false);
          setBackend('lan');
        })
        .catch(() => {
          if (cancelled) return;
          setInfoFailed(true);
          setBackend((b) => (b === 'checking' ? 'web' : b));
        });
    };
    check();
    if (pollMs <= 0) {
      return () => {
        cancelled = true;
      };
    }
    const id = window.setInterval(check, pollMs);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [enabled, settledOnWeb, pollMs]);

  return { backend, info, infoFailed };
}
