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
  /** Decorative forest outside the rock border (no collision). */
  outerTrees: 560,
  /** Width of the rock border beyond the arena edge (m); no forest tree grows inside it. */
  rockBand: 12,
  /** How far beyond the arena edge the forest reaches (m); the camera never sees past it. */
  forestDepth: 40,
  /**
   * Rocky outcrops that jut into the arena from its edge, so the border is a natural rock face and not a ruler line.
   * They are collision circles like every other obstacle (see `ARENA.outcrops`); their centres lie outside the edge.
   */
  outcrops: {
    radiusMin: 2.3,
    radiusMax: 4.4,
    /** How far an outcrop's edge reaches into the arena (m). */
    reachMin: 0.4,
    reachMax: 4.6,
    /** Open gap between one outcrop and the next along an edge (m). */
    gapMin: 3,
    gapMax: 9,
    /** The four corners are filled by one big outcrop each, so the arena has no sharp corners. */
    cornerRadius: 7,
    cornerReach: 5.5,
  },
} as const;

/** Co-op limits and scaling. */
export const COOP = {
  /** Most players in one match. */
  maxPlayers: 4,
  /** Spawn ring radius (m) when several players start together around the arena centre. */
  startRingRadius: 1.8,
} as const;

export const PLAYER = {
  radius: 0.4,
  speed: 6,
  maxHp: 100,
  /** Fraction of walking speed lost per kg of the held gun's `weight`. */
  slowPerKg: 0.03,
  /**
   * Heavy guns never slow the player below this fraction of full speed. Kept high enough that even the heaviest
   * gun still outruns the fastest Sprinter on the base tuning (see tests/state/enemies.test.ts).
   */
  minSpeedFactor: 0.8,
  /** How fast recoil push dies out (1/s); higher = a shorter, sharper shove. */
  recoilDecay: 10,
} as const;

/** Co-op second chance: a downed player can be revived once per run by a teammate standing next to them. */
export const REVIVE = {
  /** Revivals each player gets per run. */
  perPlayer: 1,
  /** A teammate this close (m) to the downed player counts as standing in the revive zone. */
  radius: 1.8,
  /** Seconds a teammate must stay in the zone to complete the revive. */
  durationSec: 3,
  /** Progress (fraction of the full bar) lost per second while nobody is in the zone. */
  drainPerSec: 0.5,
  /** Health fraction the revived player stands up with. */
  hpFraction: 0.7,
  /** Seconds a downed player can wait before bleeding out for good (the timer pauses while being revived). */
  bleedOutSec: 45,
} as const;

/** Identifier of a player weapon. */
export type WeaponId = 'pistol' | 'shotgun' | 'smg' | 'minigun';

/**
 * Where shots leave the gun, in character-local space (+Z forward, +X to the character's right).
 * The simulation spawns every shot here and the renderer builds each gun model to end at the same
 * point, so tracers visibly come out of the barrel.
 */
export interface MuzzleDef {
  /** Distance of the barrel tip in front of the player centre (m). */
  readonly forward: number;
  /** Sideways offset of the gun from the centre line (m); positive = right hand. */
  readonly side: number;
  /** Height of the barrel above the ground (m). */
  readonly height: number;
  /** Muzzle-flash size multiplier (visual). */
  readonly flash: number;
}

/** Stats of one hitscan weapon. `pellets > 1` fires a spread; `startAmmo` is null for infinite. */
export interface WeaponDef {
  readonly label: string;
  readonly fireInterval: number;
  /** Damage per pellet. */
  readonly damage: number;
  readonly range: number;
  readonly pellets: number;
  /** Total spread cone in radians (each pellet/bullet angle is uniform inside it). */
  readonly spread: number;
  /** Distance a zombie is shoved back by one hit. */
  readonly knockback: number;
  /** Camera shake impulse per trigger pull (m, visual feedback). */
  readonly shake: number;
  /** Weight in kg. Heavier guns slow the player (see `PLAYER.slowPerKg`). */
  readonly weight: number;
  /** Distance (m) the player is shoved backward by one trigger pull. */
  readonly recoilPush: number;
  readonly muzzle: MuzzleDef;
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
    shake: 0.05,
    weight: 0.8,
    recoilPush: 0.04,
    muzzle: { forward: 0.66, side: 0.3, height: 1.12, flash: 1 },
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
    shake: 0.22,
    weight: 3.6,
    recoilPush: 0.5,
    muzzle: { forward: 1.08, side: 0.3, height: 1.12, flash: 2 },
    startAmmo: 24,
    ammoPerKill: 1,
    maxAmmo: 60,
  },
  smg: {
    label: 'SMG',
    fireInterval: 0.1,
    damage: 1,
    range: 22,
    pellets: 1,
    spread: 0.07,
    knockback: 0.1,
    shake: 0.04,
    weight: 2.6,
    recoilPush: 0.05,
    muzzle: { forward: 0.86, side: 0.3, height: 1.12, flash: 1.3 },
    startAmmo: 90,
    ammoPerKill: 3,
    maxAmmo: 240,
  },
  minigun: {
    label: 'MINIGUN',
    fireInterval: 0.055,
    damage: 1,
    range: 24,
    pellets: 1,
    spread: 0.12,
    knockback: 0.1,
    shake: 0.06,
    weight: 11,
    recoilPush: 0.07,
    muzzle: { forward: 1.22, side: 0.3, height: 1.1, flash: 1.6 },
    startAmmo: 200,
    ammoPerKill: 6,
    maxAmmo: 500,
  },
};

