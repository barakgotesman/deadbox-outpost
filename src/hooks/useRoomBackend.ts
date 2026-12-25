import { useEffect, useState } from 'react';
import type { RoomInfo } from '../../shared/protocol/messages';
import { checkCloudServer, cloudServerBase } from '../net/cloudRooms';
import { fetchRoomInfo } from '../net/hostClient';

/**
 * How rooms are reached: `lan` when this page is served by a LAN host process (one room, found by its
 * address), `cloud` when this build knows a cloud room server and it answers (rooms live there, joined
 * by code), `web` otherwise: a plain static site where the host's own browser runs the room and friends
 * join by code over WebRTC. `checking` until the first answer.
 */
export type Backend = 'checking' | 'lan' | 'cloud' | 'web';

/**
 * Decides the backend for a page that no LAN host serves: the cloud server if one is configured and
 * healthy, otherwise peer-to-peer rooms in the browser.
 * @returns `cloud` or `web`.
 */
async function remoteBackend(): Promise<'cloud' | 'web'> {
  const base = cloudServerBase();
  if (!base) return 'web';
  try {
    await checkCloudServer(base);
    return 'cloud';
  } catch (e) {
    console.warn('Game server unavailable, using peer-to-peer rooms:', e instanceof Error ? e.message : e);
    return 'web';
  }
}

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
 * Finds out where rooms live: a LAN host process serving this page answers `/api/room`; a static site
 * does not, so rooms live on the configured cloud server or, failing that, in the browser. The first
 * answer decides the backend; a LAN host that stops answering later keeps showing the "no host" notice
 * instead of flipping to another backend.
 * @param options Whether to check and how often.
 * @returns The backend and the latest room status.
 */
export function useRoomBackend({ enabled, pollMs }: RoomBackendOptions): RoomBackendState {
  const [backend, setBackend] = useState<Backend>('checking');
  const [info, setInfo] = useState<RoomInfo | null>(null);
  const [infoFailed, setInfoFailed] = useState(false);
  // Once settled on a static site there is nothing left to ask. Depending on this flag (not on `backend`)
  // keeps the effect from re-running when "checking" turns into "lan".
  const settledOnWeb = backend === 'web' || backend === 'cloud';

  useEffect(() => {
    if (!enabled || settledOnWeb) return;
    let cancelled = false;
    let decidingRemote = false;
    let lanSeen = false;
    /** Fetches the room status once and stores it. */
    const check = (): void => {
      fetchRoomInfo()
        .then((i) => {
          if (cancelled) return;
          lanSeen = true;
          setInfo(i);
          setInfoFailed(false);
          setBackend('lan');
        })
        .catch(() => {
          if (cancelled) return;
          setInfoFailed(true);
          // A LAN host that stops answering stays `lan`; only the very first miss looks further.
          if (decidingRemote || lanSeen) return;
          decidingRemote = true;
          void remoteBackend().then((b) => {
            if (!cancelled) setBackend((prev) => (prev === 'checking' ? b : prev));
          });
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
