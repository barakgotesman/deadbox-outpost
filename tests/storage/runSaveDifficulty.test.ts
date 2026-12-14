import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createState } from '../../shared/state/createState';
import { loadRun, saveRun } from '../../src/storage/runSave';

const KEY = 'deadbox-outpost.run';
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
 * A started run on the Nightmare level, so it is worth saving.
 * @returns The state.
 */
function nightmareRun() {
  const s = createState(4, 1, 'defence', 'nightmare');
  s.tick = 5;
  return s;
}

describe('saving the difficulty', () => {
  it('round-trips the level together with the house it shaped', () => {
    const s = nightmareRun();
    saveRun(s);
    const loaded = loadRun()!.state;
    expect(loaded.difficulty).toBe('nightmare');
    expect(loaded.base).toEqual(s.base);
  });

  it('loads a save from before the levels existed as Intermediate', () => {
    saveRun(nightmareRun());
    const raw = JSON.parse(store.get(KEY)!);
    delete raw.state.difficulty;
    store.set(KEY, JSON.stringify(raw));
    expect(loadRun()!.state.difficulty).toBe('intermediate');
  });

  it('discards a save with an unknown level', () => {
    saveRun(nightmareRun());
    const raw = JSON.parse(store.get(KEY)!);
    raw.state.difficulty = 'impossible';
    store.set(KEY, JSON.stringify(raw));
    expect(loadRun()).toBeNull();
  });
});