/** Weapon slot order (matches number keys 1..n). */
export const WEAPON_ORDER: readonly WeaponId[] = ['pistol', 'shotgun', 'smg', 'minigun'];

/** Combo milestones that unlock weapons. Unlocks last for the run; points are never spent. */
export const UNLOCKS: readonly { readonly weapon: WeaponId; readonly multiplier: number }[] = [
  { weapon: 'shotgun', multiplier: 2 },
  { weapon: 'smg', multiplier: 3 },
  { weapon: 'minigun', multiplier: 4 },
];

/** Enemy archetypes. Names and looks are original; behaviour differs only through these stats. */
export type EnemyKind = 'walker' | 'runner' | 'heavy' | 'flicker' | 'lobber';

/** Teleport behaviour of an enemy: it stands charging, then reappears near the player. */
export interface BlinkDef {
  /** Seconds between blinks (measured from the landing). */
  readonly interval: number;
  /** Random extra seconds added to the interval so flickers do not blink in sync. */
  readonly intervalVariance: number;
  /** Seconds the enemy stands still, strobing, before it vanishes (the player's warning). */
  readonly telegraph: number;
  /** Only blink when farther than this from the player (a blink up close gains nothing). */
  readonly minRange: number;
  /** The enemy lands in a ring around the player between these distances (m). */
  readonly landMin: number;
  readonly landMax: number;
}

/** Ranged-attack behaviour: the enemy keeps its distance and throws slow, dodgeable projectiles. */
export interface RangedDef {
  /** Advances while farther than this from the player, then holds position (m). */
  readonly holdRange: number;
  /** Backs away while closer than this (m). */
  readonly retreatRange: number;
  /** Only throws when the player is within this distance (m). */
  readonly maxRange: number;
  /** Seconds the enemy stands still winding up before the projectile leaves (the warning). */
  readonly windup: number;
  /** Seconds between throws, measured from the previous throw. */
  readonly interval: number;
  /** Random extra seconds so lobbers do not throw in sync. */
  readonly intervalVariance: number;
  /** Projectile speed (m/s); slow enough to sidestep. */
  readonly projectileSpeed: number;
  readonly projectileDamage: number;
  readonly projectileRadius: number;
  /** Seconds before an unhit projectile fizzles out. */
  readonly projectileLife: number;
}

/** Stats of one enemy kind. */
export interface EnemyDef {
  readonly label: string;
  readonly radius: number;
  readonly hp: number;
  /** Speed is base +/- variance so a horde does not move in lockstep. */
  readonly speed: number;
  readonly speedVariance: number;
  readonly contactDamage: number;
  readonly attackCooldown: number;
  /** Extra reach beyond touching radii at which the enemy can hit. */
  readonly attackReach: number;
  readonly killScore: number;
  /** Money a kill pays in Defence mode (separate from score). */
  readonly bounty: number;
  /** Multiplier on weapon knockback; below 1 the enemy is hard to shove (heavies). */
  readonly knockbackFactor: number;
  /** Teleport behaviour, or null for enemies that only walk. */
  readonly blink: BlinkDef | null;
  /** Ranged attack, or null for melee-only enemies. */
  readonly ranged: RangedDef | null;
}

