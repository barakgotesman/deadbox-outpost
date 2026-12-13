import { useState } from 'react';
import { clearRun, loadRun, type SavedRun } from '../storage/runSave';
import { GameScreen } from '../features/game/GameScreen';
import { StartScreen } from '../features/menu/StartScreen';
import { RotatePrompt } from '../features/touch/RotatePrompt';
import { useDeviceMode } from '../hooks/useDeviceMode';

/** Top-level screens of the POC. */
type Screen = 'menu' | 'playing';

/**
 * Composition root: routes between the start screen and the game, and forces landscape on touch
 * devices by covering everything (and pausing the game) while the screen is in portrait.
 */
export function App() {
  const [screen, setScreen] = useState<Screen>('menu');
  const [resume, setResume] = useState(false);
  const [save, setSave] = useState<SavedRun | null>(() => loadRun());
  const { isTouch, isPortrait } = useDeviceMode();
  const blocked = isTouch && isPortrait;

  return (
    <>
      {screen === 'menu' ? (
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
        />
      ) : (
        <GameScreen
          resume={resume}
          onExit={() => {
            // GameScreen saves before exiting, so re-read to show Continue on the menu.
            setSave(loadRun());
            setScreen('menu');
          }}
          paused={blocked}
        />
      )}
      {blocked && <RotatePrompt />}
    </>
  );
}
