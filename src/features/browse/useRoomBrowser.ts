import { useCallback, useEffect, useRef, useState } from 'react';
import { browseRooms, type BrowseResult } from '../../net/roomBrowser';

/** Milliseconds between automatic refreshes while the page is open. */
const REFRESH_MS = 3000;

/** What the Browse rooms page needs. */
export interface RoomBrowserState {
  /** Latest answer from both sources, or null before the first one. */
  result: BrowseResult | null;
  /** True while a refresh is in flight. */
  loading: boolean;
  /** Fetches the lists again now. */
  refresh: () => void;
}

/**
 * Keeps the room list fresh: fetches both sources on open and every few seconds, never runs two
 * fetches at once, and ignores answers that arrive after the page was left.
 * @returns The latest result, a loading flag and a manual refresh.
 */
export function useRoomBrowser(): RoomBrowserState {
  const [result, setResult] = useState<BrowseResult | null>(null);
  const [loading, setLoading] = useState(false);
  const inFlight = useRef(false);
  const alive = useRef(true);

  /** Starts one fetch of both sources unless one is already running. */
  const refresh = useCallback(() => {
    if (inFlight.current) return;
    inFlight.current = true;
    setLoading(true);
    // browseRooms never rejects (each source reports its own failure), so `finally` is the only cleanup.
    void browseRooms()
      .then((r) => {
        if (alive.current) setResult(r);
      })
      .finally(() => {
        inFlight.current = false;
        if (alive.current) setLoading(false);
      });
  }, []);

  useEffect(() => {
    alive.current = true;
    refresh();
    const id = window.setInterval(refresh, REFRESH_MS);
    return () => {
      alive.current = false;
      window.clearInterval(id);
    };
  }, [refresh]);

  return { result, loading, refresh };
}
