import type { EnemyKind, WeaponId } from '../config/game';
import type { ComboState } from '../engine/combo';
import type { Rng } from '../engine/rng';

/** Player intent for one tick. World-space values only (no Three.js or DOM types). */
export interface InputSnapshot {
  /** Movement axes, each in [-1, 1]; clamped and normalised by the simulation. */
  moveX: number;
  moveZ: number;
  /** World-space point the player is aiming at. */
  aimX: number;
  aimZ: number;
  fire: boolean;
  /** Weapon requested this tick (ignored if locked); null = no change. */
  selectWeapon: WeaponId | null;
}

/** Idle input. */
export const EMPTY_INPUT: InputSnapshot = { moveX: 0, moveZ: 0, aimX: 0, aimZ: 0, fire: false, selectWeapon: null };

/**
 * One player. `prevX/prevZ` hold the last tick's position for render interpolation. Score, combo and
 * weapon unlocks belong to the player, so co-op scoring is individual. A player with `hp <= 0` is down
 * (clients show a spectator view); `connected` is false once they have left the match.
 */
export interface Player {
  /** Stable slot id (0..3); also the index in `GameState.players`. */
  id: number;
  connected: boolean;
  score: number;
  kills: number;
  combo: ComboState;
  unlocked: WeaponId[];
  x: number;
  z: number;
  prevX: number;
  prevZ: number;
  /** Unit aim direction. */
  dirX: number;
  dirZ: number;
  hp: number;
  fireCooldown: number;
  /** Recoil velocity (m/s) from firing; decays quickly and is added to normal movement. */
  kickX: number;
  kickZ: number;
  weapon: WeaponId;
  /** Ammo per weapon; the pistol entry is unused (infinite). */
  ammo: Record<WeaponId, number>;
  /** True while down (hp 0) and still revivable by a teammate. */
  downed: boolean;
  /** Seconds left before a downed player bleeds out for good (0 when not downed). */
  bleed: number;
  /** Revive progress 0..1 while a teammate stands in the revive zone. */
  reviveProgress: number;
  /** Revivals this player still has; 0 once the second chance is used up (or they bled out). */
  revivesLeft: number;
}

/** One zombie. `id` is stable for the lifetime of the run. */
export interface Zombie {
  id: number;
  kind: EnemyKind;
  x: number;
  z: number;
  prevX: number;
  prevZ: number;
  hp: number;
  speed: number;
  attackCooldown: number;
  /** Id of the player who last damaged it; kills are credited to them. */
  lastHitBy: number;
  /** Seconds until a teleporter starts its next blink (unused by other kinds). */
  blinkTimer: number;
  /** Seconds of blink charge-up left; above 0 the enemy is frozen and strobing. */
  telegraph: number;
  /** Seconds until a ranged enemy may start its next throw (unused by other kinds). */
  shootTimer: number;
}

/** An explosive barrel. `fuse` is -1 while idle, counts down once lit, and is -2 after it has exploded. */
export interface Barrel {
  id: number;
  x: number;
  z: number;
  /** Collision radius (copied from config so barrels can be treated as circles). */
  radius: number;
  hp: number;
  fuse: number;
  /** Player who last shot it; its blast damage and kills are credited to (and only hurt) them. */
  owner: number;
}

/** A health box lying on the map. */
export interface Pickup {
  id: number;
  x: number;
  z: number;
  /** Seconds before it vanishes. */
  life: number;
}

/** An enemy projectile in flight. It flies straight and is dodged, not shot down. */
export interface Projectile {
  id: number;
  x: number;
  z: number;
  prevX: number;
  prevZ: number;
  vx: number;
  vz: number;
  /** Seconds before it fizzles out. */
  life: number;
  radius: number;
  damage: number;
}

/** Gameplay events emitted by a tick. Visual effects are spawned from these, never streamed per frame. */
export type GameEvent =
  | { type: 'shot'; player: number; weapon: WeaponId; fromX: number; fromZ: number; toX: number; toZ: number; first: boolean }
  | { type: 'unlock'; player: number; weapon: WeaponId }
  | { type: 'hit'; x: number; z: number; dirX: number; dirZ: number }
  | { type: 'kill'; player: number; x: number; z: number; dirX: number; dirZ: number; points: number; multiplier: number }
  | { type: 'blink'; fromX: number; fromZ: number; toX: number; toZ: number }
  | { type: 'explosion'; x: number; z: number; radius: number }
  | { type: 'barrelHit'; x: number; z: number; dirX: number; dirZ: number }
  | { type: 'heal'; player: number; x: number; z: number; amount: number }
  | { type: 'playerHurt'; player: number; amount: number }
  | { type: 'revive'; player: number; x: number; z: number }
  | { type: 'gameOver' };

/** Whole simulation state. Mutated in place by `step` for speed; deterministic given seed + inputs. */
export interface GameState {
  tick: number;
  time: number;
  rng: Rng;
  /** Every player in the match, indexed by id. Single-player has exactly one. */
  players: Player[];
  zombies: Zombie[];
  /** Enemy projectiles in flight. */
  projectiles: Projectile[];
  /** Explosive barrels on the map. */
  barrels: Barrel[];
  /** Seconds until the next barrel refill (only counts down while below the barrel count). */
  barrelTimer: number;
  /** Health boxes on the map. */
  pickups: Pickup[];
  /** Seconds until the next health-box spawn check. */
  pickupTimer: number;
  nextId: number;
  /** True once every player is down. */
  gameOver: boolean;
  /** Events produced since the consumer last cleared this array. */
  events: GameEvent[];
}
