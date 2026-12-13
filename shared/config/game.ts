/** Single source of truth for gameplay tuning. Units: meters, seconds. */

/** Fixed simulation rate for local play. */
export const TICK_RATE = 60;
/** Seconds per simulation tick. */
export const TICK_DT = 1 / TICK_RATE;
/** Longest real frame time accepted by the loop; longer frames are clamped (no spiral of death). */
export const MAX_FRAME_DELTA = 0.1;
/** Hard cap on catch-up ticks per rendered frame. */
export const MAX_CATCHUP_STEPS = 5;

/** Arena is a square centred on the origin; this is half its side length. */
export const ARENA_HALF_SIZE = 40;

/** Static circular obstacle (tree, rock). Collision shape is defined here, never derived from meshes. */
export interface ObstacleDef {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly kind: 'tree' | 'rock';
  /** 0..1 random value used only for visual variety (size, rotation, tint). */
  readonly variant: number;
}

/** Parameters of the procedurally generated arena (see `shared/engine/mapgen.ts`). */
export const MAP = {
  seed: 20240,
  /** Obstacles never appear within this distance of the player start. */
  safeRadius: 7,
  /** Extra gap kept between obstacles so zombies and the player can pass. */
  spacing: 1.4,
  rocks: 16,
  rockRadiusMin: 1.0,
  rockRadiusMax: 2.3,
  trees: 48,
  /** Collision radius of a tree: the trunk, not the crown. */
  treeRadius: 0.55,
  bushes: 45,
  flowerClusters: 14,
  flowersPerCluster: 20,
  pebbles: 90,
  dirtPatches: 10,
  gravelPatches: 6,
  /** Decorative forest ring outside the walls (no collision). */
  outerTrees: 130,
} as const;

export const PLAYER = {
  radius: 0.4,
  speed: 6,
  maxHp: 100,
} as const;

/** Identifier of a player weapon. */
export type WeaponId = 'pistol' | 'shotgun';

/** Stats of one hitscan weapon. `pellets > 1` fires a spread; `ammo` is null for infinite. */
export interface WeaponDef {
  readonly label: string;
  readonly fireInterval: number;
  /** Damage per pellet. */
  readonly damage: number;
  readonly range: number;
  readonly pellets: number;
  /** Total spread cone in radians (pellet angles are uniform inside it). */
  readonly spread: number;
  /** Distance a zombie is shoved back by one hit. */
  readonly knockback: number;
  /** Ammo granted when the weapon is unlocked; null = infinite. */
  readonly startAmmo: number | null;
  /** Ammo refunded per kill (keeps a good streak supplied). */
  readonly ammoPerKill: number;
  readonly maxAmmo: number | null;
}

/** All weapons. The pistol is the start weapon with infinite ammunition. */
export const WEAPONS: Readonly<Record<WeaponId, WeaponDef>> = {
  pistol: {
    label: 'PISTOL',
    fireInterval: 0.28,
    damage: 1,
    range: 30,
    pellets: 1,
    spread: 0,
    knockback: 0.12,
    startAmmo: null,
    ammoPerKill: 0,
    maxAmmo: null,
  },
  shotgun: {
    label: 'SHOTGUN',
    fireInterval: 0.75,
    damage: 1,
    range: 13,
    pellets: 8,
    spread: 0.38,
    knockback: 0.45,
    startAmmo: 24,
    ammoPerKill: 1,
    maxAmmo: 60,
  },
};

/** Weapon slot order (matches number keys 1..n). */
export const WEAPON_ORDER: readonly WeaponId[] = ['pistol', 'shotgun'];

/** Combo milestones that unlock weapons. Unlocks last for the run; points are never spent. */
export const UNLOCKS: readonly { readonly weapon: WeaponId; readonly multiplier: number }[] = [
  { weapon: 'shotgun', multiplier: 2 },
];

export const ZOMBIE = {
  radius: 0.45,
  hp: 3,
  /** Speed is base +/- variance so a horde does not move in lockstep. */
  speed: 2.0,
  speedVariance: 0.5,
  contactDamage: 10,
  attackCooldown: 0.8,
  /** Extra reach beyond touching radii at which a zombie can hit. */
  attackReach: 0.15,
  killScore: 100,
} as const;

export const SPAWN = {
  /** Zombies alive at t=0. */
  initialTarget: 8,
  /** Extra target population per second survived. */
  growthPerSecond: 0.5,
  /** Population cap (proves the 200+ goal). */
  maxAlive: 250,
  /** Max zombies spawned per tick so a big gap fills over several ticks. */
  maxPerTick: 2,
  /** Spawns never appear closer than this to the player. */
  minPlayerDistance: 22,
  /** Distance of spawn ring from the arena edge (inside it). */
  edgeInset: 1,
} as const;

export const COMBO = {
  /** Seconds after a kill within which the next kill continues the streak. */
  window: 2.0,
  /** Streak kills required per +1 multiplier step. */
  killsPerStep: 5,
  maxMultiplier: 10,
} as const;

/** Cell size of the neighbour grid used for zombie separation. */
export const SEPARATION_CELL_SIZE = 2;

export const DEFAULT_SEED = 1337;
