/** Presentation tunables (camera, effect pools, HUD cadence). Kept beside gameplay config so numbers live in one place. */

export const CAMERA = {
  /** Base visible world height in meters. */
  viewHeight: 20,
  /** The tilted view is foreshortened vertically, so the visible height is widened by this factor. */
  tiltedViewScale: 1.25,
  /** Pitch of the tilted camera above the horizon, degrees. */
  tiltDeg: 64,
  /** Camera distance from its focus (ortho: only affects clipping). */
  distance: 60,
  /** How far the camera leads toward the aim direction, meters. */
  lookAhead: 2.5,
  /** Exponential follow rate; higher is snappier. */
  followRate: 8,
} as const;

/** Capacity of the zombie instanced meshes (max alive + headroom for the dev stress key). */
export const CROWD_CAPACITY = 320;
/** Zombies added by the dev stress key. */
export const DEBUG_STRESS_COUNT = 50;

export const DECALS = {
  /** Blood decal ring-buffer size; oldest are recycled first. */
  capacity: 900,
} as const;

/** Seconds a bullet tracer stays visible. */
export const TRACER_LIFE = 0.07;
/** Pooled tracer meshes. */
export const TRACER_POOL = 32;

/** Seconds between HUD snapshots pushed to React. */
export const HUD_SNAPSHOT_INTERVAL = 0.1;

/** Sun shadow settings: the shadow camera follows the player and covers this half-extent in meters. */
export const SHADOW = {
  mapSize: 1024,
  halfExtent: 24,
  /** Sun offset from the camera focus; low and to the side so shadows are long and readable. */
  offsetX: -18,
  offsetY: 26,
  offsetZ: 12,
} as const;

/** One lighting setup: the sky and ground light, the sun (or moon) and the background behind the far forest. */
export interface LightingDef {
  readonly background: number;
  readonly skyColor: number;
  readonly groundColor: number;
  readonly hemiIntensity: number;
  readonly sunColor: number;
  readonly sunIntensity: number;
}

/** Daylight, and the night of the Nightmare level. Night is dim but never black: the horde must stay readable. */
export const LIGHTING: Readonly<Record<'day' | 'night', LightingDef>> = {
  day: { background: 0x1d3a18, skyColor: 0xd6eeff, groundColor: 0x4a6a35, hemiIntensity: 0.85, sunColor: 0xfff0cf, sunIntensity: 1.75 },
  night: { background: 0x070d18, skyColor: 0x5a78c0, groundColor: 0x1a2a20, hemiIntensity: 0.55, sunColor: 0xa8c0ff, sunIntensity: 0.7 },
} as const;

/** The torch that lights the player's surroundings at night: a warm point light hovering above them. */
export const TORCH = {
  color: 0xffd9a0,
  intensity: 9,
  /** Height above the ground (m). */
  height: 4.5,
  /** Light reaches nothing beyond this distance (m). */
  distance: 24,
  /** Falloff exponent: lower spreads the light wider. */
  decay: 1.2,
} as const;

/** Pooled blood/impact particles. */
export const PARTICLES = {
  capacity: 400,
  gravity: 14,
  /** Particles per zombie hit / kill. */
  perHit: 5,
  perKill: 14,
  life: 0.55,
} as const;

/** Colours of the four player slots: body, cap and the CSS colour used by the HUD and name tags. */
export interface PlayerColors {
  torso: number;
  cap: number;
  css: string;
}

/** Player colours by id. Slot 0 keeps the original orange, so single-player looks as it always did. */
export const PLAYER_COLORS: readonly PlayerColors[] = [
  { torso: 0xf08a24, cap: 0x7a1f1f, css: '#f08a24' },
  { torso: 0x3b8fe0, cap: 0x14325c, css: '#3b8fe0' },
  { torso: 0x46c46a, cap: 0x1b5a2e, css: '#46c46a' },
  { torso: 0xb45be0, cap: 0x4a1d63, css: '#b45be0' },
];

