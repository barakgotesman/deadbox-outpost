import { AUDIO } from '../../../shared/config/audio';
import { PLAYER, type EnemyKind } from '../../../shared/config/game';
import type { GameState } from '../../../shared/state/types';

/** What the sessions tell the audio engine every frame so the sound can follow the fight. */
export interface AdaptiveInput {
  /** Raw crowd intensity 0..1 (smoothed by the engine). */
  intensity: number;
  /** The local player's health 0..1. */
  healthFraction: number;
}

/** The input for a moment with nothing happening: calm music and no low-health effects. */
export const QUIET_INPUT: AdaptiveInput = { intensity: 0, healthFraction: 1 };

/**
 * Smooth 0..1 ramp between two edges.
 * @param x Value.
 * @param from Value at which the ramp starts (result 0).
 * @param to Value at which the ramp ends (result 1).
 * @returns Eased value in 0..1.
 */
function smoothstep(x: number, from: number, to: number): number {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/**
 * Raw music intensity from the enemies near the player: each adds its weight (heavies count more), and the sum is
 * scaled so `fullAtWeight` is full intensity.
 * @param state Game state.
 * @param px Player x.
 * @param pz Player z.
 * @returns Intensity 0..1.
 */
export function crowdIntensity(state: GameState, px: number, pz: number): number {
  const { radius, fullAtWeight, kindWeight } = AUDIO.adaptive;
  const r2 = radius * radius;
  let weight = 0;
  for (const z of state.zombies) {
    const dx = z.x - px;
    const dz = z.z - pz;
    if (dx * dx + dz * dz <= r2) weight += kindWeight[z.kind as EnemyKind];
  }
  return Math.min(1, weight / fullAtWeight);
}

/**
 * Reads what the audio needs from the simulation: how intense the fight is and how hurt the local player is.
 * Defence build breaks are calm by definition, and a finished match is quiet so the game-over sting stands alone.
 * @param state Game state.
 * @param localId Id of the player this screen controls.
 * @returns The input for this frame.
 */
export function readAdaptiveInput(state: GameState, localId: number): AdaptiveInput {
  if (state.gameOver) return QUIET_INPUT;
  const me = state.players.find((p) => p.id === localId) ?? state.players[0];
  if (!me) return QUIET_INPUT;
  const healthFraction = Math.min(1, Math.max(0, me.hp / PLAYER.maxHp));
  if (state.mode === 'defence' && state.wave?.phase === 'build') return { intensity: 0, healthFraction };
  return { intensity: crowdIntensity(state, me.x, me.z), healthFraction };
}

/**
 * Volume (0..1) of each battle layer for an intensity: calm always, pulse and peak ramp in.
 * @param intensity Smoothed intensity 0..1.
 * @returns Gains for [calm, pulse, peak].
 */
export function layerGains(intensity: number): [number, number, number] {
  const { pulse, peak } = AUDIO.adaptive;
  return [1, smoothstep(intensity, pulse.from, pulse.to), smoothstep(intensity, peak.from, peak.to)];
}

/**
 * Smooths intensity over time: it rises quickly (a horde should be felt at once) and falls slowly (the music
 * should not drop out the moment a few enemies die).
 */
export class IntensitySmoother {
  private value = 0;

  /**
   * Moves toward a target.
   * @param target Raw intensity 0..1.
   * @param dt Seconds since the last call.
   * @returns The smoothed intensity.
   */
  update(target: number, dt: number): number {
    const tau = target > this.value ? AUDIO.adaptive.riseSeconds : AUDIO.adaptive.fallSeconds;
    this.value += (target - this.value) * (1 - Math.exp(-Math.max(0, dt) / tau));
    return this.value;
  }

  /** Starts again from calm. */
  reset(): void {
    this.value = 0;
  }
}

/**
 * How much danger the player's health means: 0 at or above the threshold, rising to 1 at zero health.
 * @param healthFraction Health 0..1.
 * @returns Danger 0..1.
 */
export function dangerLevel(healthFraction: number): number {
  const t = AUDIO.lowHealth.threshold;
  return Math.min(1, Math.max(0, 1 - healthFraction / t));
}

/**
 * Heartbeat loudness and speed for a danger level.
 * @param danger Danger 0..1 (see {@link dangerLevel}).
 * @returns Gain before the effects volume (0 means silent) and playback rate.
 */
export function heartbeatState(danger: number): { gain: number; rate: number } {
  const { heartbeatGain, rateMin, rateMax } = AUDIO.lowHealth;
  if (danger <= 0) return { gain: 0, rate: rateMin };
  // Gain rises quickly at first so the heartbeat is noticeable as soon as health is low.
  return { gain: heartbeatGain * Math.pow(danger, 0.6), rate: rateMin + (rateMax - rateMin) * danger };
}

/**
 * Low-pass cutoff of the whole mix for a danger level, interpolated on a log scale so it sounds even.
 * @param danger Danger 0..1.
 * @returns Cutoff frequency in Hz.
 */
export function muffleCutoff(danger: number): number {
  const { cutoffOpen, cutoffClosed } = AUDIO.lowHealth;
  return cutoffOpen * Math.pow(cutoffClosed / cutoffOpen, Math.min(1, Math.max(0, danger)));
}
