/** Difficulty levels: one table of multipliers on the base tuning in `game.ts` and `defence.ts`. Units follow those files. */

/** The four difficulty levels, easiest first. */
export type Difficulty = 'beginner' | 'intermediate' | 'expert' | 'nightmare';

/** Every level in menu order. */
export const DIFFICULTY_ORDER: readonly Difficulty[] = ['beginner', 'intermediate', 'expert', 'nightmare'];

/** The level a run uses when none is chosen (also what LAN co-op plays on). It leaves the base tuning untouched. */
export const DEFAULT_DIFFICULTY: Difficulty = 'intermediate';

/**
 * How one difficulty level bends the base tuning. A factor of 1 leaves a value as it is. Both modes use the enemy
 * and crowd factors; the rest are mode specific and say so.
 */
export interface DifficultyDef {
  readonly label: string;
  /** One line for the menu. */
  readonly blurb: string;
  /** Multiplier on every enemy's hit points (rounded, never below 1). */
  readonly enemyHp: number;
  /** Multiplier on every enemy's walking speed. */
  readonly enemySpeed: number;
  /** Multiplier on enemy contact and projectile damage, against players, structures and the base. */
  readonly enemyDamage: number;
  /** Multiplier on how many enemies Classic keeps alive, and on how many a Defence wave holds. */
  readonly crowd: number;
  /** Classic: multiplier on the time before runners, heavies, flickers and lobbers first appear (below 1 = sooner). */
  readonly specialStart: number;
  /** Defence: waves added to the first appearance of each special kind (negative = sooner). */
  readonly specialWaveShift: number;
  /** Defence: multiplier on starting money, kill bounties and wave clear bonuses. */
  readonly money: number;
  /** Defence: multiplier on the build break before each wave. */
  readonly breakTime: number;
  /** Defence: multiplier on the house's hit points. */
  readonly baseHp: number;
  /** Multiplier on the chance a dead zombie drops loot (below 1 = rarer). */
  readonly dropRate: number;
  /** Multiplier on what a drop is worth (ammo, cash, healing, free placements). */
  readonly lootValue: number;
  /** The run is played at night: the renderer swaps daylight for moonlight and a torch that follows the player. */
  readonly night: boolean;
}

/** All levels. Intermediate is the base tuning, so every other row is read relative to it. First-guess values, to be play-tested. */
export const DIFFICULTY: Readonly<Record<Difficulty, DifficultyDef>> = {
  beginner: {
    label: 'Beginner',
    blurb: 'Fewer, slower, weaker zombies. Time to learn the guns.',
    enemyHp: 0.67,
    enemySpeed: 0.85,
    enemyDamage: 0.6,
    crowd: 0.7,
    specialStart: 1.6,
    specialWaveShift: 2,
    money: 1.3,
    breakTime: 1.3,
    baseHp: 1.5,
    dropRate: 1.3,
    lootValue: 0.8,
    night: false,
  },
  intermediate: {
    label: 'Intermediate',
    blurb: 'The intended game.',
    enemyHp: 1,
    enemySpeed: 1,
    enemyDamage: 1,
    crowd: 1,
    specialStart: 1,
    specialWaveShift: 0,
    money: 1,
    breakTime: 1,
    baseHp: 1,
    dropRate: 1,
    lootValue: 1,
    night: false,
  },
  expert: {
    label: 'Expert',
    blurb: 'Tougher, faster zombies in bigger hordes, and nasty kinds arrive early.',
    enemyHp: 1.34,
    enemySpeed: 1.1,
    enemyDamage: 1.3,
    crowd: 1.3,
    specialStart: 0.7,
    specialWaveShift: -1,
    money: 0.85,
    breakTime: 0.85,
    baseHp: 0.8,
    dropRate: 0.75,
    lootValue: 1.25,
    night: false,
  },
  nightmare: {
    label: 'Nightmare',
    blurb: 'A wall of fast, brutal zombies, at night. Every mistake is punished.',
    enemyHp: 1.67,
    enemySpeed: 1.2,
    enemyDamage: 1.6,
    crowd: 1.7,
    specialStart: 0.4,
    specialWaveShift: -2,
    money: 0.7,
    breakTime: 0.6,
    baseHp: 0.65,
    dropRate: 0.55,
    lootValue: 1.7,
    night: true,
  },
};

/**
 * Narrows an untrusted value (route state, a save) to a difficulty.
 * @param value Anything.
 * @returns The level, or the default when the value is not a known level.
 */
export function parseDifficulty(value: unknown): Difficulty {
  return DIFFICULTY_ORDER.find((d) => d === value) ?? DEFAULT_DIFFICULTY;
}
