import type { EnemyKind } from './game';

/** Things a player can build in Defence mode. */
export type StructureKind = 'barricade' | 'mgTurret' | 'rocketTurret';

/** Anything the build bar can place: a structure, or an explosive barrel (which lives in `state.barrels`). */
export type BuildKind = StructureKind | 'barrel';

/** Every placeable kind in build-bar order, barrel last. */
export const BUILD_ORDER: readonly BuildKind[] = ['barricade', 'mgTurret', 'rocketTurret', 'barrel'];

/** Barrel purchase rules. Its blast and hit points come from `BARRELS` in `game.ts`. */
export const BARREL_BUILD = { label: 'BARREL', cost: 40, radius: 0.5 } as const;

/** Every buildable structure kind, in build-bar order. */
export const STRUCTURE_ORDER: readonly StructureKind[] = ['barricade', 'mgTurret', 'rocketTurret'];

/** Stats of one buildable structure. All values are first-guess tuning, kept here so balance is data. */
export interface StructureDef {
  readonly label: string;
  /** Money to place it. */
  readonly cost: number;
  /** Hit points; shown to the player through smoke and cracks, never as a bar. */
  readonly hp: number;
  /** Collision radius (m): enemies and players cannot walk through it. */
  readonly radius: number;
  /** Turrets: shooting range (m); 0 for barricades. */
  readonly range: number;
  /** Turrets: seconds between shots; 0 for barricades. */
  readonly fireInterval: number;
  /** Turrets: damage per bullet (machine gun) or per blast at the centre (rocket). */
  readonly damage: number;
  /** Machine gun: random bullet spread (radians, total width). */
  readonly spread: number;
  /** Machine gun: shove per hit (m). Rocket: shove at the blast centre (m). */
  readonly knockback: number;
  /** Rocket: blast radius (m); 0 otherwise. */
  readonly blastRadius: number;
  /** Turrets: heat added per shot (a turret overheats at 1). 0 for barricades. */
  readonly heatPerShot: number;
  /** Turrets: heat lost per second while idle (no target) or overheated. */
  readonly coolPerSecond: number;
  /** Turrets: an overheated turret fires again once its heat has fallen to this level. */
  readonly resumeHeat: number;
}

/** All buildable structures. */
export const STRUCTURES: Readonly<Record<StructureKind, StructureDef>> = {
  barricade: { label: 'BARRICADE', cost: 25, hp: 250, radius: 1.0, range: 0, fireInterval: 0, damage: 0, spread: 0, knockback: 0, blastRadius: 0, heatPerShot: 0, coolPerSecond: 0, resumeHeat: 0 },
  mgTurret: { label: 'MG TURRET', cost: 100, hp: 120, radius: 0.8, range: 16, fireInterval: 0.12, damage: 1, spread: 0.06, knockback: 0.1, blastRadius: 0, heatPerShot: 0.04, coolPerSecond: 0.25, resumeHeat: 0.35 },
  rocketTurret: { label: 'ROCKET TURRET', cost: 250, hp: 150, radius: 0.85, range: 22, fireInterval: 2.2, damage: 9, spread: 0, knockback: 2.5, blastRadius: 4, heatPerShot: 0.34, coolPerSecond: 0.12, resumeHeat: 0.2 },
};

/** Where a starting structure goes: a cell of the build grid (multiples of `DEFENCE.gridSize`). */
export interface StartStructure {
  readonly kind: StructureKind;
  readonly x: number;
  readonly z: number;
}

/** Defence mode tuning: the base house, building rules, money, waves and respawn. */
export const DEFENCE = {
  /** The base house at the middle of the map. It is solid; zombies attack it and the match is lost when it falls. */
  base: { x: 0, z: 0, radius: 2.6, hp: 1000 },
  /** Money each player starts with. */
  startMoney: 200,
  /** Structures snap to a grid of this size (m); a barricade is wider than a cell so a row of them seals. */
  gridSize: 1.8,
  /** Structures can be placed anywhere on the map, but only within this distance (m) of the player placing, repairing or selling. */
  buildReach: 12,
  /** Most player-bought barrels standing at once. */
  maxBoughtBarrels: 20,
  /** Most structures that can stand at once (keeps the renderer's pools and the save small). */
  maxStructures: 120,
  /** Fraction of a structure's cost refunded when its owner sells it. */
  sellRefund: 0.6,
  /** Money per hit point repaired. Only structures can be repaired; the base cannot. */
  repairCostPerHp: 0.4,
  /** One repair command restores at most this fraction of max HP (so holding the button repairs steadily). */
  repairChunk: 0.2,
  /** Enemies chase a living player this close (m); otherwise they march on the base. */
  aggroRadius: 8,
  /** Multiplier on an enemy's contact damage and projectile damage against structures and the base. */
  structureDamageFactor: 1,
  /** Seconds a dead player waits before reappearing beside the base with full health. */
  respawnSeconds: 8,
  /** Players reappear on a ring this far (m) beyond the house wall. */
  respawnRing: 2.2,
  /** Structures start here (cells of the build grid): a few walls and turrets around the house. */
  startStructures: [
    { kind: 'mgTurret', x: 3.6, z: 3.6 },
    { kind: 'mgTurret', x: -3.6, z: -3.6 },
    { kind: 'rocketTurret', x: -3.6, z: 3.6 },
    { kind: 'barricade', x: 5.4, z: 0 },
    { kind: 'barricade', x: -5.4, z: 0 },
    { kind: 'barricade', x: 0, z: 5.4 },
    { kind: 'barricade', x: 0, z: -5.4 },
  ] as readonly StartStructure[],
  waves: {
    /** Seconds of calm before the first wave, so the player can spend the starting money. */
    firstBreakSeconds: 30,
    /** Seconds of calm between waves. */
    breakSeconds: 25,
    /** Zombies in wave 1; each later wave adds `perWave`. */
    baseCount: 8,
    perWave: 4,
    /** Population scale per extra connected player (co-op), as in Classic. */
    perExtraPlayer: 0.6,
    /** Seconds between spawns within a wave, so a wave streams in instead of appearing at once. */
    spawnInterval: 0.55,
    /** Most zombies alive at once; a wave waits to spawn the rest. */
    maxAlive: 90,
    /** Money every player gets when a wave is cleared: `base + perWave * (wave - 1)`. */
    clearBonusBase: 50,
    clearBonusPerWave: 10,
    /** Fraction of max HP structures and the base recover between waves. */
    healFraction: 0.25,
    baseHealFraction: 0.1,
    /** Chance per spawn of each special kind, ramping with the wave number: `min(max, (wave - first) * step)`. */
    mix: {
      runner: { firstWave: 2, step: 0.07, max: 0.35 },
      flicker: { firstWave: 4, step: 0.05, max: 0.2 },
      lobber: { firstWave: 5, step: 0.04, max: 0.15 },
      heavy: { firstWave: 6, step: 0.04, max: 0.18 },
    } as Readonly<Record<Exclude<EnemyKind, 'walker'>, { firstWave: number; step: number; max: number }>>,
  },
} as const;

