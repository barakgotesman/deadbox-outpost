import { useCallback, useEffect, useRef, useState } from 'react';
import { clearRun, loadRun, saveRun } from '../../storage/runSave';
import { PauseMenu } from '../pause/PauseMenu';
import { canFullscreen, toggleFullscreen } from '../../utils/fullscreen';
import { GameRenderer } from '../../game/rendering/GameRenderer';
import { LocalSession, type HudSnapshot } from '../../game/session/LocalSession';
import { GameOver } from '../game-over/GameOver';
import { Hud, PlayerLabel, UnlockNotice } from '../hud/Hud';
import { WeaponBar } from '../hud/WeaponBar';
import { PerfOverlay } from '../../dev/PerfOverlay';
import { TouchInput } from '../../game/touch/TouchInput';
import { useDeviceMode } from '../../hooks/useDeviceMode';
import { TouchControls } from '../touch/TouchControls';
import { TOUCH_UI } from '../../../shared/config/render';

/** How often the run is autosaved while playing (ms). */
const AUTOSAVE_MS = 5000;

/** Props for {@link GameScreen}. */
interface GameScreenProps {
  onExit: () => void;
  /** Continue the saved run instead of starting a new one. */
  resume: boolean;
  /** True while the game must be frozen (e.g. a phone held in portrait). */
  paused: boolean;
}

/**
 * Mounts the renderer and session, and overlays the HUD.
 * The loop runs outside React; this component only receives throttled snapshots.
 * On touch devices it adds the on-screen sticks, auto-aim and a closer camera.
 * @param props Exit handler, resume flag and pause flag.
 */
export function GameScreen({ onExit, resume, paused }: GameScreenProps) {
  const { isTouch } = useDeviceMode();
  const [touch] = useState(() => new TouchInput());
  const containerRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const fxRef = useRef<HTMLDivElement>(null);
  const sessionRef = useRef<LocalSession | null>(null);
  const rendererRef = useRef<GameRenderer | null>(null);
  const [snap, setSnap] = useState<HudSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [userPaused, setUserPaused] = useState(false);

  /** Writes the current run to browser storage (no-op once the run is over). */
  const saveNow = useCallback((): void => {
    const session = sessionRef.current;
    if (session) saveRun(session.exportState());
  }, []);

  /** Pauses and saves; the pause menu then offers Resume or Quit. */
  const pauseNow = useCallback((): void => {
    setUserPaused(true);
    saveNow();
  }, [saveNow]);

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
    // Saved data is validated by loadRun; null (none or invalid) falls back to a fresh run.
    const saved = resume ? loadRun() : null;
    const session = new LocalSession(renderer, undefined, saved?.state ?? null);
    const off = session.onState(setSnap);
    sessionRef.current = session;
    rendererRef.current = renderer;
    session.start();
    // Cleanup runs on unmount and on the StrictMode double-invoke, so no loop, listener or GL context leaks.
    return () => {
      off();
      session.stop();
      renderer.dispose();
      sessionRef.current = null;
      rendererRef.current = null;
    };
    // The run is intentionally not saved here: StrictMode's mount/unmount/mount would overwrite the save.
  }, [resume]);

  // Autosave every few seconds, when the tab is hidden and when the page is closed; Esc pauses.
  useEffect(() => {
    const id = window.setInterval(saveNow, AUTOSAVE_MS);
    /** Pauses and saves when the tab is hidden. */
    const onVisibility = (): void => {
      if (document.hidden) pauseNow();
    };
    /** Saves when the page is being closed or reloaded. */
    const onPageHide = (): void => saveNow();
    /**
     * Toggles the pause menu on Escape.
     * @param e Keyboard event.
     */
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return;
      if (sessionRef.current?.exportState().gameOver) return;
      setUserPaused((p) => {
        if (!p) saveNow();
        return !p;
      });
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('keydown', onKey);
    };
  }, [saveNow, pauseNow]);

  // A finished run is not resumable.
  const gameOver = snap?.gameOver ?? false;
  useEffect(() => {
    if (gameOver) clearRun();
  }, [gameOver]);

  // Switch between mouse/keyboard and touch control without rebuilding the renderer.
  useEffect(() => {
    sessionRef.current?.setTouchSource(isTouch ? touch : null);
    rendererRef.current?.setZoomScale(isTouch ? TOUCH_UI.zoomScale : 1);
  }, [isTouch, touch]);

  useEffect(() => {
    sessionRef.current?.setPaused(paused || userPaused);
  }, [paused, userPaused]);

  if (error) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 bg-black text-white">
        <p role="alert">Could not start the game: {error}</p>
        <button className="rounded bg-amber-500 px-6 py-2 font-bold text-black" onClick={onExit}>
          Back
        </button>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full select-none overflow-hidden">
      <div ref={containerRef} className="absolute inset-0" />
      <div ref={fxRef} className="pointer-events-none absolute inset-0 overflow-hidden" />
      <PlayerLabel ref={labelRef} snap={snap} />
      {snap && <Hud snap={snap} />}
      {snap && <WeaponBar snap={snap} onSelect={isTouch ? (id) => sessionRef.current?.selectWeapon(id) : undefined} />}
      {isTouch && <TouchControls input={touch} />}
      {snap?.notice && <UnlockNotice text={snap.notice} />}
      {!snap?.gameOver && !userPaused && (
        <div className="absolute left-3 top-3 z-20 flex gap-2">
          <button
            aria-label="Pause"
            onClick={pauseNow}
            className="rounded bg-black/40 px-3 py-1 text-sm font-bold text-white/80 hover:bg-black/60 focus-visible:outline-2 focus-visible:outline-white"
          >
            II
          </button>
          {canFullscreen() && (
            <button
              aria-label="Toggle fullscreen"
              onClick={() => void toggleFullscreen()}
              className="rounded bg-black/40 px-3 py-1 text-sm font-bold text-white/80 hover:bg-black/60 focus-visible:outline-2 focus-visible:outline-white"
            >
              [ ]
            </button>
          )}
        </div>
      )}
      {userPaused && !snap?.gameOver && (
        <PauseMenu
          onResume={() => setUserPaused(false)}
          onQuit={() => {
            saveNow();
            onExit();
          }}
        />
      )}
      {import.meta.env.DEV && <PerfOverlay sessionRef={sessionRef} rendererRef={rendererRef} />}
      {snap?.gameOver && (
        <GameOver snap={snap} onRestart={() => sessionRef.current?.restart()} onExit={onExit} />
      )}
    </div>
  );
}