/** Camera shake impulses (meters of camera offset) and decay rate. */
export const SHAKE = {
  hurt: 0.3,
  kill: 0.03,
  /** Impulse of an explosion at distance 0; fades linearly to nothing at `explosionRange`. */
  explosion: 0.75,
  explosionRange: 35,
  decay: 9,
} as const;

/** Explosion visuals: pooled flash and shockwave plus persistent scorch marks. */
export const EXPLOSION = {
  /** Simultaneous flashes/shockwaves (the oldest is reused when full). */
  pool: 6,
  flashSeconds: 0.45,
  ringSeconds: 0.4,
  /** Scorch marks kept on the ground; the oldest are recycled. */
  scorchCapacity: 24,
  scorchOpacity: 0.55,
  /** Ember particles per explosion. */
  embers: 26,
} as const;

/** Floating score numbers: pool size, lifetime (s) and rise speed (px/s). */
export const FLOAT_TEXT = {
  pool: 28,
  life: 0.9,
  rise: 60,
} as const;

/** Seconds the red hurt flash takes to fade. */
export const HURT_FLASH_SECONDS = 0.35;

/** Touch-control tuning. Distances in CSS pixels unless noted. */
export const TOUCH_UI = {
  /** Radius of a joystick: dragging this far gives full deflection. */
  stickRadius: 56,
  /** Drag distance on the aim stick before it counts as manual aiming (below it, auto-aim stays on). */
  aimDeadzone: 14,
  /** How far ahead of the player (m) the manual aim point is placed. */
  manualAimDistance: 8,
  /** Camera zoom multiplier on touch devices (smaller = closer) so characters stay readable on small screens. */
  zoomScale: 0.8,
} as const;

/**
 * Held guns are drawn this much thicker and taller than their true proportions so each model reads at
 * the game's camera distance. Length is untouched, so the barrel tip stays on the muzzle point.
 */
export const GUN_THICKNESS = 1.7;

/** Defence structure visuals: damage stages, smoke and the placement ghost. */
export const STRUCTURE_VIEW = {
  /** Damage (fraction of max HP lost) at which each crack overlay appears: light, heavy, ruinous. */
  crackStages: [0.3, 0.6, 0.82] as readonly number[],
  /** Smoke starts here; puffs per second at light, heavy and ruinous damage. */
  smokeStartDamage: 0.4,
  smokeRates: [0.8, 2.2, 4.5] as readonly number[],
  /** Fire starts here (puffs per second). */
  fireStartDamage: 0.82,
  fireRate: 3,
  /** Smoke and fire puffs alive at once (the oldest is recycled). */
  smokeCapacity: 360,
  /** Colour damaged parts darken toward, and how far (0..1 of the damage fraction). */
  sootColor: 0x2a2623,
  sootStrength: 0.7,
  /** New structures pop in over this many seconds. */
  popSeconds: 0.22,
  /** Turret head turn speed (rad/s) so aiming looks mechanical rather than instant. */
  turretTurnRate: 9,
  /** Rocket trail lifetime (s) and pool size. */
  rocketSeconds: 0.45,
  rocketPool: 8,
} as const;

/**
 * Enemy melee strike animation (render only). The simulation sets an enemy's `attackCooldown` at the instant its hit
 * lands, so the swing is drawn from that: a short wind-up just before the next hit, then the impact pose that eases
 * back to the walk. Angles are radians, lengths metres.
 */
export const ENEMY_STRIKE = {
  /** Seconds the impact pose takes to ease back to the walk after a hit lands. */
  recoverSeconds: 0.35,
  /** Seconds before the next hit during which the enemy raises its arms (only when a player is close). */
  windupSeconds: 0.18,
  /** Wind-up only shows within this distance (m) of the watched player; farther enemies have no one to swing at. */
  windupRange: 1.5,
  /** Pose at the moment the hit lands: arms thrown forward, body and head driven into the target. */
  impact: { arms: -1.9, lean: 0.75, lunge: 0.3 },
  /** Pose just before the hit: arms raised overhead, body drawn back. */
  windup: { arms: -2.8, lean: -0.25, lunge: -0.08 },
} as const;
