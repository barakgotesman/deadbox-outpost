import { describe, expect, it } from 'vitest';
import { RECORDS } from '../../shared/config/records';
import { insertRun, isRecordable, sortBoard, type RunRecord } from '../../shared/engine/records';

/**
 * Builds a run with sensible defaults.
 * @param over Fields to override.
 * @returns A run record.
 */
function run(over: Partial<RunRecord> = {}): RunRecord {
  return { name: 'Ana', score: 100, kills: 10, seconds: 60, wave: null, date: 1, ...over };
}

describe('insertRun', () => {
  it('puts the first run on an empty board at rank 1 as the best', () => {
    const r = insertRun('classic', [], run());
    expect(r.rank).toBe(1);
    expect(r.isBest).toBe(true);
    expect(r.board).toHaveLength(1);
  });

  it('ranks Classic runs by score', () => {
    const r = insertRun('classic', [run({ score: 500 }), run({ score: 100 })], run({ score: 300, date: 5 }));
    expect(r.rank).toBe(2);
    expect(r.isBest).toBe(false);
    expect(r.board.map((e) => e.score)).toEqual([500, 300, 100]);
  });

  it('ranks Defence by wave first, then score', () => {
    const board = [run({ wave: 5, score: 100 }), run({ wave: 3, score: 9000 })];
    const r = insertRun('defence', board, run({ wave: 5, score: 400, date: 9 }));
    expect(r.rank).toBe(1);
    expect(r.board.map((e) => e.wave)).toEqual([5, 5, 3]);
  });

  it('lets the older run keep its place on an exact tie', () => {
    const old = run({ score: 200, date: 1 });
    const r = insertRun('classic', [old], run({ score: 200, date: 2 }));
    expect(r.rank).toBe(2);
    expect(r.board[0]).toBe(old);
  });

  it('cuts the board to its limit and reports no rank for a run below it', () => {
    const full = Array.from({ length: RECORDS.maxEntries }, (_, i) => run({ score: 1000 - i, date: i }));
    const r = insertRun('classic', full, run({ score: 1, date: 99 }));
    expect(r.rank).toBeNull();
    expect(r.board).toHaveLength(RECORDS.maxEntries);
    expect(r.board.at(-1)?.score).toBe(1000 - (RECORDS.maxEntries - 1));
  });

  it('pushes the last entry off when a better run arrives on a full board', () => {
    const full = Array.from({ length: RECORDS.maxEntries }, (_, i) => run({ score: 1000 - i, date: i }));
    const r = insertRun('classic', full, run({ score: 5000, date: 99 }));
    expect(r.rank).toBe(1);
    expect(r.board).toHaveLength(RECORDS.maxEntries);
    expect(r.board.some((e) => e.score === 1000 - (RECORDS.maxEntries - 1))).toBe(false);
  });

  it('ignores a run that scored nothing and does not change the input board', () => {
    const board = [run({ score: 50 })];
    const r = insertRun('classic', board, run({ score: 0 }));
    expect(r.rank).toBeNull();
    expect(r.board).toHaveLength(1);
    expect(board).toHaveLength(1);
  });
});

describe('helpers', () => {
  it('isRecordable rejects zero, negative and non-finite scores', () => {
    expect(isRecordable(run({ score: 1 }))).toBe(true);
    expect(isRecordable(run({ score: 0 }))).toBe(false);
    expect(isRecordable(run({ score: Number.NaN }))).toBe(false);
  });

  it('sortBoard orders and trims untrusted data', () => {
    const many = Array.from({ length: RECORDS.maxEntries + 5 }, (_, i) => run({ score: i, date: i }));
    const sorted = sortBoard('classic', many);
    expect(sorted).toHaveLength(RECORDS.maxEntries);
    expect(sorted[0].score).toBe(RECORDS.maxEntries + 4);
  });
});
