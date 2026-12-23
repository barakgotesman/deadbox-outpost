/** Combat-feel tuning (render only): enemy hit reactions, corpses, multi-kill callouts and damage arcs. */

/** Hit reaction of an enemy that was just shot: a bright flash and a flinch. */
export const ENEMY_HIT_FX = {
  /** Seconds the flash and flinch last. */
  seconds: 0.12,
  /** Instance colour multiplier at the peak of the flash (above 1 washes the colours toward white). */
  flashBrightness: 3.2,
  /** How far the upper body rocks back (rad) at the peak. */
  flinchLean: -0.35,
} as const;

/** Dying enemies fall over and lie there briefly. Corpses are pooled: the oldest is recycled. */
export const CORPSES = {
  /** Corpses drawn at once. */
  max: 40,
  /** Seconds the body takes to fall. */
  fallSeconds: 0.3,
  /** Seconds it then lies before sinking into the ground. */
  lieSeconds: 1.4,
  /** Seconds it takes to sink out of sight. */
  sinkSeconds: 0.5,
  /** How far (rad) the body tips over: just past flat. */
  tilt: -1.5,
  /** Metres the body is thrown along the shot as it falls. */
  slide: 0.7,
  /** Height of the body's pivot above the ground once it lies flat (m). */
  lyingHeight: 0.25,
} as const;

/** Callouts for several kills in a very short time (client only: counted from kill events). */
export const MULTI_KILL = {
  /** Kills within this many seconds count as one burst. */
  windowSeconds: 0.3,
  /** Burst sizes that get a callout; a bigger burst replaces the smaller callout. */
  tiers: [
    { count: 2, label: 'DOUBLE', color: '#ffd23d', size: 30 },
    { count: 3, label: 'TRIPLE', color: '#ff9a3d', size: 38 },
    { count: 5, label: 'MASSACRE', color: '#ff4a2e', size: 48 },
  ],
} as const;

/** Red arcs on the screen edge that point at whatever just hurt the local player. */
export const DAMAGE_ARC = {
  /** Seconds an arc takes to fade. */
  seconds: 0.7,
  /** Arcs shown at once; the oldest is reused. */
  pool: 6,
  /** Damage at or above this draws at full strength. */
  fullDamage: 25,
} as const;
