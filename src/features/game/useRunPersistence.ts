import { useCallback, useEffect, type RefObject } from 'react';
import type { GameSession } from '../../game/session/types';
import { clearRun } from '../../storage/runSave';

/** How often a local run is autosaved while playing (ms). */
const AUTOSAVE_MS = 5000;

/**
 * Keeps a local run resumable: it autosaves every few seconds and when the page closes, and forgets the
 * save once the run is over. Online matches are never saved (the host owns them).
 * @param sessionRef The live session (only a local session can persist).
 * @param gameOver True once the match is over.
 * @param online True in an online match.
 * @returns A function that saves now (used when pausing and when leaving).
 */
export function useRunPersistence(sessionRef: RefObject<GameSession | null>, gameOver: boolean, online: boolean): () => void {
  /** Writes the current local run to browser storage (does nothing online or once the run is over). */
  const saveNow = useCallback((): void => {
    sessionRef.current?.persist?.();
  }, [sessionRef]);

  useEffect(() => {
    if (online) return;
    const id = window.setInterval(saveNow, AUTOSAVE_MS);
    window.addEventListener('pagehide', saveNow);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('pagehide', saveNow);
    };
  }, [saveNow, online]);

  // A finished local run is not resumable.
  useEffect(() => {
    if (gameOver && !online) clearRun();
  }, [gameOver, online]);

  return saveNow;
}
