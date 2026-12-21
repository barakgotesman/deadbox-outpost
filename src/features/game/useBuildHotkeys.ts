import { useEffect, useRef, type RefObject } from 'react';
import type { BuildKind } from '../../../shared/config/defence';
import type { GameRenderer } from '../../game/rendering/GameRenderer';
import type { BuildTool, GameSession, HudSnapshot } from '../../game/session/types';
import { BUILD_HOTKEYS } from '../hud/BuildBar';

/** What {@link useBuildHotkeys} needs from the screen. */
export interface BuildHotkeysOptions {
  /** The tool in effect: the chosen one, or null while menus, game over or being downed switch building off. */
  activeTool: BuildTool;
  /** Receives the active tool so other key handlers can read it without re-subscribing. */
  toolRef: { current: BuildTool };
  setTool: (update: BuildTool | ((current: BuildTool) => BuildTool)) => void;
  snapRef: RefObject<HudSnapshot | null>;
  sessionRef: RefObject<GameSession | null>;
  rendererRef: RefObject<GameRenderer | null>;
  /** True while the pause menu is open (keys are ignored). */
  userPaused: boolean;
}

/**
 * Defence hotkeys and the link between the chosen tool and the renderer. Z = guns, X (or B) = build
 * mode; in build mode 1-4 pick a building, R repairs, V sells; G starts the next wave.
 * @param options The tool state, refs and pause flag.
 */
export function useBuildHotkeys({ activeTool, toolRef, setTool, snapRef, sessionRef, rendererRef, userPaused }: BuildHotkeysOptions): void {
  /** The building X returns to when build mode is re-entered. */
  const lastBuildRef = useRef<BuildKind>('barricade');

  // Tell the renderer (placement ghost, click-to-build) and remember the last building.
  useEffect(() => {
    toolRef.current = activeTool;
    if (activeTool && activeTool !== 'repair' && activeTool !== 'sell') lastBuildRef.current = activeTool;
    rendererRef.current?.setBuildTool(activeTool);
  }, [activeTool, toolRef, rendererRef]);

  useEffect(() => {
    /**
     * Handles the Defence keys.
     * @param e Keyboard event.
     */
    const onBuildKey = (e: KeyboardEvent): void => {
      const cur = snapRef.current;
      if (!cur?.defence || cur.gameOver || userPaused || e.repeat) return;
      if (e.code === 'KeyZ') {
        setTool(null);
        return;
      }
      if (e.code === 'KeyX' || e.code === 'KeyB') {
        // X always enters build mode (resuming the last building); B keeps its old toggle behaviour.
        setTool((t) => (e.code === 'KeyB' && t ? null : t && t !== 'repair' && t !== 'sell' ? t : lastBuildRef.current));
        return;
      }
      if (e.code === 'KeyG' && cur.defence.phase === 'build') {
        sessionRef.current?.build({ kind: 'startWave' });
        return;
      }
      if (!toolRef.current) return;
      const slot = /^Digit(\d)$/.exec(e.code);
      if (slot) {
        const kind = BUILD_HOTKEYS[Number(slot[1]) - 1];
        if (kind) setTool(kind);
      } else if (e.code === 'KeyR') setTool('repair');
      else if (e.code === 'KeyV') setTool('sell');
    };
    window.addEventListener('keydown', onBuildKey);
    return () => window.removeEventListener('keydown', onBuildKey);
  }, [userPaused, snapRef, sessionRef, toolRef, setTool]);
}
