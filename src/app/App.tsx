import { useState } from 'react';
import { clearRun, loadRun, type SavedRun } from '../storage/runSave';
import { GameScreen } from '../features/game/GameScreen';
import { StartScreen } from '../features/menu/StartScreen';
import { OnlineFlow } from '../features/online/OnlineFlow';
import { RotatePrompt } from '../features/touch/RotatePrompt';
import { LocalSession } from '../game/session/LocalSession';
import { useDeviceMode } from '../hooks/useDeviceMode';

/** Top-level screens. */
type Screen = 'menu' | 'playing' | 'online-host' | 'online-join';

/**
 * Composition root: routes between the start screen, a local game and the LAN flow, and forces
 * landscape on touch devices by covering everything (and pausing the game) while the screen is in portrait.
 */
export function App() {
  // The launcher opens `/?room=host` so the host lands directly on the Open room screen.
  const [screen, setScreen] = useState<Screen>(() => (new URLSearchParams(window.location.search).get('room') === 'host' ? 'online-host' : 'menu'));
  const [resume, setResume] = useState(false);
  const [save, setSave] = useState<SavedRun | null>(() => loadRun());
  const { isTouch, isPortrait } = useDeviceMode();
  const blocked = isTouch && isPortrait;

  /** Back to the menu, re-reading the save (a quit saves first, so Continue shows up). */
  const toMenu = (): void => {
    setSave(loadRun());
    setScreen('menu');
  };

  return (
    <>
      {screen === 'menu' && (
        <StartScreen
          save={save}
          onPlay={() => {
            // Starting over replaces the saved run.
            clearRun();
            setSave(null);
            setResume(false);
            setScreen('playing');
          }}
          onContinue={() => {
            setResume(true);
            setScreen('playing');
          }}
          onOpenRoom={() => setScreen('online-host')}
          onJoinRoom={() => setScreen('online-join')}
        />
      )}
      {screen === 'playing' && (
        <GameScreen
          // Saved data is validated by loadRun; null (none or invalid) falls back to a fresh run.
          createSession={(renderer) => new LocalSession(renderer, undefined, resume ? (loadRun()?.state ?? null) : null)}
          onExit={toMenu}
          paused={blocked}
        />
      )}
      {(screen === 'online-host' || screen === 'online-join') && (
        <OnlineFlow mode={screen === 'online-host' ? 'host' : 'join'} onExit={toMenu} paused={blocked} />
      )}
      {/* Menus, lobby and forms work in portrait; only the game itself needs landscape. */}
      {blocked && screen === 'playing' && <RotatePrompt />}
    </>
  );
}
