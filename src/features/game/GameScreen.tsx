import { useCallback, useEffect, useRef, useState } from 'react';
import type { BuildKind } from '../../../shared/config/defence';
import { clearRun, saveRun } from '../../storage/runSave';
import { Button } from '../../components/Button';
import { Notice } from '../../components/Notice';
import { PauseMenu } from '../pause/PauseMenu';
import { canFullscreen, isFullscreen, toggleFullscreen } from '../../utils/fullscreen';
import { GameRenderer } from '../../game/rendering/GameRenderer';
import { LocalSession } from '../../game/session/LocalSession';
import type { BuildTool, GameSession, HudSnapshot } from '../../game/session/types';
import { GameOver } from '../game-over/GameOver';
import { DangerVignette, Hud, PlayerLabel, UnlockNotice } from '../hud/Hud';
import { ConnectionBadge, ConnectionNotice, PresenceFeed } from '../hud/ConnectionStatus';
import { Scoreboard, SpectatorBanner } from '../hud/Scoreboard';
import { WeaponBar } from '../hud/WeaponBar';
import { BUILD_HOTKEYS, BuildBar } from '../hud/BuildBar';
import { DefenceHud } from '../hud/DefenceHud';
import { BuildTray } from '../touch/BuildTray';
import { PerfOverlay } from '../../dev/PerfOverlay';
import { TouchInput } from '../../game/touch/TouchInput';
import { useDeviceMode } from '../../hooks/useDeviceMode';
import { TouchControls } from '../touch/TouchControls';
import { TOUCH_UI } from '../../../shared/config/render';
import { audio } from '../../services/audio/audioEngine';
import { MuteButton } from '../audio/SoundControls';

/** How often a local run is autosaved while playing (ms). */
const AUTOSAVE_MS = 5000;

/** Props for {@link GameScreen}. */
interface GameScreenProps {
  /** Builds the session once the renderer is ready: a local game, or a match on a LAN host. */
  createSession: (renderer: GameRenderer) => GameSession;
  onExit: () => void;
  /** True while the game must be frozen (e.g. a phone held in portrait). */
  paused: boolean;
  /** True in a LAN match: the host keeps running while menus are open, and nothing is saved locally. */
  online?: boolean;
  /** In a LAN match: whether this player is the host (only the host can start a new match). */
  isHost?: boolean;
}

/**
 * Mounts the renderer and session, and overlays the HUD.
 * The loop runs outside React; this component only receives throttled snapshots.
 * On touch devices it adds the on-screen sticks, auto-aim and a closer camera.
 * @param props Session factory, exit handler, pause flag and online info.
 */
