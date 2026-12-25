import { useEffect, useRef, useState } from 'react';
import { TOUCH_UI } from '../../../shared/config/render';
import { Button } from '../../components/Button';
import { Notice } from '../../components/Notice';
import { DEV_FLAGS } from '../../dev/flags';
import { PerfOverlay } from '../../dev/PerfOverlay';
import type { GameRenderer } from '../../game/rendering/GameRenderer';
import type { BuildTool, GameSession } from '../../game/session/types';
import { TouchInput } from '../../game/touch/TouchInput';
import { useDeviceMode } from '../../hooks/useDeviceMode';
import { GameOver } from '../game-over/GameOver';
import { BuildBar } from '../hud/BuildBar';
import { ConnectionNotice, PresenceFeed } from '../hud/ConnectionStatus';
import { DefenceHud } from '../hud/DefenceHud';
import { DownedPill } from '../hud/DownedPill';
import { DangerVignette, Hud, PlayerLabel, UnlockNotice } from '../hud/Hud';
import { Scoreboard, SpectatorBanner } from '../hud/Scoreboard';
import { WeaponBar } from '../hud/WeaponBar';
import { PauseMenu } from '../pause/PauseMenu';
import { BuildTray } from '../touch/BuildTray';
import { PingButton } from '../touch/PingButton';
import { usePingMode } from '../touch/usePingMode';
import { TouchControls } from '../touch/TouchControls';
import { BuildButton, GameChrome } from './GameChrome';
import { useBuildHotkeys } from './useBuildHotkeys';
import { useFullscreenPause } from './useFullscreenPause';
import { useGameAudio } from './useGameAudio';
import { useGameSession } from './useGameSession';
import { usePauseControls } from './usePauseControls';
import { useRunPersistence } from './useRunPersistence';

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
 * Mounts the renderer and session, and overlays the HUD. The loop runs outside React; this component only
 * receives throttled snapshots and composes the overlays. The behaviour lives in the `use*` hooks beside it.
 * On touch devices it adds the on-screen sticks, auto-aim and a closer camera.
 * @param props Session factory, exit handler, pause flag and online info.
 */
export function GameScreen({ createSession, onExit, paused, online = false, isHost = false }: GameScreenProps) {
  const { isTouch } = useDeviceMode();
  const [touch] = useState(() => new TouchInput());
  const containerRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const fxRef = useRef<HTMLDivElement>(null);
  // Defence: what the pointer builds with (null = shooting as normal). The ref lets key handlers read the latest value.
  const [tool, setTool] = useState<BuildTool>(null);
  const toolRef = useRef<BuildTool>(null);

  const { snap, snapRef, error, sessionRef, rendererRef } = useGameSession({
    createSession,
    containerRef,
    labelRef,
    fxRef,
    onBuildCancel: () => setTool(null),
  });
  const gameOver = snap?.gameOver ?? false;
  const saveNow = useRunPersistence(sessionRef, gameOver, online);
  const { userPaused, setUserPaused, pauseNow } = usePauseControls({ online, snapRef, toolRef, setTool, saveNow });
  const toggleFullscreen = useFullscreenPause(snapRef, pauseNow);
  useGameAudio(gameOver, userPaused || paused);

  // Menus, game over and being dead switch building off without forgetting the chosen tool.
  const dead = snap ? !snap.localAlive : false;
  const activeTool: BuildTool = userPaused || paused || gameOver || dead ? null : tool;
  // Touch pinging: only online with teammates, while this player is up or down and nothing covers the game.
  const pingEnabled = isTouch && online && !!snap && snap.scoreboard.length > 1 && !gameOver && (snap.localAlive || snap.localDowned) && !userPaused && !paused && activeTool === null;
  const pingMode = usePingMode(touch, rendererRef, sessionRef, pingEnabled);
  useBuildHotkeys({ activeTool, toolRef, setTool, snapRef, sessionRef, rendererRef, userPaused });

  // Switch between mouse/keyboard and touch control without rebuilding the renderer.
  useEffect(() => {
    sessionRef.current?.setTouchSource(isTouch ? touch : null);
    rendererRef.current?.setZoomScale(isTouch ? TOUCH_UI.zoomScale : 1);
    rendererRef.current?.setAimGuide(!isTouch);
  }, [isTouch, touch, sessionRef, rendererRef]);

  // Open menus freeze a local game, but never a LAN match: the host keeps simulating regardless.
  useEffect(() => {
    sessionRef.current?.setPaused(paused || (userPaused && !online));
  }, [paused, userPaused, online, sessionRef]);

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
      {snap?.defence && !isTouch && activeTool === null && !snap.gameOver && snap.localAlive && <BuildButton onClick={() => setTool('barricade')} />}
      {isTouch && <TouchControls input={touch} />}
      {pingEnabled && snap && <PingButton mode={pingMode} downed={snap.localDowned} />}
      {snap?.notice && <UnlockNotice text={snap.notice} />}
      {snap && !snap.localAlive && !snap.gameOver && snap.spectating && <SpectatorBanner name={snap.spectating} bleedSeconds={snap.bleedSeconds} reviveProgress={snap.reviveProgress} />}
      {snap?.localDowned && !snap.gameOver && <DownedPill bleedSeconds={snap.bleedSeconds} reviveProgress={snap.reviveProgress} />}
      {online && snap && !snap.gameOver && <ConnectionNotice net={snap.net} waitingFor={snap.waitingFor} />}
      {online && snap && !snap.gameOver && <PresenceFeed notes={snap.presence} />}
      {!gameOver && !userPaused && <GameChrome net={online && snap ? snap.net : null} onPause={pauseNow} onToggleFullscreen={toggleFullscreen} />}
      {userPaused && !gameOver && (
        <PauseMenu
          online={online}
          onResume={() => setUserPaused(false)}
          onQuit={() => {
            saveNow();
            onExit();
          }}
        />
      )}
      {/* Development builds only, and only when the page was opened with ?debug. */}
      {import.meta.env.DEV && DEV_FLAGS.debug && <PerfOverlay sessionRef={sessionRef} rendererRef={rendererRef} />}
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
