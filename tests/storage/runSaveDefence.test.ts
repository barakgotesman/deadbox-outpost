import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TICK_DT } from '../../shared/config/game';
import { applyBuild } from '../../shared/engine/structures';
import { createState } from '../../shared/state/createState';
import { step } from '../../shared/state/step';
import { EMPTY_INPUT } from '../../shared/state/types';
import { clearRun, loadRun, saveRun } from '../../src/storage/runSave';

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
 * A Defence run a little way in, with one extra structure, spent money and a damaged base.
 * @returns The state.
 */
function midDefence() {
  const s = createState(11, 1, 'defence');
  applyBuild(s, s.players[0], { kind: 'place', structure: 'mgTurret', x: -1.8, z: 5.4 });
  s.base!.hp = 640;
  s.structures[0].hp = 40;
  s.structures[0].heat = 0.7;
  s.structures[0].overheated = true;
  step(s, EMPTY_INPUT, TICK_DT);
  return s;
}

describe('saving a Defence run', () => {
  it('round-trips the mode, base, structures, wave, money and turret heat', () => {
    const s = midDefence();
    saveRun(s);
    const loaded = loadRun()!.state;
    expect(loaded.mode).toBe('defence');
    expect(loaded.base).toEqual(s.base);
    expect(loaded.structures).toEqual(s.structures);
    expect(loaded.wave).toEqual(s.wave);
    expect(loaded.players[0].money).toBe(s.players[0].money);
    expect(loaded.structures[0].overheated).toBe(true);
  });

  it('keeps simulating the same way after a reload', () => {
    const a = midDefence();
    saveRun(a);
    const b = loadRun()!.state;
    for (let i = 0; i < 120; i++) {
      step(a, EMPTY_INPUT, TICK_DT);
      step(b, EMPTY_INPUT, TICK_DT);
    }
    a.events.length = 0;
    b.events.length = 0;
    // Compare structurally: a reloaded object can list its keys in a different order.
    expect(b).toEqual(a);
  });

  it('loads an old Classic save (without any Defence fields) as Classic', () => {
    const s = createState(3);
    s.tick = 5;
    saveRun(s);
    // Strip the Defence fields, as a save from before Defence existed would be.
    const raw = JSON.parse(store.get(KEY)!);
    for (const k of ['mode', 'base', 'structures', 'wave']) delete raw.state[k];
    for (const p of raw.state.players) {
      delete p.money;
      delete p.respawnTimer;
    }
    store.set(KEY, JSON.stringify(raw));
    const loaded = loadRun()!.state;
    expect(loaded.mode).toBe('classic');
    expect(loaded.base).toBeNull();
    expect(loaded.structures).toEqual([]);
    expect(loaded.players[0].money).toBe(0);
  });

  it('discards a save with an unknown structure kind', () => {
    saveRun(midDefence());
    const raw = JSON.parse(store.get(KEY)!);
    raw.state.structures[0].kind = 'laser';
    store.set(KEY, JSON.stringify(raw));
    expect(loadRun()).toBeNull();
    clearRun();
  });
});
