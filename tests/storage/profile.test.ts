import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NET } from '../../shared/config/net';
import { loadPlayerName, savePlayerName } from '../../src/storage/profile';

const KEY = 'deadbox-outpost.profile';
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

describe('player profile', () => {
  it('remembers a trimmed name', () => {
    savePlayerName('  Ana  ');
    expect(loadPlayerName()).toBe('Ana');
  });

  it('cuts names to the allowed length', () => {
    savePlayerName('x'.repeat(100));
    expect(loadPlayerName()).toHaveLength(NET.nameMaxLength);
  });

  it('returns an empty name when nothing is saved', () => {
    expect(loadPlayerName()).toBe('');
  });

  it('ignores corrupt, tampered or outdated data', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    store.set(KEY, '{nope');
    expect(loadPlayerName()).toBe('');
    store.set(KEY, JSON.stringify({ version: 1, name: 42 }));
    expect(loadPlayerName()).toBe('');
    store.set(KEY, JSON.stringify({ version: 7, name: 'Ana' }));
    expect(loadPlayerName()).toBe('');
    store.set(KEY, JSON.stringify({ version: 1, name: 'x'.repeat(500) }));
    expect(loadPlayerName()).toBe('');
  });

  it('survives storage that throws', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
    });
    expect(loadPlayerName()).toBe('');
    expect(() => savePlayerName('Ana')).not.toThrow();
  });
});
