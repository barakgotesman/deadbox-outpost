import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RECORDS } from '../../shared/config/records';
import type { RunRecord } from '../../shared/engine/records';
import { loadBoard, saveRun } from '../../src/storage/highScores';

const KEY = 'deadbox-outpost.records';
const store = new Map<string, string>();

beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/**
 * Builds a run with sensible defaults.
 * @param over Fields to override.
 * @returns A run record.
 */
function run(over: Partial<RunRecord> = {}): RunRecord {
  return { name: 'Ana', score: 100, kills: 10, seconds: 60, wave: null, date: 1, ...over };
}

describe('high scores storage', () => {
  it('starts empty', () => {
    expect(loadBoard('classic', 'intermediate')).toEqual([]);
  });

  it('keeps a saved run and loads it back best first', () => {
    saveRun('classic', 'expert', run({ score: 100 }));
    saveRun('classic', 'expert', run({ score: 900, date: 2 }));
    expect(loadBoard('classic', 'expert').map((r) => r.score)).toEqual([900, 100]);
  });

  it('keeps a separate board per mode and difficulty', () => {
    saveRun('classic', 'expert', run({ score: 100 }));
    saveRun('defence', 'expert', run({ score: 200, wave: 4 }));
    saveRun('classic', 'beginner', run({ score: 300 }));
    expect(loadBoard('classic', 'expert')).toHaveLength(1);
    expect(loadBoard('defence', 'expert')[0].wave).toBe(4);
    expect(loadBoard('classic', 'beginner')[0].score).toBe(300);
    expect(loadBoard('defence', 'nightmare')).toEqual([]);
  });

  it('never keeps more than the board limit', () => {
    for (let i = 1; i <= RECORDS.maxEntries + 3; i++) saveRun('classic', 'intermediate', run({ score: i, date: i }));
    expect(loadBoard('classic', 'intermediate')).toHaveLength(RECORDS.maxEntries);
  });

  it('cuts a long name', () => {
    saveRun('classic', 'intermediate', run({ name: 'x'.repeat(100) }));
    expect(loadBoard('classic', 'intermediate')[0].name).toHaveLength(RECORDS.nameMaxLength);
  });

  it('does not store a run that scored nothing', () => {
    expect(saveRun('classic', 'intermediate', run({ score: 0 })).rank).toBeNull();
    expect(loadBoard('classic', 'intermediate')).toEqual([]);
  });

  it('ignores corrupt, tampered or outdated data', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    store.set(KEY, '{nope');
    expect(loadBoard('classic', 'intermediate')).toEqual([]);
    store.set(KEY, JSON.stringify({ version: 99, boards: {} }));
    expect(loadBoard('classic', 'intermediate')).toEqual([]);
    store.set(KEY, JSON.stringify({ version: 1, boards: { 'classic:intermediate': [{ ...run(), score: -5 }] } }));
    expect(loadBoard('classic', 'intermediate')).toEqual([]);
  });

  it('still reports the rank when storage refuses the write', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    });
    expect(saveRun('classic', 'intermediate', run()).rank).toBe(1);
  });
});
