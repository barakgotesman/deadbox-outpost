import { AUDIO, SFX, type SfxId } from '../../../shared/config/audio';
import type { GameEvent } from '../../../shared/state/types';

/** Where the player's ears are: the local player's position on the ground plane. */
export interface Listener {
  x: number;
  z: number;
}

/** One sound to play: which effect, how loud (before the SFX volume) and where in the stereo field. */
export interface SoundCue {
  id: SfxId;
  /** Gain 0..1 after distance falloff, before the player's SFX volume. */
  gain: number;
  /** Stereo pan -1 (left) .. 1 (right). */
  pan: number;
}

/**
 * Loudness and stereo pan of a world sound heard from `listener`. Gain falls off with the square of the
 * closeness, so nearby action stays punchy and the far side of the arena is only a murmur.
 * @param x World x of the source.
 * @param z World z of the source.
 * @param listener The local player's position, or null when unknown (full volume, centred).
 * @returns Gain 0..1 and pan -1..1.
 */
export function spatialize(x: number, z: number, listener: Listener | null): { gain: number; pan: number } {
  if (!listener) return { gain: 1, pan: 0 };
  const dx = x - listener.x;
  const dist = Math.hypot(dx, z - listener.z);
  const closeness = Math.max(0, 1 - dist / AUDIO.hearingRange);
  // 0.8 keeps even a hard-panned sound slightly audible in the other ear.
  const pan = Math.max(-1, Math.min(1, dx / AUDIO.panRange)) * 0.8;
  return { gain: closeness * closeness, pan };
}

/**
 * Builds a cue for a sound at a world position, applying its base volume and distance falloff.
 * @param id Sound effect.
 * @param x World x of the source.
 * @param z World z of the source.
 * @param listener The local player's position, or null.
 * @param scale Extra gain multiplier (e.g. quieter remote shots).
 * @returns The cue, or null if it would be inaudible.
 */
function positional(id: SfxId, x: number, z: number, listener: Listener | null, scale = 1): SoundCue | null {
  const { gain, pan } = spatialize(x, z, listener);
  const total = gain * scale;
  return total < AUDIO.minAudibleGain ? null : { id, gain: total, pan };
}

/**
 * Decides which sound (if any) a gameplay event should make for this client.
 * Pure: no audio APIs, so it is testable without a browser.
 * @param e Gameplay event from the simulation.
 * @param listener The local player's position, or null.
 * @param localId This client's player id.
 * @returns The cue to play, or null for events with no sound.
 */
export function planSound(e: GameEvent, listener: Listener | null, localId: number): SoundCue | null {
  switch (e.type) {
    case 'shot':
      // A shotgun blast emits one event per pellet; only the first makes noise.
      if (!e.first) return null;
      return positional(`shot_${e.weapon}`, e.fromX, e.fromZ, listener, e.player === localId ? 1 : AUDIO.remoteShotScale);
    case 'hit':
      return positional('hit', e.x, e.z, listener);
    case 'kill':
      return positional('kill', e.x, e.z, listener);
    case 'barrelHit':
      return positional('barrel', e.x, e.z, listener);
    case 'explosion':
      return positional('explosion', e.x, e.z, listener);
    case 'blink':
      return positional('blink', e.toX, e.toZ, listener);
    case 'playerHurt':
      return e.player === localId ? { id: 'hurt', gain: 1, pan: 0 } : null;
    case 'heal':
      return e.player === localId ? { id: 'heal', gain: 1, pan: 0 } : null;
    case 'loot':
      // Same pickup chime as healing; it is the "you got something" cue.
      return e.player === localId ? { id: 'heal', gain: 1, pan: 0 } : null;
    case 'unlock':
      return e.player === localId ? { id: 'unlock', gain: 1, pan: 0 } : null;
    case 'revive':
      return { id: 'revive', gain: 1, pan: 0 };
    case 'gameOver':
      return { id: 'gameover', gain: 1, pan: 0 };
    case 'built':
    case 'sold':
      return positional('build', e.x, e.z, listener);
    case 'repaired':
      return positional('repair', e.x, e.z, listener);
    case 'structureHit':
      return positional('structure_hit', e.x, e.z, listener);
    case 'structureDestroyed':
      return positional('structure_destroyed', e.x, e.z, listener);
    case 'turretShot':
      // Turrets use the light machine-gun sound, quieter than a player's own gun.
      return positional('shot_smg', e.fromX, e.fromZ, listener, AUDIO.remoteShotScale);
    case 'turretOverheat':
      return positional('overheat', e.x, e.z, listener);
    case 'rocket':
      return positional('rocket', e.fromX, e.fromZ, listener);
    case 'waveStart':
      return { id: 'wave_start', gain: 1, pan: 0 };
    case 'waveClear':
      return { id: 'wave_clear', gain: 1, pan: 0 };
    case 'ping':
      // A teammate's ping is a clear two-note blip; your own is a quieter confirmation.
      return { id: 'ping', gain: e.player === localId ? 0.5 : 1, pan: 0 };
    case 'respawn':
      return e.player === localId ? { id: 'revive', gain: 1, pan: 0 } : null;
    default:
      return null;
  }
}

/**
 * Whether a sound may start now, given when it last played. Keeps a 200-zombie crowd from stacking
 * hundreds of identical sounds into a wall of noise.
 * @param id Sound effect.
 * @param now Current time in ms.
 * @param lastPlayed Time in ms this sound last started (undefined if never).
 * @returns True when the cooldown has elapsed.
 */
export function offCooldown(id: SfxId, now: number, lastPlayed: number | undefined): boolean {
  return lastPlayed === undefined || now - lastPlayed >= SFX[id].cooldownMs;
}
