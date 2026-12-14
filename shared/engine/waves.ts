import { DEFENCE } from '../config/defence';
import { DEFAULT_DIFFICULTY, DIFFICULTY, type Difficulty } from '../config/difficulty';
import type { EnemyKind } from '../config/game';

/**
 * Number of zombies in a wave.
 * @param wave Wave number (1 is the first).
 * @param connectedPlayers Players in the match; each extra one grows the wave, as in Classic.
 * @param difficulty Difficulty level; its crowd factor scales the wave.
 * @returns Whole number of zombies.
 */
export function waveSize(wave: number, connectedPlayers: number, difficulty: Difficulty = DEFAULT_DIFFICULTY): number {
  const base = DEFENCE.waves.baseCount + DEFENCE.waves.perWave * (Math.max(1, wave) - 1);
  const extra = Math.max(0, connectedPlayers - 1);
  return Math.max(1, Math.floor(base * (1 + DEFENCE.waves.perExtraPlayer * extra) * DIFFICULTY[difficulty].crowd));
}

/**
 * Chance of a special kind appearing in a wave: zero before its first wave, then rising each wave up to a cap.
 * @param kind Special enemy kind.
 * @param wave Wave number.
 * @param difficulty Difficulty level; it moves the first wave of each kind earlier or later (never before wave 1).
 * @returns Probability 0..1.
 */
function chance(kind: Exclude<EnemyKind, 'walker'>, wave: number, difficulty: Difficulty): number {
  const m = DEFENCE.waves.mix[kind];
  const firstWave = Math.max(1, m.firstWave + DIFFICULTY[difficulty].specialWaveShift);
  return Math.max(0, Math.min(m.max, (wave - firstWave + 1) * m.step));
}

/**
 * Picks the kind of the next zombie of a wave from one random roll, so the mix gets nastier wave by wave.
 * Bands are stacked runner, heavy, flicker, lobber, and anything left over is a plain walker.
 * @param wave Wave number.
 * @param roll Uniform random number in [0, 1) from the state RNG.
 * @param difficulty Difficulty level; it shifts when each special kind first appears.
 * @returns The enemy kind.
 */
export function waveKind(wave: number, roll: number, difficulty: Difficulty = DEFAULT_DIFFICULTY): EnemyKind {
  const runner = chance('runner', wave, difficulty);
  const heavy = chance('heavy', wave, difficulty);
  const flicker = chance('flicker', wave, difficulty);
  const lobber = chance('lobber', wave, difficulty);
  if (roll < runner) return 'runner';
  if (roll < runner + heavy) return 'heavy';
  if (roll < runner + heavy + flicker) return 'flicker';
  if (roll < runner + heavy + flicker + lobber) return 'lobber';
  return 'walker';
}

/**
 * Money every player receives for clearing a wave.
 * @param wave The wave that was cleared.
 * @param difficulty Difficulty level; its money factor scales the bonus.
 * @returns Whole money amount.
 */
export function clearBonus(wave: number, difficulty: Difficulty = DEFAULT_DIFFICULTY): number {
  const base = DEFENCE.waves.clearBonusBase + DEFENCE.waves.clearBonusPerWave * (Math.max(1, wave) - 1);
  return Math.round(base * DIFFICULTY[difficulty].money);
}