export function GameScreen({ createSession, onExit, paused, online = false, isHost = false }: GameScreenProps) {
  const { isTouch } = useDeviceMode();
  const [touch] = useState(() => new TouchInput());
  const containerRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const fxRef = useRef<HTMLDivElement>(null);
  const sessionRef = useRef<GameSession | null>(null);
  const rendererRef = useRef<GameRenderer | null>(null);
  const snapRef = useRef<HudSnapshot | null>(null);
  // The factory is only read when the session is built, so a new function identity must not rebuild it.
  const createRef = useRef(createSession);
  const [snap, setSnap] = useState<HudSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [userPaused, setUserPaused] = useState(false);
  // Defence: what the pointer builds with (null = shooting as normal). The ref lets key handlers read the latest value.
  const [tool, setTool] = useState<BuildTool>(null);
  const toolRef = useRef<BuildTool>(null);
  /** The building X returns to when build mode is re-entered. */
  const lastBuildRef = useRef<BuildKind>('barricade');

  /** Writes the current local run to browser storage (does nothing online or once the run is over). */
  const saveNow = useCallback((): void => {
    const session = sessionRef.current;
    if (session instanceof LocalSession) saveRun(session.exportState());
  }, []);

  /** Opens the pause menu; a local run is saved first. Online the match keeps running behind it. */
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
    renderer.onBuildCancel = () => setTool(null);
    const session = createRef.current(renderer);
    const off = session.onState((s) => {
      snapRef.current = s;
      setSnap(s);
    });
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
    // A local run is intentionally not saved here: StrictMode's mount/unmount/mount would overwrite the save.
  }, []);

  // Local runs autosave every few seconds, when the tab is hidden and when the page closes. Esc pauses.
  useEffect(() => {
    const id = online ? 0 : window.setInterval(saveNow, AUTOSAVE_MS);
    /** Pauses and saves when the tab is hidden (a LAN match cannot pause, so it is left alone). */
    const onVisibility = (): void => {
      if (document.hidden && !online) pauseNow();
    };
    /** Saves when the page is being closed or reloaded. */
    const onPageHide = (): void => saveNow();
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
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('keydown', onKey);
    return () => {
      if (id) window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('keydown', onKey);
    };
  }, [saveNow, pauseNow, online]);

  // Battle music while a match is on; it fades out at game over (the sting plays) and returns for a new match.
  const matchOver = snap?.gameOver ?? false;
  useEffect(() => {
    if (matchOver) audio.stopMusic();
    else audio.playMusic('battle');
  }, [matchOver]);

  // Menus open over the game quiet the music so the player can hear the sliders and the pause feels paused.
  useEffect(() => {
    audio.setDucked(userPaused || paused);
    return () => audio.setDucked(false);
  }, [userPaused, paused]);

  // Browsers without Keyboard Lock use Esc to leave fullscreen and never deliver the key, so a fullscreen
  // exit that was not the player's own click on the fullscreen button opens the pause menu instead.
  const ownFullscreenToggle = useRef(false);
  useEffect(() => {
    /** Opens the pause menu when fullscreen ended without the fullscreen button being used. */
    const onFullscreenChange = (): void => {
      const own = ownFullscreenToggle.current;
      ownFullscreenToggle.current = false;
      if (!isFullscreen() && !own && !snapRef.current?.gameOver) pauseNow();
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, [pauseNow]);

  // A finished local run is not resumable.
  const gameOver = snap?.gameOver ?? false;
  useEffect(() => {
    if (gameOver && !online) clearRun();
  }, [gameOver, online]);

  // Switch between mouse/keyboard and touch control without rebuilding the renderer.
  useEffect(() => {
    sessionRef.current?.setTouchSource(isTouch ? touch : null);
    rendererRef.current?.setZoomScale(isTouch ? TOUCH_UI.zoomScale : 1);
    rendererRef.current?.setAimGuide(!isTouch);
  }, [isTouch, touch]);

  // Open menus freeze a local game, but never a LAN match: the host keeps simulating regardless.
  useEffect(() => {
    sessionRef.current?.setPaused(paused || (userPaused && !online));
  }, [paused, userPaused, online]);

  // Menus, game over and being dead switch building off without forgetting the chosen tool.
  const dead = snap ? !snap.localAlive : false;
  const activeTool: BuildTool = userPaused || paused || gameOver || dead ? null : tool;
  useEffect(() => {
    toolRef.current = activeTool;
    if (activeTool && activeTool !== 'repair' && activeTool !== 'sell') lastBuildRef.current = activeTool;
    rendererRef.current?.setBuildTool(activeTool);
  }, [activeTool]);

  // Defence hotkeys: Z = guns, X (or B) = build mode; in build mode 1-4 pick a building, R repairs, V sells; G starts the next wave.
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
  }, [userPaused]);

  // Desktop only, and only while actually playing: menus, game over and being downed bring the normal cursor back.
  const hideCursor = !isTouch && !userPaused && !paused && !gameOver && (snap?.localAlive ?? true) && activeTool === null;

  if (error) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 bg-ink-950 px-4 text-bone">
        <Notice role="alert" title="Could not start the game">
          {error}
        </Notice>
        <Button variant="primary" onClick={onExit}>
          Back
        </Button>
      </div>
    );
  }

  return (
    <div className={`relative h-full w-full select-none overflow-hidden ${hideCursor ? 'cursor-none' : ''}`}>
      <div ref={containerRef} className="absolute inset-0" />
      <div ref={fxRef} className="pointer-events-none absolute inset-0 overflow-hidden" />
      <PlayerLabel ref={labelRef} snap={snap} />
      {snap && <DangerVignette snap={snap} />}
      {snap && <Hud snap={snap} />}
      {snap && <Scoreboard snap={snap} />}
      {snap?.defence && (
        <DefenceHud snap={snap} showKeys={!isTouch} onStartWave={() => sessionRef.current?.build({ kind: 'startWave' })} />
      )}
      {snap && snap.defence && !isTouch && activeTool !== null ? (
        <BuildBar options={snap.defence.options} tool={activeTool} onTool={setTool} />
      ) : (
        // On a phone the build tray takes the bottom of the screen while it is open.
        snap && !(isTouch && activeTool !== null) && <WeaponBar snap={snap} onSelect={isTouch ? (id) => sessionRef.current?.selectWeapon(id) : undefined} />
      )}
      {snap?.defence && isTouch && !userPaused && !paused && (
        <BuildTray snap={snap} tool={activeTool} onTool={setTool} viewRef={rendererRef} onBuild={(cmd) => sessionRef.current?.build(cmd)} />
      )}
      {snap?.defence && !isTouch && activeTool === null && !snap.gameOver && snap.localAlive && (
        <button
          onClick={() => setTool('barricade')}
          className="absolute bottom-4 left-4 z-20 cursor-pointer border-[3px] border-black bg-ink-900/90 px-3 py-2 font-display text-sm uppercase tracking-wide text-bone shadow-crate hover:border-hazard hover:text-hazard active:translate-y-0.5"
        >
          <span className="mr-2 border-2 border-black bg-ink-700 px-1 text-xs text-hazard">B</span>Build
        </button>
      )}
      {isTouch && <TouchControls input={touch} />}
      {snap?.notice && <UnlockNotice text={snap.notice} />}
      {snap && !snap.localAlive && !snap.gameOver && snap.spectating && <SpectatorBanner name={snap.spectating} bleedSeconds={snap.bleedSeconds} reviveProgress={snap.reviveProgress} />}
      {online && snap && !snap.gameOver && <ConnectionNotice net={snap.net} waitingFor={snap.waitingFor} />}
      {online && snap && !snap.gameOver && <PresenceFeed notes={snap.presence} />}
      {!snap?.gameOver && !userPaused && (
        <div className="absolute left-3 top-3 z-20 flex gap-2">
          <button
            aria-label="Menu"
            onClick={pauseNow}
            className="cursor-pointer border-[3px] border-black bg-ink-900/85 px-3 py-0.5 font-display text-sm text-bone shadow-crate hover:border-hazard hover:text-hazard active:translate-y-0.5"
          >
            II
          </button>
          <MuteButton />
          {online && snap && <ConnectionBadge net={snap.net} />}
          {canFullscreen() && (
            <button
              aria-label="Toggle fullscreen"
              onClick={() => {
                ownFullscreenToggle.current = true;
                void toggleFullscreen();
              }}
              className="cursor-pointer border-[3px] border-black bg-ink-900/85 px-3 py-0.5 font-display text-sm text-bone shadow-crate hover:border-hazard hover:text-hazard active:translate-y-0.5"
            >
              [ ]
            </button>
          )}
        </div>
      )}
      {userPaused && !snap?.gameOver && (
        <PauseMenu
          online={online}
          onResume={() => setUserPaused(false)}
          onQuit={() => {
            saveNow();
            onExit();
          }}
        />
      )}
      {import.meta.env.DEV && <PerfOverlay sessionRef={sessionRef} rendererRef={rendererRef} />}
      {snap?.gameOver && (
        <GameOver
          snap={snap}
          online={online}
          onRestart={!online || isHost ? () => sessionRef.current?.restart() : undefined}
          onExit={onExit}
        />
      )}
    </div>
  );
}
