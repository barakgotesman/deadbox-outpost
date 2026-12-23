import { Howl, Howler } from 'howler';
import { AUDIO, SFX, type MusicId, type SfxId } from '../../../shared/config/audio';
import type { GameEvent } from '../../../shared/state/types';
import { loadAudioSettings, saveAudioSettings, type AudioSettings } from '../../storage/audioSettings';
import { dangerLevel, heartbeatState, IntensitySmoother, layerGains, muffleCutoff, QUIET_INPUT, type AdaptiveInput } from './adaptiveAudio';
import { offCooldown, planSound, type Listener, type SoundCue } from './soundPlan';

/** Every sound id, used to preload all effects at once. */
const SFX_IDS = Object.keys(SFX) as SfxId[];

/** The files that make up each music track, in layer order. Battle music is three layers played in sync. */
const MUSIC_FILES: Readonly<Record<MusicId, readonly string[]>> = {
  menu: ['music_menu'],
  battle: ['music_battle_calm', 'music_battle_pulse', 'music_battle_peak'],
};

/**
 * Plays the game's sound effects and music through Howler. A single instance (`audio`) is shared by the
 * UI and the sessions: sessions feed it gameplay events, the UI reads and changes the volume settings.
 * It never touches game state; positions arrive as plain numbers.
 */
export class AudioEngine {
  private settings: AudioSettings = loadAudioSettings();
  private readonly listeners = new Set<() => void>();
  private sfx: Partial<Record<SfxId, Howl>> = {};
  /** One Howl per layer of each track. */
  private music: Partial<Record<MusicId, Howl[]>> = {};
  private loaded = false;
  private voices = 0;
  private readonly lastPlayed = new Map<SfxId, number>();
  private currentMusic: MusicId | null = null;
  private ducked = false;
  private visibilityBound = false;

  /** Smooths the crowd intensity that picks how many battle layers are heard. */
  private readonly intensity = new IntensitySmoother();
  /** Gain of each battle layer last written to Howler. */
  private appliedGains: number[] = [1, 0, 0];
  /** Time (ms) until which a music fade is running; layer volumes are not written during it or they would cancel it. */
  private musicFadeUntil = 0;
  /** Looping heartbeat, started while the player's health is low. */
  private heartbeat: Howl | null = null;
  private heartbeatOn = false;
  private heartbeatGain = 0;
  private heartbeatRate = 1;
  /** Low-pass filter in front of the speakers, created the first time the mix needs muffling. */
  private filter: BiquadFilterNode | null = null;
  private cutoff: number = AUDIO.lowHealth.cutoffOpen;
  /** Time (ms) until which a big hit keeps the mix muffled. */
  private hitMuffleUntil = 0;

