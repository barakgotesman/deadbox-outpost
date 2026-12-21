import { useCallback, useEffect, useState, type RefObject } from 'react';
import type { BuildTool, HudSnapshot } from '../../game/session/types';

/** What {@link usePauseControls} needs from the screen. */
export interface PauseControlsOptions {
  /** True in an online match: the match keeps running behind the menu and is not paused by a hidden tab. */
  online: boolean;
  snapRef: RefObject<HudSnapshot | null>;
  /** The active build tool, readable from the key handler. */
  toolRef: RefObject<BuildTool>;
  setTool: (tool: BuildTool) => void;
  /** Saves a local run (called when the menu opens). */
  saveNow: () => void;
}

/** The pause menu's state and how to open it. */
export interface PauseControls {
  userPaused: boolean;
  setUserPaused: (paused: boolean) => void;
  /** Opens the pause menu; a local run is saved first. */
  pauseNow: () => void;
}

/**
 * Owns whether the pause menu is open: Escape toggles it (but first backs out of build mode), and a local
 * game pauses by itself when the tab is hidden.
 * @param options Online flag, the snapshot and tool refs, and the save function.
 * @returns Pause state and the function that opens the menu.
 */
export function usePauseControls({ online, snapRef, toolRef, setTool, saveNow }: PauseControlsOptions): PauseControls {
  const [userPaused, setUserPaused] = useState(false);

  /** Opens the pause menu; a local run is saved first. Online the match keeps running behind it. */
  const pauseNow = useCallback((): void => {
    setUserPaused(true);
    saveNow();
  }, [saveNow]);

  useEffect(() => {
    /** Pauses when the tab is hidden (a LAN match cannot pause, so it is left alone). */
    const onVisibility = (): void => {
      if (document.hidden && !online) pauseNow();
    };
    /**
     * Toggles the pause menu on Escape.
     * @param e Keyboard event.
     */
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return;
      if (snapRef.current?.gameOver) return;
      // While building, Esc backs out of build mode instead of opening the pause menu.
      if (toolRef.current) {
        setTool(null);
        return;
      }
      setUserPaused((p) => {
        if (!p) saveNow();
        return !p;
      });
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('keydown', onKey);
    };
  }, [online, pauseNow, saveNow, snapRef, toolRef, setTool]);

  return { userPaused, setUserPaused, pauseNow };
}
