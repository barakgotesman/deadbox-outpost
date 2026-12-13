import { useState } from 'react';
import { GameScreen } from '../features/game/GameScreen';
import { StartScreen } from '../features/menu/StartScreen';

/** Top-level screens of the POC. */
type Screen = 'menu' | 'playing';

/** Composition root: routes between the start screen and the game. */
export function App() {
  const [screen, setScreen] = useState<Screen>('menu');

  return screen === 'menu' ? (
    <StartScreen onPlay={() => setScreen('playing')} />
  ) : (
    <GameScreen onExit={() => setScreen('menu')} />
  );
}
