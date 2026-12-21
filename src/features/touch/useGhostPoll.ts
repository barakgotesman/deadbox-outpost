import { useEffect, useState, type RefObject } from 'react';
import type { GameView, GhostInfo } from '../../game/session/types';

/** How often (ms) the tray re-reads the ghost's validity from the renderer. */
const POLL_MS = 120;

/** The placement ghost and the structure the repair or sell tool points at. */
export interface GhostPoll {
  ghost: GhostInfo | null;
  focus: number | null;
}

/**
 * Polls the renderer for the ghost and the focused structure while a tool is active (a few times a second is plenty
 * for a button's enabled state).
 * @param viewRef The renderer.
 * @param active Whether a tool is active.
 * @returns The latest ghost and focus id.
 */
export function useGhostPoll(viewRef: RefObject<GameView | null>, active: boolean): GhostPoll {
  const [state, setState] = useState<GhostPoll>({ ghost: null, focus: null });
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => {
      const v = viewRef.current;
      if (!v) return;
      const ghost = v.getGhost?.() ?? null;
      const focus = v.getFocus?.() ?? null;
      setState((prev) =>
        prev.focus === focus && prev.ghost?.x === ghost?.x && prev.ghost?.z === ghost?.z && prev.ghost?.valid === ghost?.valid && prev.ghost?.reason === ghost?.reason
          ? prev
          : { ghost, focus },
      );
    }, POLL_MS);
    return () => window.clearInterval(id);
  }, [viewRef, active]);
  return state;
}
