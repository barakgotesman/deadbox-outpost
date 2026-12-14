import { Howl, Howler } from 'howler';
import { AUDIO, SFX, type MusicId, type SfxId } from '../../../shared/config/audio';
import type { GameEvent } from '../../../shared/state/types';
import { loadAudioSettings, saveAudioSettings, type AudioSettings } from '../../storage/audioSettings';
import { offCooldown, planSound, type Listener, type SoundCue } from './soundPlan';

/** Every sound id, used to preload all effects at once. */
const SFX_IDS = Object.keys(SFX) as SfxId[];

/**
 * Plays the game's sound effects and music through Howler. A single instance (`audio`) is shared by the
 * UI and the sessions: sessions feed it gameplay events, the UI reads and changes the volume settings.
 * It never touches game state; positions arrive as plain numbers.
 */
export class AudioEngine {
  private settings: AudioSettings = loadAudioSettings();
  private readonly listeners = new Set<() => void>();
  private sfx: Partial<Record<SfxId, Howl>> = {};
  private music: Partial<Record<MusicId, Howl>> = {};
  private loaded = false;
  private voices = 0;
  private readonly lastPlayed = new Map<SfxId, number>();
  private currentMusic: MusicId | null = null;
  private ducked = false;
  private visibilityBound = false;

  /**
   * Creates the Howl objects on first use, so merely importing this module costs nothing and the
   * browser's autoplay policy is only touched once something actually plays.
   */
  private ensureLoaded(): void {
    if (this.loaded) return;
    this.loaded = true;
    const base = `${import.meta.env.BASE_URL}audio/`;
    for (const id of SFX_IDS) this.sfx[id] = new Howl({ src: [`${base}${id}.wav`], preload: true });
    for (const id of ['menu', 'battle'] as const) {
      this.music[id] = new Howl({ src: [`${base}music_${id}.wav`], loop: true, volume: 0, preload: true });
    }
    Howler.mute(this.settings.muted);
    if (!this.visibilityBound) {
      this.visibilityBound = true;
      // Silence everything while the tab is hidden; a backgrounded game should not keep shooting.
      document.addEventListener('visibilitychange', this.onVisibility);
    }
  }

  /** Mutes while the tab is hidden and restores the player's choice when it is shown again. */
  private readonly onVisibility = (): void => {
    Howler.mute(document.hidden || this.settings.muted);
  };

  /**
   * Current settings; the same object is returned until they change (safe for `useSyncExternalStore`).
   * @returns Volume levels and mute flag.
   */
  getSettings = (): AudioSettings => this.settings;

  /**
   * Subscribes to settings changes.
   * @param cb Called after every change.
   * @returns Unsubscribe function.
   */
  subscribe = (cb: () => void): (() => void) => {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  };

  /**
   * Changes the volume settings, applies them to the music now and saves them.
   * @param patch Fields to change.
   */
  setSettings(patch: Partial<AudioSettings>): void {
    this.settings = { ...this.settings, ...patch };
    saveAudioSettings(this.settings);
    if (this.loaded) {
      Howler.mute(document.hidden || this.settings.muted);
      this.applyMusicVolume();
    }
    for (const cb of this.listeners) cb();
  }

  /**
   * Plays a music track on loop, fading out whatever was playing. Does nothing if it is already playing.
   * Before the first click the browser blocks audio; Howler queues the start until it is allowed.
   * @param id Track to play.
   */
  playMusic(id: MusicId): void {
    this.ensureLoaded();
    if (this.currentMusic === id) return;
    const prevId = this.currentMusic;
    this.currentMusic = id;
    if (prevId) this.fadeOutThenStop(prevId);
    const next = this.music[id];
    if (!next) return;
    if (!next.playing()) next.play();
    next.fade(next.volume(), this.musicTarget(), AUDIO.musicFadeMs);
  }

  /**
   * Fades the music out and stops it.
   */
  stopMusic(): void {
    const prevId = this.currentMusic;
    this.currentMusic = null;
    if (prevId) this.fadeOutThenStop(prevId);
  }

  /**
   * Fades a track to silence, then stops it unless it was selected again in the meantime.
   * @param id Track to retire.
   */
  private fadeOutThenStop(id: MusicId): void {
    const howl = this.music[id];
    if (!howl) return;
    howl.fade(howl.volume(), 0, AUDIO.musicFadeMs);
    window.setTimeout(() => {
      if (this.currentMusic !== id) howl.stop();
    }, AUDIO.musicFadeMs + 50);
  }

  /**
   * Lowers the music while a menu is open over the game, and restores it after.
   * @param ducked True to lower.
   */
  setDucked(ducked: boolean): void {
    if (this.ducked === ducked) return;
    this.ducked = ducked;
    this.applyMusicVolume();
  }

  /**
   * Music level the current settings call for.
   * @returns Gain 0..1.
   */
  private musicTarget(): number {
    return this.settings.music * AUDIO.musicBaseVolume * (this.ducked ? AUDIO.musicDuckScale : 1);
  }

  /** Moves the playing track to the current music level. */
  private applyMusicVolume(): void {
    const cur = this.currentMusic ? this.music[this.currentMusic] : undefined;
    if (cur) cur.fade(cur.volume(), this.musicTarget(), 250);
  }

  /**
   * Plays the sounds for a frame's worth of gameplay events.
   * @param events Events since the last frame.
   * @param listener Local player's position, or null if unknown.
   * @param localId This client's player id.
   */
  handleEvents(events: readonly GameEvent[], listener: Listener | null, localId: number): void {
    if (events.length === 0 || this.settings.muted || this.settings.sfx <= 0) return;
    this.ensureLoaded();
    const now = performance.now();
    for (const e of events) {
      const cue = planSound(e, listener, localId);
      if (cue) this.playCue(cue, now);
    }
  }

  /**
   * Starts one sound unless its cooldown or the global voice cap says no.
   * @param cue Sound, gain and pan.
   * @param now Current time in ms.
   */
  private playCue(cue: SoundCue, now: number): void {
    const howl = this.sfx[cue.id];
    if (!howl || this.voices >= AUDIO.maxVoices || !offCooldown(cue.id, now, this.lastPlayed.get(cue.id))) return;
    this.lastPlayed.set(cue.id, now);
    const def = SFX[cue.id];
    const sid = howl.play();
    howl.volume(Math.min(1, def.volume * cue.gain * this.settings.sfx), sid);
    if (def.pitchJitter > 0) howl.rate(1 + (Math.random() * 2 - 1) * def.pitchJitter, sid);
    // Stereo panning needs Web Audio; the HTML5 fallback would only log warnings.
    if (Howler.usingWebAudio && cue.pan !== 0) howl.stereo(cue.pan, sid);
    this.voices++;
    howl.once('end', () => void (this.voices = Math.max(0, this.voices - 1)), sid);
  }
}

/** The shared audio engine. */
export const audio = new AudioEngine();
