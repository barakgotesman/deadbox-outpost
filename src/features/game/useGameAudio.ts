import { useEffect } from 'react';
import { audio } from '../../services/audio/audioEngine';

/**
 * Music policy for a match: battle music while it is on, silence at game over (the sting plays), and
 * quieter music while a menu is open so the player can hear the sliders and the pause feels paused.
 * @param matchOver True once the match is over.
 * @param menuOpen True while the pause menu or the rotate prompt covers the game.
 */
export function useGameAudio(matchOver: boolean, menuOpen: boolean): void {
  useEffect(() => {
    if (matchOver) audio.stopMusic();
    else audio.playMusic('battle');
  }, [matchOver]);

  // Leaving the game starts the next one calm, with an open filter and no heartbeat.
  useEffect(() => () => audio.resetAdaptive(), []);

  useEffect(() => {
    audio.setDucked(menuOpen);
    return () => audio.setDucked(false);
  }, [menuOpen]);
}
