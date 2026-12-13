import { useState } from 'react';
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
  const { isTouch, isPortrait } = useDeviceMode();
  const blocked = isTouch && isPortrait;

  return (
    <>
      {screen === 'menu' ? (
        <StartScreen onPlay={() => setScreen('playing')} />
      ) : (
        <GameScreen onExit={() => setScreen('menu')} paused={blocked} />
      )}
      {blocked && <RotatePrompt />}
    </>
  );
}
