import { useCallback, useEffect, useRef, type RefObject } from 'react';
import type { HudSnapshot } from '../../game/session/types';
import { isFullscreen, toggleFullscreen } from '../../utils/fullscreen';

/**
 * Browsers without Keyboard Lock use Esc to leave fullscreen and never deliver the key, so a fullscreen
 * exit that was not the player's own click on the fullscreen button opens the pause menu instead.
 * @param snapRef Latest HUD snapshot (no pause once the match is over).
 * @param pauseNow Opens the pause menu.
 * @returns A function for the fullscreen button: toggles fullscreen and marks the change as the player's own.
 */
export function useFullscreenPause(snapRef: RefObject<HudSnapshot | null>, pauseNow: () => void): () => void {
  const ownToggle = useRef(false);

  useEffect(() => {
    /** Opens the pause menu when fullscreen ended without the fullscreen button being used. */
    const onFullscreenChange = (): void => {
      const own = ownToggle.current;
      ownToggle.current = false;
      if (!isFullscreen() && !own && !snapRef.current?.gameOver) pauseNow();
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, [pauseNow, snapRef]);

  return useCallback((): void => {
    ownToggle.current = true;
    void toggleFullscreen();
  }, []);
}
