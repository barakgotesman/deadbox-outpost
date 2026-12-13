import { COMBO } from '../config/game';

/** Combo tracking: a streak of kills within a time window sets the score multiplier. */
export interface ComboState {
  streak: number;
  timer: number;
  multiplier: number;
}

/** Creates an empty combo. */
export function createCombo(): ComboState {
  return { streak: 0, timer: 0, multiplier: 1 };
}

/**
 * Multiplier for a streak length: +1 every `killsPerStep` kills, capped.
 * @param streak Current streak.
 */
export function multiplierFor(streak: number): number {
  return Math.min(COMBO.maxMultiplier, 1 + Math.floor(Math.max(0, streak - 1) / COMBO.killsPerStep));
}

/**
 * Registers a kill and returns the multiplier to score it with.
 * A kill is scored at the multiplier it reaches, so streaks feel rewarding immediately.
 * @param c Combo state (mutated).
 * @returns Multiplier applied to this kill.
 */
export function registerKill(c: ComboState): number {
  c.streak = c.timer > 0 ? c.streak + 1 : 1;
  c.timer = COMBO.window;
  c.multiplier = multiplierFor(c.streak);
  return c.multiplier;
}

/**
 * Decays the combo timer; the streak resets when the window expires.
 * @param c Combo state (mutated).
 * @param dt Seconds elapsed.
 */
export function tickCombo(c: ComboState, dt: number): void {
  if (c.timer <= 0) return;
  c.timer -= dt;
  if (c.timer <= 0) {
    c.timer = 0;
    c.streak = 0;
    c.multiplier = 1;
  }
}
