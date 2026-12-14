import { z } from 'zod';
import { AUDIO } from '../../shared/config/audio';

/** localStorage key of the audio settings. Bump `AUDIO_SETTINGS_VERSION` when the shape changes. */
const AUDIO_KEY = 'deadbox-outpost.audio';
const AUDIO_SETTINGS_VERSION = 1;

const audioSchema = z.object({
  version: z.literal(AUDIO_SETTINGS_VERSION),
  sfx: z.number().min(0).max(1),
  music: z.number().min(0).max(1),
  muted: z.boolean(),
});

/** Player-chosen audio levels. */
export interface AudioSettings {
  /** Sound effects volume 0..1. */
  sfx: number;
  /** Music volume 0..1. */
  music: number;
  /** Everything silent, without losing the volume levels. */
  muted: boolean;
}

/**
 * Loads the saved audio settings. Missing, corrupt or unreadable data gives the defaults.
 * @returns The saved settings, or the defaults.
 */
export function loadAudioSettings(): AudioSettings {
  try {
    const raw = localStorage.getItem(AUDIO_KEY);
    if (!raw) return { ...AUDIO.defaults };
    const parsed = audioSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return { ...AUDIO.defaults };
    const { sfx, music, muted } = parsed.data;
    return { sfx, music, muted };
  } catch (e) {
    console.warn('Could not read the audio settings', e);
    return { ...AUDIO.defaults };
  }
}

/**
 * Remembers the audio settings. Failures (private mode, quota) are logged, not thrown.
 * @param settings Settings to keep.
 */
export function saveAudioSettings(settings: AudioSettings): void {
  try {
    localStorage.setItem(AUDIO_KEY, JSON.stringify({ version: AUDIO_SETTINGS_VERSION, ...settings }));
  } catch (e) {
    console.warn('Could not save the audio settings', e);
  }
}
