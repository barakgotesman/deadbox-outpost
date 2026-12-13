import { useEffect, useRef, useState } from 'react';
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

/** Props for {@link GameScreen}. */
interface GameScreenProps {
  onExit: () => void;
  /** True while the game must be frozen (e.g. a phone held in portrait). */
  paused: boolean;
}

/**
 * Mounts the renderer and session, and overlays the HUD.
 * The loop runs outside React; this component only receives throttled snapshots.
 * On touch devices it adds the on-screen sticks, auto-aim and a closer camera.
 * @param props Exit handler and pause flag.
 */
export function GameScreen({ onExit, paused }: GameScreenProps) {
  const { isTouch } = useDeviceMode();
  const [touch] = useState(() => new TouchInput());
  const containerRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const fxRef = useRef<HTMLDivElement>(null);
  const sessionRef = useRef<LocalSession | null>(null);
  const rendererRef = useRef<GameRenderer | null>(null);
  const [snap, setSnap] = useState<HudSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);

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
    const session = new LocalSession(renderer);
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
  }, []);

  // Switch between mouse/keyboard and touch control without rebuilding the renderer.
  useEffect(() => {
    sessionRef.current?.setTouchSource(isTouch ? touch : null);
    rendererRef.current?.setZoomScale(isTouch ? TOUCH_UI.zoomScale : 1);
  }, [isTouch, touch]);

  useEffect(() => {
    sessionRef.current?.setPaused(paused);
  }, [paused]);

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
      {import.meta.env.DEV && <PerfOverlay sessionRef={sessionRef} rendererRef={rendererRef} />}
      {snap?.gameOver && (
        <GameOver snap={snap} onRestart={() => sessionRef.current?.restart()} onExit={onExit} />
      )}
    </div>
  );
}
