import { useEffect, useRef, useState, type RefObject } from 'react';
import { GameRenderer } from '../../game/rendering/GameRenderer';
import type { GameSession, HudSnapshot } from '../../game/session/types';

/** What {@link useGameSession} needs from the screen. */
export interface GameSessionOptions {
  /** Builds the session once the renderer is ready: a local game, or a match on a host. Read once, at mount. */
  createSession: (renderer: GameRenderer) => GameSession;
  /** Element the renderer's canvas is mounted into. */
  containerRef: RefObject<HTMLDivElement | null>;
  /** Element the renderer positions above the player (weapon, ammo, health). */
  labelRef: RefObject<HTMLDivElement | null>;
  /** Element the renderer draws floating score text into. */
  fxRef: RefObject<HTMLDivElement | null>;
  /** Called when the renderer cancels build mode itself (right click). */
  onBuildCancel: () => void;
}

/** The running game and its throttled HUD snapshot. */
export interface GameSessionHandle {
  /** Latest HUD snapshot, or null before the first one. */
  snap: HudSnapshot | null;
  /** Same snapshot for key handlers, which must not re-subscribe on every update. */
  snapRef: RefObject<HudSnapshot | null>;
  /** Why the renderer could not start (for example WebGL unavailable), or null. */
  error: string | null;
  sessionRef: RefObject<GameSession | null>;
  rendererRef: RefObject<GameRenderer | null>;
}

/**
 * Creates the renderer and the session when the screen mounts and disposes both when it unmounts
 * (also on the StrictMode double invoke, so no loop, listener or GL context leaks). The game loop runs
 * outside React; this hook only exposes the throttled HUD snapshots.
 * @param options Factory, the elements to mount into and the build-cancel callback.
 * @returns The snapshot, any start error and refs to the live session and renderer.
 */
export function useGameSession({ createSession, containerRef, labelRef, fxRef, onBuildCancel }: GameSessionOptions): GameSessionHandle {
  const sessionRef = useRef<GameSession | null>(null);
  const rendererRef = useRef<GameRenderer | null>(null);
  const snapRef = useRef<HudSnapshot | null>(null);
  const [snap, setSnap] = useState<HudSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The factory and callback are only read at mount / on use, so a new function identity must not rebuild the game.
  const createRef = useRef(createSession);
  const cancelRef = useRef(onBuildCancel);
  useEffect(() => {
    cancelRef.current = onBuildCancel;
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const renderer = new GameRenderer();
    renderer.fxLayer = fxRef.current;
    try {
      renderer.mount(container);
    } catch (e) {
      // WebGL can be unavailable (blocked or unsupported); show a clear state instead of a blank page.
      renderer.dispose();
      const message = e instanceof Error ? e.message : 'Could not start the renderer';
      // Deferred so the error state is not set synchronously inside the effect body.
      queueMicrotask(() => setError(message));
      return;
    }
    renderer.playerLabel = labelRef.current;
    renderer.onBuildCancel = () => cancelRef.current();
    const session = createRef.current(renderer);
    const off = session.onState((s) => {
      snapRef.current = s;
      setSnap(s);
    });
    sessionRef.current = session;
    rendererRef.current = renderer;
    session.start();
    return () => {
      off();
      session.stop();
      renderer.dispose();
      sessionRef.current = null;
      rendererRef.current = null;
    };
    // A local run is intentionally not saved here: StrictMode's mount/unmount/mount would overwrite the save.
  }, [containerRef, labelRef, fxRef]);

  return { snap, snapRef, error, sessionRef, rendererRef };
}
