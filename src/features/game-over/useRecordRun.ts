import { useEffect, useRef, useState } from 'react';
import { isRecordable, type RankedRun } from '../../../shared/engine/records';
import type { HudSnapshot } from '../../game/session/types';
import { loadBoard, saveRun } from '../../storage/highScores';
import { loadPlayerName } from '../../storage/profile';
import { runFromSnapshot } from './runRecord';

/** What the game-over screen needs to show a run's place. */
export interface RunResult extends RankedRun {
  /** True when the run scored and so went on a board. */
  recorded: boolean;
}

/**
 * Puts a finished single-player run on its high-score board, once. Online matches are never recorded because
 * their difficulty scales with the player count. The game-over screen mounts once per finished run, so the
 * guard also covers React StrictMode running the effect twice.
 * @param snap Final snapshot of the run.
 * @param online True in an online match.
 * @returns The run's place and board, or null while saving or online.
 */
export function useRecordRun(snap: HudSnapshot, online: boolean): RunResult | null {
  const [result, setResult] = useState<RunResult | null>(null);
  const done = useRef(false);

  useEffect(() => {
    if (online || done.current) return;
    done.current = true;
    const entry = runFromSnapshot(snap, loadPlayerName(), Date.now());
    const recorded = isRecordable(entry);
    const ranked = recorded ? saveRun(snap.mode, snap.difficulty, entry) : { board: loadBoard(snap.mode, snap.difficulty), rank: null, isBest: false };
    setResult({ ...ranked, recorded });
  }, [snap, online]);

  return result;
}