/** All enemy kinds. Walkers are the baseline horde; runners are fast and fragile; heavies are slow tanks. */
export const ENEMIES: Readonly<Record<EnemyKind, EnemyDef>> = {
  walker: {
    label: 'Shambler',
    radius: 0.45,
    hp: 3,
    speed: 2.0,
    speedVariance: 0.5,
    contactDamage: 10,
    attackCooldown: 0.8,
    attackReach: 0.15,
    killScore: 100,
    bounty: 10,
    knockbackFactor: 1,
    blink: null,
    ranged: null,
  },
  runner: {
    label: 'Sprinter',
    radius: 0.38,
    hp: 2,
    speed: 4.0,
    speedVariance: 0.4,
    contactDamage: 8,
    attackCooldown: 0.7,
    attackReach: 0.15,
    killScore: 200,
    bounty: 15,
    knockbackFactor: 1,
    blink: null,
    ranged: null,
  },
  heavy: {
    label: 'Crateback',
    radius: 0.8,
    hp: 16,
    speed: 1.3,
    speedVariance: 0.2,
    contactDamage: 30,
    attackCooldown: 1.2,
    attackReach: 0.2,
    killScore: 600,
    bounty: 60,
    knockbackFactor: 0.15,
    blink: null,
    ranged: null,
  },
  flicker: {
    label: 'Flicker',
    radius: 0.4,
    hp: 2,
    speed: 2.8,
    speedVariance: 0.4,
    contactDamage: 9,
    attackCooldown: 0.8,
    attackReach: 0.15,
    killScore: 300,
    bounty: 20,
    knockbackFactor: 1,
    blink: { interval: 4, intervalVariance: 2, telegraph: 0.6, minRange: 8, landMin: 3.5, landMax: 6 },
    ranged: null,
  },
  lobber: {
    label: 'Lobber',
    radius: 0.42,
    hp: 3,
    speed: 2.2,
    speedVariance: 0.3,
    // Weak in melee: its threat is the projectile.
    contactDamage: 6,
    attackCooldown: 0.8,
    attackReach: 0.15,
    killScore: 400,
    bounty: 25,
    knockbackFactor: 1,
    blink: null,
    ranged: {
      holdRange: 12,
      retreatRange: 6,
      maxRange: 18,
      windup: 0.5,
      interval: 3,
      intervalVariance: 1.5,
      projectileSpeed: 9,
      projectileDamage: 14,
      projectileRadius: 0.3,
      projectileLife: 3,
    },
  },
};

/** The baseline enemy. */
export const ZOMBIE: EnemyDef = ENEMIES.walker;

export const SPAWN = {
  /** Zombies alive at t=0. */
  initialTarget: 8,
  /** Extra target population per second survived. */
  growthPerSecond: 0.5,
  /** Population cap (proves the 200+ goal). */
  maxAlive: 250,
  /** Population target grows by this fraction per extra connected player (1 player = x1.0). */
  perExtraPlayer: 0.6,
  /** The population cap grows by this many per extra connected player (stays within the renderer's crowd capacity). */
  maxAlivePerExtraPlayer: 20,
  /** Max zombies spawned per tick so a big gap fills over several ticks. */
  maxPerTick: 2,
  /** Spawns never appear closer than this to the player. */
  minPlayerDistance: 22,
  /** Spawns keep this far (m) from trees, rocks and the rock border, so nobody appears inside one. */
  obstacleClearance: 1,
  /** Distance of spawn ring from the arena edge (inside it). */
  edgeInset: 1,
  /** Runners start appearing after this many seconds. */
  runnerStartTime: 15,
  /** Seconds after the start time over which the runner share ramps up to its maximum. */
  runnerRampSeconds: 120,
  /** Maximum fraction of new spawns that are runners. */
  runnerChanceMax: 0.4,
  /** Heavies start appearing after this many seconds. */
  heavyStartTime: 40,
  /** Seconds after the start time over which the heavy share ramps up to its maximum. */
  heavyRampSeconds: 180,
  /** Maximum fraction of new spawns that are heavies (carved out of the walker share). */
  heavyChanceMax: 0.08,
  /** Flickers start appearing after this many seconds. */
  flickerStartTime: 60,
  /** Seconds after the start time over which the flicker share ramps up to its maximum. */
  flickerRampSeconds: 150,
  /** Maximum fraction of new spawns that are flickers (carved out of the walker share). */
  flickerChanceMax: 0.1,
  /** Lobbers start appearing after this many seconds. */
  lobberStartTime: 90,
  /** Seconds after the start time over which the lobber share ramps up to its maximum. */
  lobberRampSeconds: 150,
  /** Maximum fraction of new spawns that are lobbers (carved out of the walker share). */
  lobberChanceMax: 0.08,
} as const;

