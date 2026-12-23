import { z } from 'zod';
import { STRUCTURE_ORDER, type StructureKind } from '../../shared/config/defence';
import { DEFAULT_DIFFICULTY, DIFFICULTY_ORDER, type Difficulty } from '../../shared/config/difficulty';
import { COOP, ENEMIES, REVIVE, WEAPON_ORDER, type EnemyKind, type WeaponId } from '../../shared/config/game';
import type { GameState } from '../../shared/state/types';

/** localStorage key of the saved run. Bump `SAVE_VERSION` when the saved shape changes. */
const SAVE_KEY = 'deadbox-outpost.run';
const SAVE_VERSION = 2;
/** Upper bound on saved enemies; rejects absurd or tampered payloads. */
const MAX_SAVED_ZOMBIES = 400;
/** Upper bound on saved projectiles; rejects absurd or tampered payloads. */
const MAX_SAVED_PROJECTILES = 200;

const num = z.number().finite();
const weaponId = z.enum(WEAPON_ORDER as [WeaponId, ...WeaponId[]]);
const enemyKind = z.enum(Object.keys(ENEMIES) as [EnemyKind, ...EnemyKind[]]);
const structureKind = z.enum(STRUCTURE_ORDER as [StructureKind, ...StructureKind[]]);
/** Upper bound on saved structures; rejects absurd or tampered payloads. */
const MAX_SAVED_STRUCTURES = 200;
/** Upper bound on saved floor traps. */
const MAX_SAVED_TRAPS = 100;

/** Zod schema of a saved run; mirrors `GameState` minus transient events. */
const runSchema = z.object({
  version: z.literal(SAVE_VERSION),
  savedAt: num,
  state: z.object({
    // Defence fields were added later; older saves are Classic runs.
    mode: z.enum(['classic', 'defence']).default('classic'),
    // Added with the difficulty levels; older saves were played on the base tuning.
    difficulty: z.enum(DIFFICULTY_ORDER as [Difficulty, ...Difficulty[]]).default(DEFAULT_DIFFICULTY),
    base: z.object({ x: num, z: num, radius: num, hp: num, maxHp: num }).nullable().default(null),
    structures: z
      .array(z.object({ id: num, kind: structureKind, x: num, z: num, radius: num, hp: num, owner: num, cooldown: num.default(0), angle: num.default(0), heat: num.default(0), overheated: z.boolean().default(false) }))
      .max(MAX_SAVED_STRUCTURES)
      .default([]),
    traps: z
      .array(z.object({ id: num, kind: structureKind, x: num, z: num, radius: num, hp: num, owner: num, cooldown: num.default(0), angle: num.default(0), heat: num.default(0), overheated: z.boolean().default(false) }))
      .max(MAX_SAVED_TRAPS)
      .default([]),
    wave: z
      .object({ number: num, phase: z.enum(['build', 'combat']), timer: num, toSpawn: num, spawnTimer: num })
      .nullable()
      .default(null),
    tick: num,
    time: num,
    rng: z.object({ s: num }),
    players: z
      .array(
        z.object({
          id: num, connected: z.boolean(), score: num, kills: num,
          combo: z.object({ streak: num, timer: num, multiplier: num }),
          unlocked: z.array(weaponId).max(WEAPON_ORDER.length),
          x: num, z: num, prevX: num, prevZ: num, dirX: num, dirZ: num, hp: num,
          fireCooldown: num, kickX: num, kickZ: num, weapon: weaponId,
          ammo: z.object({ pistol: num, shotgun: num, smg: num, minigun: num }),
          // Added with the co-op revive; older saves default to a fresh second chance.
          downed: z.boolean().default(false),
          bleed: num.default(0),
          reviveProgress: num.default(0),
          revivesLeft: num.default(REVIVE.perPlayer),
          money: num.default(0),
          respawnTimer: num.default(0),
          // Free placements won from loot (Defence).
          buildStock: z.object({ barricade: num.optional(), mgTurret: num.optional(), rocketTurret: num.optional(), barrel: num.optional() }).optional(),
        }),
      )
      .min(1)
      .max(COOP.maxPlayers),
    zombies: z
      .array(
        z.object({
          id: num, kind: enemyKind, x: num, z: num, prevX: num, prevZ: num, hp: num, speed: num, attackCooldown: num,
          lastHitBy: num.default(0),
          // Added after the first release; older saves default to idle.
          blinkTimer: num.default(0), telegraph: num.default(0), shootTimer: num.default(0),
        }),
      )
      .max(MAX_SAVED_ZOMBIES),
    barrels: z
      .array(z.object({ id: num, x: num, z: num, radius: num, hp: num, fuse: num, owner: num.default(0), bought: z.boolean().optional() }))
      .max(MAX_SAVED_PROJECTILES)
      .default([]),
    barrelTimer: num.default(5),
    pickups: z
      .array(
        z.object({
          id: num, x: num, z: num, life: num,
          // Added with loot drops; older saves hold plain health boxes.
          kind: z.enum(['health', 'ammo', 'cash', 'build']).optional(), value: num.optional(), item: z.string().max(16).optional(),
        }),
      )
      .max(MAX_SAVED_PROJECTILES)
      .default([]),
    pickupTimer: num.default(10),
    projectiles: z
      .array(
        z.object({
          id: num, x: num, z: num, prevX: num, prevZ: num, vx: num, vz: num, life: num, radius: num, damage: num,
        }),
      )
      .max(MAX_SAVED_PROJECTILES)
      .default([]),
    nextId: num,
    gameOver: z.boolean(),
  }),
});

/** A validated saved run. */
export interface SavedRun {
  state: GameState;
  /** Epoch milliseconds when the run was saved. */
  savedAt: number;
}

/**
 * Saves a run so it can be continued after a reload. Storage failures (quota, private mode) are
 * reported to the console instead of crashing the game.
 * @param state Current game state; finished runs and runs that have not started are not saved.
 */
export function saveRun(state: GameState): void {
  if (state.gameOver || state.tick === 0) return;
  const { events: _events, ...rest } = state;
  void _events;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ version: SAVE_VERSION, savedAt: Date.now(), state: rest }));
  } catch (e) {
    console.warn('Could not save the run', e);
  }
}

/**
 * Loads and validates the saved run. Corrupt, tampered or outdated data is discarded.
 * @returns The saved run, or null when there is none or it is invalid.
 */
export function loadRun(): SavedRun | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = runSchema.safeParse(JSON.parse(raw));
    if (!parsed.success || parsed.data.state.gameOver) {
      clearRun();
      return null;
    }
    return { state: { ...parsed.data.state, events: [] }, savedAt: parsed.data.savedAt };
  } catch (e) {
    console.warn('Could not read the saved run', e);
    clearRun();
    return null;
  }
}

/** Deletes the saved run (new game, or the run ended). */
export function clearRun(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch (e) {
    console.warn('Could not clear the saved run', e);
  }
}
