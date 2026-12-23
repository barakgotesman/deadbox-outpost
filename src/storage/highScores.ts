import { z } from 'zod';
import type { Difficulty } from '../../shared/config/difficulty';
import { RECORDS } from '../../shared/config/records';
import { insertRun, sortBoard, type RankedRun, type RunRecord } from '../../shared/engine/records';
import type { GameMode } from '../../shared/state/types';

/** localStorage key of the high-score boards. Bump `RECORDS_VERSION` when the shape changes. */
const RECORDS_KEY = 'deadbox-outpost.records';
const RECORDS_VERSION = 1;

/** Upper bound on any stored number; rejects absurd or tampered values. */
const MAX_VALUE = 1e9;

const count = z.number().finite().min(0).max(MAX_VALUE);

/** Zod schema of one stored run; mirrors `RunRecord`. */
const recordSchema = z.object({
  name: z.string().max(RECORDS.nameMaxLength),
  score: count,
  kills: count,
  seconds: count,
  wave: count.nullable(),
  date: z.number().finite(),
});

/** Zod schema of the stored file: one board per `mode:difficulty` key. */
const recordsSchema = z.object({
  version: z.literal(RECORDS_VERSION),
  boards: z.record(z.string(), z.array(recordSchema).max(RECORDS.maxEntries)),
});

type Boards = z.infer<typeof recordsSchema>['boards'];

/**
 * Key of the board for a mode and difficulty (scores of different levels are never compared).
 * @param mode Game mode.
 * @param difficulty Difficulty level.
 * @returns The board key.
 */
function boardKey(mode: GameMode, difficulty: Difficulty): string {
  return `${mode}:${difficulty}`;
}

/**
 * Reads every stored board. Missing, corrupt, tampered or outdated data gives no boards.
 * @returns The stored boards keyed by `mode:difficulty`.
 */
function loadBoards(): Boards {
  try {
    const raw = localStorage.getItem(RECORDS_KEY);
    if (!raw) return {};
    const parsed = recordsSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data.boards : {};
  } catch (e) {
    console.warn('Could not read the high scores', e);
    return {};
  }
}

/**
 * Loads one board, best run first.
 * @param mode Game mode.
 * @param difficulty Difficulty level.
 * @returns Up to `RECORDS.maxEntries` runs; empty when there are none.
 */
export function loadBoard(mode: GameMode, difficulty: Difficulty): RunRecord[] {
  return sortBoard(mode, loadBoards()[boardKey(mode, difficulty)] ?? []);
}

/**
 * Adds a finished run to its board and saves it. Failures (private mode, quota) are logged, not thrown; the
 * returned rank is still correct for this session so the game-over screen can show it.
 * @param mode Game mode of the run.
 * @param difficulty Difficulty level of the run.
 * @param run The finished run (the caller supplies the date).
 * @returns The board after inserting the run, with its rank.
 */
export function saveRun(mode: GameMode, difficulty: Difficulty, run: RunRecord): RankedRun {
  const boards = loadBoards();
  const key = boardKey(mode, difficulty);
  const ranked = insertRun(mode, boards[key] ?? [], { ...run, name: run.name.slice(0, RECORDS.nameMaxLength) });
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify({ version: RECORDS_VERSION, boards: { ...boards, [key]: ranked.board } }));
  } catch (e) {
    console.warn('Could not save the high scores', e);
  }
  return ranked;
}
