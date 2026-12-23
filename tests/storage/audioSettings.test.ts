import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AUDIO } from '../../shared/config/audio';
import { loadAudioSettings, saveAudioSettings } from '../../src/storage/audioSettings';

const KEY = 'deadbox-outpost.audio';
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

describe('audio settings', () => {
  it('gives the defaults when nothing is saved', () => {
    expect(loadAudioSettings()).toEqual(AUDIO.defaults);
  });

  it('round-trips saved settings', () => {
    saveAudioSettings({ sfx: 0.2, music: 0.9, muted: true, lowHealthFx: false });
    expect(loadAudioSettings()).toEqual({ sfx: 0.2, music: 0.9, muted: true, lowHealthFx: false });
  });

  it('keeps the low-health effects on for saves made before the setting existed', () => {
    store.set(KEY, JSON.stringify({ version: 1, sfx: 0.3, music: 0.4, muted: false }));
    expect(loadAudioSettings()).toEqual({ sfx: 0.3, music: 0.4, muted: false, lowHealthFx: true });
  });

  it('falls back to defaults for corrupt, out-of-range or wrong-version data', () => {
    store.set(KEY, '{not json');
    expect(loadAudioSettings()).toEqual(AUDIO.defaults);
    store.set(KEY, JSON.stringify({ version: 1, sfx: 5, music: 0.5, muted: false }));
    expect(loadAudioSettings()).toEqual(AUDIO.defaults);
    store.set(KEY, JSON.stringify({ version: 99, sfx: 0.5, music: 0.5, muted: false }));
    expect(loadAudioSettings()).toEqual(AUDIO.defaults);
  });
});