/** Explosive barrels: shoot one and it blows up, hurting everything nearby (including the player). */
export const BARRELS = {
  /** Barrels on the map at the start of a run, and the number the map refills toward. */
  count: 10,
  /** Seconds between refills when below `count`. */
  respawnSeconds: 18,
  /** Hits a barrel takes before it explodes. */
  hp: 3,
  /** Collision radius: it blocks bullets and bodies. */
  radius: 0.5,
  /** Blast radius (m). */
  blastRadius: 6,
  /** Damage to an enemy at the blast centre, falling to `zombieMinFraction` of it at the edge. */
  zombieDamage: 12,
  zombieMinFraction: 0.35,
  /** Distance an enemy is thrown at the centre (m), scaled by the falloff. */
  zombieKnockback: 3.5,
  /** Damage to the player at the centre, falling to `playerMinFraction` at the edge. */
  playerDamage: 35,
  playerMinFraction: 0.25,
  /** Speed (m/s) the blast shoves the player at the centre; fades like gun recoil. */
  playerKick: 14,
  /** Delay before a barrel caught in another's blast goes off, plus `chainStagger` per metre of distance. */
  chainDelay: 0.12,
  chainStagger: 0.03,
  /** Minimum gap between two barrels (m). */
  minSpacing: 4,
  /** Barrels never start closer than this to the player's start (keeps the opening clear). */
  startClearance: 9,
  /** Refilled barrels appear between these distances from the player. */
  respawnMinDistance: 8,
  respawnMaxDistance: 30,
  /** Extra clearance from trees, rocks and the wall (m). */
  edgeClearance: 2,
  /** Random spots tried per placement before giving up. */
  attempts: 20,
} as const;

/** Health boxes: spawn over time while the player is hurt, and vanish if left alone. */
export const PICKUPS = {
  /** HP restored by one box (capped at max HP). */
  healAmount: 25,
  /** Seconds a box stays before it disappears. */
  lifetime: 15,
  /** The box blinks during its last this-many seconds so players know it is about to vanish. */
  blinkSeconds: 4,
  /** Pickup radius of a box (m), added to the player's radius. */
  radius: 0.7,
  /** Most boxes on the map at once. */
  maxActive: 3,
  /** Seconds before the first spawn check of a run. */
  firstSpawnDelay: 12,
  /** Seconds between spawn checks at the start of a run... */
  intervalStart: 22,
  /** ...shrinking to this by `intervalRampSeconds`, because the horde gets harder over time. */
  intervalEnd: 10,
  intervalRampSeconds: 300,
  /** Random +/- fraction applied to each interval so spawns are not on a metronome. */
  intervalJitter: 0.15,
  /** Boxes only spawn while the player is below this fraction of max HP (no wasted boxes). */
  spawnBelowHpFraction: 0.85,
  /** Seconds before checking again when a spawn was skipped (player healthy, or no spot found). */
  retryDelay: 3,
  /** A new box lands this far from the player: close enough to reach, far enough to need a decision. */
  minPlayerDistance: 5,
  maxPlayerDistance: 22,
  /** Minimum gap between two boxes (m). */
  minSpacing: 5,
  /** Extra clearance from obstacles and the arena wall (m). */
  edgeClearance: 1.5,
  /** Random spots tried per spawn before giving up. */
  attempts: 12,
} as const;

/**
 * Loot dropped by dead zombies: ammo, health, cash and free building placements. Chances and values are scaled by
 * the difficulty (`dropRate`, `lootValue`): harder levels drop less often but richer loot. Drops are collected
 * automatically: they drift towards a player who could use them.
 */
export const LOOT = {
  /** Seconds a drop stays before it disappears. */
  lifetime: 20,
  /** The drop blinks during its last this-many seconds. */
  blinkSeconds: 4,
  /** Most loot drops on the map at once; the oldest is recycled when a new one drops. */
  maxActive: 24,
  /** A drop within this distance (m) of a player who can use it drifts towards them... */
  magnetRadius: 4.5,
  /** ...at this speed (m/s). */
  magnetSpeed: 9,
  /** Distance (m) between centres at which a drop is collected. */
  collectRadius: 1.1,
  /** Chance per kill of each enemy kind, before the difficulty `dropRate`. Tougher enemies drop more. */
  chance: { walker: 0.06, runner: 0.08, flicker: 0.1, lobber: 0.1, heavy: 0.3 } as Readonly<Record<EnemyKind, number>>,
  /** Relative weight of each drop kind per mode (a weight of 0 never drops). Cash and building stock are Defence only. */
  weights: {
    classic: { health: 4, ammo: 6, cash: 0, build: 0 },
    defence: { health: 3, ammo: 4, cash: 4, build: 1.5 },
  },
  /** Ammo drop size as a fraction of the weapon's max ammo, before `lootValue`. */
  ammoFraction: 0.25,
  /** Money in a cash drop, before `lootValue`. */
  cash: 35,
  /** HP in a dropped health box, before `lootValue` (capped at max HP when collected). */
  health: 20,
  /** Free placements per build drop, before `lootValue`, and how likely each item is. */
  build: {
    barricade: { weight: 5, count: 4 },
    barrel: { weight: 3, count: 2 },
    mgTurret: { weight: 2, count: 1 },
    rocketTurret: { weight: 1, count: 1 },
  } as Readonly<Record<string, { weight: number; count: number }>>,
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

/** Auto-aim used by touch controls (never by mouse and keyboard). */
export const AUTO_AIM = {
  /** Only enemies within this distance (m) are auto-targeted and auto-fired at. */
  range: 11,
} as const;
