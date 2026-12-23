import { useMemo } from 'react';
import type { Difficulty } from '../../../shared/config/difficulty';
import type { RunRecord } from '../../../shared/engine/records';
import type { GameMode } from '../../../shared/state/types';
import { loadBoard } from '../../storage/highScores';

/**
 * The player's best saved run for a mode and difficulty.
 * @param mode Game mode.
 * @param difficulty Difficulty level.
 * @returns The top entry of that board, or null when nothing was recorded yet.
 */
export function useBestRun(mode: GameMode, difficulty: Difficulty): RunRecord | null {
  return useMemo(() => loadBoard(mode, difficulty)[0] ?? null, [mode, difficulty]);
}

/**
 * One line for the menu describing a best run.
 * @param mode Game mode of the board.
 * @param best The top entry, or null.
 * @returns For example `Best: 12430 (wave 7)`, or a prompt to set one.
 */
export function bestRunText(mode: GameMode, best: RunRecord | null): string {
  if (!best) return 'No best yet. Set one.';
  return mode === 'defence' && best.wave !== null ? `Best: wave ${best.wave}, ${best.score} points` : `Best: ${best.score} points`;
}
