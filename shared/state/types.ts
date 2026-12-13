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

/** The player entity. `prevX/prevZ` hold the last tick's position for render interpolation. */
export interface Player {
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
  /** Seconds until a teleporter starts its next blink (unused by other kinds). */
  blinkTimer: number;
  /** Seconds of blink charge-up left; above 0 the enemy is frozen and strobing. */
  telegraph: number;
  /** Seconds until a ranged enemy may start its next throw (unused by other kinds). */
  shootTimer: number;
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
  | { type: 'shot'; weapon: WeaponId; fromX: number; fromZ: number; toX: number; toZ: number; first: boolean }
  | { type: 'unlock'; weapon: WeaponId }
  | { type: 'hit'; x: number; z: number; dirX: number; dirZ: number }
  | { type: 'kill'; x: number; z: number; dirX: number; dirZ: number; points: number; multiplier: number }
  | { type: 'blink'; fromX: number; fromZ: number; toX: number; toZ: number }
  | { type: 'heal'; x: number; z: number; amount: number }
  | { type: 'playerHurt'; amount: number }
  | { type: 'gameOver' };

/** Whole simulation state. Mutated in place by `step` for speed; deterministic given seed + inputs. */
export interface GameState {
  tick: number;
  time: number;
  rng: Rng;
  player: Player;
  zombies: Zombie[];
  /** Enemy projectiles in flight. */
  projectiles: Projectile[];
  /** Health boxes on the map. */
  pickups: Pickup[];
  /** Seconds until the next health-box spawn check. */
  pickupTimer: number;
  nextId: number;
  score: number;
  kills: number;
  combo: ComboState;
  unlocked: WeaponId[];
  gameOver: boolean;
  /** Events produced since the consumer last cleared this array. */
  events: GameEvent[];
}
