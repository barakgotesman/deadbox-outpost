import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearRun, loadRun, saveRun } from '../../src/storage/runSave';
import { createState } from '../../shared/state/createState';
import type { GameState } from '../../shared/state/types';

/** Key the module saves under (kept in sync with `SAVE_KEY` in runSave.ts). */
const KEY = 'deadbox-outpost.run';

/** In-memory stand-in for localStorage, since the tests run in Node. */
const store = new Map<string, string>();

/**
 * Builds a state that looks mid-run (saving skips runs that have not started).
 * @param seed RNG seed.
 */
function midRun(seed = 7): GameState {
  const s = createState(seed);
  s.tick = 120;
  s.time = 2;
  s.players[0].score = 1500;
  s.zombies.push({ id: 3, kind: 'heavy', x: 5, z: -2, prevX: 5, prevZ: -2, hp: 9, speed: 1.2, attackCooldown: 0.3, blinkTimer: 0, telegraph: 0, shootTimer: 0, lastHitBy: 0 });
  return s;
}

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

describe('run save', () => {
  it('round-trips a run', () => {
    const s = midRun();
    saveRun(s);
    const loaded = loadRun();
    expect(loaded).not.toBeNull();
    expect(loaded?.state.players[0].score).toBe(1500);
    expect(loaded?.state.zombies).toEqual(s.zombies);
    expect(loaded?.state.rng).toEqual(s.rng);
    expect(loaded?.state.events).toEqual([]);
  });

  it('returns null when nothing is saved', () => {
    expect(loadRun()).toBeNull();
  });

  it('does not save a finished run or one that has not started', () => {
    saveRun(createState(1));
    const over = midRun();
    over.gameOver = true;
    saveRun(over);
    expect(store.has(KEY)).toBe(false);
  });

  it('discards corrupt JSON', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    store.set(KEY, '{not json');
    expect(loadRun()).toBeNull();
    expect(store.has(KEY)).toBe(false);
  });

  it('discards tampered data and wrong versions', () => {
    saveRun(midRun());
    const saved = JSON.parse(store.get(KEY) ?? '{}') as { version: number; state: { players: Record<string, unknown>[] } };

    const tampered = structuredClone(saved);
    tampered.state.players[0].score = 'lots';
    store.set(KEY, JSON.stringify(tampered));
    expect(loadRun()).toBeNull();

    saveRun(midRun());
    store.set(KEY, JSON.stringify({ ...saved, version: 99 }));
    expect(loadRun()).toBeNull();
  });

  it('rejects unknown enemy kinds, non-finite numbers and oversized crowds', () => {
    const base = midRun();
    const save = (mutate: (s: GameState) => void): void => {
      const s = structuredClone(base);
      mutate(s);
      store.set(KEY, JSON.stringify({ version: 1, savedAt: 1, state: s }));
    };
    save((s) => {
      (s.zombies[0] as { kind: string }).kind = 'dragon';
    });
    expect(loadRun()).toBeNull();

    // JSON turns NaN into null, which the schema must reject too.
    save((s) => {
      s.players[0].hp = Number.NaN;
    });
    expect(loadRun()).toBeNull();

    save((s) => {
      s.zombies = Array.from({ length: 401 }, (_, i) => ({ ...base.zombies[0], id: i }));
    });
    expect(loadRun()).toBeNull();
  });

  it('clearRun removes the save', () => {
    saveRun(midRun());
    clearRun();
    expect(loadRun()).toBeNull();
  });

  it('survives a storage that throws', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    });
    expect(() => saveRun(midRun())).not.toThrow();
    expect(loadRun()).toBeNull();
    expect(() => clearRun()).not.toThrow();
  });
});
