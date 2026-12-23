import { RECORDS } from '../config/records';
import type { GameMode } from '../state/types';

/** One finished run on a high-score board. */
export interface RunRecord {
  name: string;
  score: number;
  kills: number;
  /** Seconds survived. */
  seconds: number;
  /** Defence: the wave reached when the base fell. Null in Classic. */
  wave: number | null;
  /** When the run ended (ms since the epoch), supplied by the caller; the older run wins a tie. */
  date: number;
}

/** Where a new run landed on its board. */
export interface RankedRun {
  /** The board after inserting the run, best first, cut to `RECORDS.maxEntries`. */
  board: RunRecord[];
  /** 1-based place of the run, or null when it did not make the board. */
  rank: number | null;
  /** True when the run took first place (including the first run on an empty board). */
  isBest: boolean;
}

/**
 * Orders two runs of the same mode, best first. Classic ranks by score. Defence ranks by wave reached, then score.
 * Whatever is equal falls back to the older run, so a new run never bumps an identical earlier one.
 * @param mode Mode of the board both runs belong to.
 * @param a First run.
 * @param b Second run.
 * @returns Negative when `a` ranks above `b`, positive when below.
 */
export function compareRuns(mode: GameMode, a: RunRecord, b: RunRecord): number {
  if (mode === 'defence' && (a.wave ?? 0) !== (b.wave ?? 0)) return (b.wave ?? 0) - (a.wave ?? 0);
  if (a.score !== b.score) return b.score - a.score;
  return a.date - b.date;
}

/**
 * Whether a run is worth keeping. A run that scored nothing (quit at once, or died before a kill) is not a record.
 * @param run Finished run.
 * @returns True if it may enter a board.
 */
export function isRecordable(run: RunRecord): boolean {
  return Number.isFinite(run.score) && run.score > 0;
}

/**
 * Inserts a run into a board and reports its place. The input board is not changed.
 * @param mode Mode of the board.
 * @param board Existing entries (any order).
 * @param run The run that just ended.
 * @returns The new board, the run's rank and whether it is the new best.
 */
export function insertRun(mode: GameMode, board: readonly RunRecord[], run: RunRecord): RankedRun {
  if (!isRecordable(run)) return { board: sortBoard(mode, board), rank: null, isBest: false };
  const sorted = [...board, run].sort((a, b) => compareRuns(mode, a, b));
  // Identity, not equality: two identical runs are distinct entries and the new one (listed last) sorts after the old.
  const index = sorted.indexOf(run);
  const rank = index < RECORDS.maxEntries ? index + 1 : null;
  return { board: sorted.slice(0, RECORDS.maxEntries), rank, isBest: rank === 1 };
}

/**
 * Sorts a board best first and cuts it to the allowed size (used after loading untrusted data).
 * @param mode Mode of the board.
 * @param board Entries in any order.
 * @returns A new, ordered, size-limited array.
 */
export function sortBoard(mode: GameMode, board: readonly RunRecord[]): RunRecord[] {
  return [...board].sort((a, b) => compareRuns(mode, a, b)).slice(0, RECORDS.maxEntries);
}