  /**
   * Creates the Howl objects on first use, so merely importing this module costs nothing and the
   * browser's autoplay policy is only touched once something actually plays.
   */
  private ensureLoaded(): void {
    if (this.loaded) return;
    this.loaded = true;
    const base = `${import.meta.env.BASE_URL}audio/`;
    for (const id of SFX_IDS) this.sfx[id] = new Howl({ src: [`${base}${id}.wav`], preload: true });
    for (const id of Object.keys(MUSIC_FILES) as MusicId[]) {
      this.music[id] = MUSIC_FILES[id].map((file) => new Howl({ src: [`${base}${file}.wav`], loop: true, volume: 0, preload: true }));
    }
    this.heartbeat = new Howl({ src: [`${base}heartbeat.wav`], loop: true, volume: 0, preload: true });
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
      // Turning the low-health effects off (or muting) must open the filter and stop the heartbeat at once.
      if (!this.settings.lowHealthFx || this.settings.muted) this.applyLowHealth(1);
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
    const layers = this.music[id];
    if (!layers) return;
    // Every battle starts calm, whatever the last one ended on.
    this.intensity.reset();
    this.appliedGains = [1, 0, 0];
    // Start every layer in the same tick so they stay in step.
    for (const howl of layers) if (!howl.playing()) howl.play();
    this.musicFadeUntil = performance.now() + AUDIO.musicFadeMs;
    layers.forEach((howl, i) => howl.fade(howl.volume(), this.layerVolume(i), AUDIO.musicFadeMs));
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
   * Fades every layer of a track to silence, then stops them unless it was selected again in the meantime.
   * @param id Track to retire.
   */
  private fadeOutThenStop(id: MusicId): void {
    const layers = this.music[id];
    if (!layers) return;
    for (const howl of layers) howl.fade(howl.volume(), 0, AUDIO.musicFadeMs);
    window.setTimeout(() => {
      if (this.currentMusic !== id) for (const howl of layers) howl.stop();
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

  /**
   * Volume of one layer of the current track: the music level times the layer's share (battle only).
   * @param index Layer index.
   * @returns Gain 0..1.
   */
  private layerVolume(index: number): number {
    return this.musicTarget() * (this.currentMusic === 'battle' ? (this.appliedGains[index] ?? 1) : 1);
  }

  /** Moves every layer of the playing track to the current music level. */
  private applyMusicVolume(): void {
    const layers = this.currentMusic ? this.music[this.currentMusic] : undefined;
    if (!layers) return;
    this.musicFadeUntil = performance.now() + 250;
    layers.forEach((howl, i) => howl.fade(howl.volume(), this.layerVolume(i), 250));
  }

  /**
   * Lets the sound follow the fight, once per frame: more battle layers as more enemies close in, and the
   * low-health heartbeat and muffle as the player's health falls.
   * @param input Crowd intensity and the local player's health.
   * @param dt Seconds since the last frame.
   */
  updateAdaptive(input: AdaptiveInput, dt: number): void {
    if (!this.loaded) return;
    const intensity = this.intensity.update(input.intensity, dt);
    if (this.currentMusic === 'battle') this.applyLayerGains(layerGains(intensity));
    this.applyLowHealth(input.healthFraction);
  }

  /**
   * Writes battle layer volumes when they have changed enough to matter (and no fade is running).
   * @param gains Share of each layer, 0..1.
   */
  private applyLayerGains(gains: readonly number[]): void {
    if (performance.now() < this.musicFadeUntil) return;
    const layers = this.music.battle;
    if (!layers) return;
    const changed = gains.some((g, i) => Math.abs(g - (this.appliedGains[i] ?? 0)) >= AUDIO.adaptive.minStep);
    if (!changed) return;
    this.appliedGains = [...gains];
    layers.forEach((howl, i) => howl.volume(this.layerVolume(i)));
  }

  /**
   * Starts a fresh battle: calm music, no heartbeat, an open filter. Called when the game screen closes.
   */
  resetAdaptive(): void {
    this.intensity.reset();
    this.appliedGains = [1, 0, 0];
    this.hitMuffleUntil = 0;
    if (this.loaded) this.updateAdaptive(QUIET_INPUT, 0);
  }

  /**
   * Applies the heartbeat and the muffle for the player's health, and keeps a big hit muffled for a moment.
   * @param healthFraction Local player's health 0..1.
   */
  private applyLowHealth(healthFraction: number): void {
    const enabled = this.settings.lowHealthFx && !this.settings.muted;
    const danger = enabled ? dangerLevel(healthFraction) : 0;
    const hit = enabled && performance.now() < this.hitMuffleUntil;
    const target = hit ? Math.min(muffleCutoff(danger), AUDIO.lowHealth.hitCutoff) : muffleCutoff(danger);
    this.setCutoff(target, hit ? AUDIO.lowHealth.hitFollowSeconds : AUDIO.lowHealth.followSeconds);
    this.setHeartbeat(danger);
  }

  /**
   * Moves the low-pass filter to a cutoff, creating it the first time the mix needs muffling.
   * Needs Web Audio; without it the mix is simply never muffled.
   * @param cutoff Target cutoff in Hz.
   * @param seconds Time constant of the move.
   */
  private setCutoff(cutoff: number, seconds: number): void {
    // Ignore changes of less than about 3% so the filter is not touched every frame.
    if (Math.abs(Math.log(cutoff / this.cutoff)) < 0.03) return;
    if (!this.filter) {
      if (cutoff >= AUDIO.lowHealth.cutoffOpen) return;
      this.filter = this.createFilter();
      if (!this.filter) return;
    }
    this.cutoff = cutoff;
    this.filter.frequency.setTargetAtTime(cutoff, Howler.ctx.currentTime, seconds);
  }

  /**
   * Puts a low-pass filter between Howler's master gain and the speakers.
   * @returns The filter, or null when Web Audio is not in use or the graph could not be changed.
   */
  private createFilter(): BiquadFilterNode | null {
    if (!Howler.usingWebAudio || !Howler.ctx || !Howler.masterGain) return null;
    try {
      const filter = Howler.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = 0.7;
      filter.frequency.value = AUDIO.lowHealth.cutoffOpen;
      Howler.masterGain.disconnect();
      Howler.masterGain.connect(filter);
      filter.connect(Howler.ctx.destination);
      return filter;
    } catch (e) {
      console.warn('Could not create the audio filter', e);
      return null;
    }
  }

  /**
   * Starts, adjusts or fades out the looping heartbeat.
   * @param danger Danger 0..1 (0 = silent).
   */
  private setHeartbeat(danger: number): void {
    const hb = this.heartbeat;
    if (!hb) return;
    if (danger <= 0) {
      if (!this.heartbeatOn) return;
      this.heartbeatOn = false;
      hb.fade(hb.volume(), 0, 400);
      window.setTimeout(() => {
        if (!this.heartbeatOn) hb.stop();
      }, 450);
      return;
    }
    const { gain, rate } = heartbeatState(danger);
    const volume = Math.min(1, gain * this.settings.sfx);
    if (!this.heartbeatOn) {
      this.heartbeatOn = true;
      if (!hb.playing()) hb.play();
      this.heartbeatGain = -1;
      this.heartbeatRate = -1;
    }
    if (Math.abs(volume - this.heartbeatGain) >= 0.02) {
      this.heartbeatGain = volume;
      hb.volume(volume);
    }
    if (Math.abs(rate - this.heartbeatRate) >= 0.01) {
      this.heartbeatRate = rate;
      hb.rate(rate);
    }
  }

  /**
   * Plays the sounds for a frame's worth of gameplay events.
   * @param events Events since the last frame.
   * @param listener Local player's position, or null if unknown.
   * @param localId This client's player id.
   */
  handleEvents(events: readonly GameEvent[], listener: Listener | null, localId: number): void {
    if (events.length === 0 || this.settings.muted) return;
    // A big hit rings in the ears for a moment, whatever the player's health.
    for (const e of events) {
      if (e.type === 'playerHurt' && e.player === localId && e.amount >= AUDIO.lowHealth.hitDamage) {
        this.hitMuffleUntil = performance.now() + AUDIO.lowHealth.hitSeconds * 1000;
      }
    }
    if (this.settings.sfx <= 0) return;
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
