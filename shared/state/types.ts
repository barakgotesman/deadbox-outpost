import type { BuildKind, StructureKind } from '../config/defence';
import type { Difficulty } from '../config/difficulty';
import type { EnemyKind, WeaponId } from '../config/game';
import type { PingKind } from '../config/ping';
import type { ComboState } from '../engine/combo';
import type { Rng } from '../engine/rng';

/** Game modes. Classic is the open arena; Defence has a base, waves, money and buildable structures. */
export type GameMode = 'classic' | 'defence';

/**
 * A one-shot Defence action by a player. Plain data so it can come from the keyboard, a touch button or (later)
 * the network. The simulation validates everything: range, money, space and ownership.
 */
export type BuildCommand =
  | { kind: 'place'; structure: BuildKind; x: number; z: number }
  | { kind: 'sell'; id: number }
  | { kind: 'repair'; id: number }
  | { kind: 'startWave' };

/** A ping request: what kind, and the world point it marks. The simulation clamps the point and limits how often. */
export interface PingCommand {
  kind: PingKind;
  x: number;
  z: number;
}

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
  /** Defence only: build, sell, repair or call the next wave this tick; null or absent = nothing. */
  build?: BuildCommand | null;
  /** Co-op: drop a marker for teammates this tick; null or absent = nothing. */
  ping?: PingCommand | null;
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
  /** Seconds until this player may ping again (absent = ready). */
  pingCooldown?: number;
  /** Seconds left before a downed player bleeds out for good (0 when not downed). */
  bleed: number;
  /** Revive progress 0..1 while a teammate stands in the revive zone. */
  reviveProgress: number;
  /** Revivals this player still has; 0 once the second chance is used up (or they bled out). */
  revivesLeft: number;
  /** Defence money: earned from kills and wave bonuses, spent on structures. Always 0 in Classic. */
  money: number;
  /** Defence: seconds until a dead player reappears at the base (0 while alive or not yet counting). */
  respawnTimer: number;
  /** Defence: free placements won from loot, spent before money. Absent or empty means none (Classic never has any). */
  buildStock?: Partial<Record<BuildKind, number>>;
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
  /** True when the last hit came from a turret: that kill pays money but does not feed the owner's combo. */
  lastHitTurret?: boolean;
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
  /** True for a barrel a player bought in Defence (counted against `DEFENCE.maxBoughtBarrels`); absent for map barrels. */
  bought?: boolean;
}

/**
 * A structure a player built in Defence mode. It is a circle collider like a barrel, so players and enemies
 * are pushed out of it. Damage is shown visually from `hp`; there are no health bars.
 */
export interface Structure {
  id: number;
  kind: StructureKind;
  x: number;
  z: number;
  /** Collision radius (copied from config so structures can be treated as circles). */
  radius: number;
  hp: number;
  /** Player who built it; turret kills are credited to them, and only they can sell it. */
  owner: number;
  /** Turrets: seconds until the next shot. */
  cooldown: number;
  /** Turrets: facing as a yaw (0 = +Z), pointing at the last target. */
  angle: number;
  /** Turrets: 0 (cool) to 1 (overheated). Rises with every shot; falls only while idle or overheated. A mine: 1 once armed (lights its beacon). */
  heat: number;
  /** Turrets: true from the moment heat hits 1 until it has cooled to the resume level; it cannot fire meanwhile. */
  overheated: boolean;
}

/** The base house in Defence mode. A circle collider at the middle of the map; the match ends when it falls. */
export interface BaseState {
  x: number;
  z: number;
  radius: number;
  hp: number;
  maxHp: number;
}

/** Defence wave progress. During a `build` break the timer counts down to the next wave; in `combat` zombies stream in. */
export interface WaveState {
  /** The wave being fought, or the next one during a break (starts at 1). */
  number: number;
  phase: 'build' | 'combat';
  /** Seconds left in the break (build phase only). */
  timer: number;
  /** Zombies of this wave still to spawn. */
  toSpawn: number;
  /** Seconds until the next spawn of this wave. */
  spawnTimer: number;
}

/** What a pickup gives: health restores HP, ammo refills one weapon, cash adds money, build adds free placements. */
export type PickupKind = 'health' | 'ammo' | 'cash' | 'build';

/** A box lying on the map: a timed health box, or loot dropped by a dead zombie. */
export interface Pickup {
  id: number;
  x: number;
  z: number;
  /** Seconds before it vanishes. */
  life: number;
  /** What it gives; absent means a health box. */
  kind?: PickupKind;
  /** Amount: HP, rounds, money or placements (health boxes use the configured heal amount). */
  value?: number;
  /** Ammo: the weapon id it refills. Build: the structure kind (or 'barrel') it grants. */
  item?: string;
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
  /** A bullet struck an enemy; `zombie` lets the renderer flash that enemy. */
  | { type: 'hit'; x: number; z: number; dirX: number; dirZ: number; zombie: number }
  /** An enemy died; its id and kind let the renderer lay down a corpse. */
  | { type: 'kill'; player: number; x: number; z: number; dirX: number; dirZ: number; points: number; multiplier: number; money?: number; zombie: number; kind: EnemyKind }
  | { type: 'blink'; fromX: number; fromZ: number; toX: number; toZ: number }
  | { type: 'explosion'; x: number; z: number; radius: number }
  | { type: 'barrelHit'; x: number; z: number; dirX: number; dirZ: number }
  | { type: 'heal'; player: number; x: number; z: number; amount: number }
  | { type: 'loot'; player: number; x: number; z: number; kind: Exclude<PickupKind, 'health'>; item: string; amount: number }
  /** A player took damage from the point (`fromX`, `fromZ`): the attacker, projectile or blast. */
  /** A player dropped a marker for their teammates at a world point. */
  | { type: 'ping'; player: number; kind: PingKind; x: number; z: number }
  | { type: 'playerHurt'; player: number; amount: number; fromX: number; fromZ: number }
  /** An enemy's melee hit landed (on a player, a structure or the base): drives its strike animation. */
  | { type: 'enemyHit'; zombie: number }
  | { type: 'revive'; player: number; x: number; z: number }
  | { type: 'built'; player: number; structure: BuildKind; x: number; z: number }
  | { type: 'sold'; player: number; x: number; z: number; refund: number }
  | { type: 'repaired'; player: number; x: number; z: number }
  | { type: 'structureHit'; x: number; z: number; base: boolean }
  | { type: 'structureDestroyed'; structure: StructureKind | 'base'; x: number; z: number }
  | { type: 'turretShot'; structure: StructureKind; fromX: number; fromZ: number; toX: number; toZ: number; angle: number }
  | { type: 'turretOverheat'; structure: StructureKind; x: number; z: number }
  | { type: 'rocket'; fromX: number; fromZ: number; toX: number; toZ: number }
  | { type: 'waveStart'; wave: number }
  | { type: 'waveClear'; wave: number; bonus: number }
  | { type: 'respawn'; player: number; x: number; z: number }
  | { type: 'gameOver' };

/** Whole simulation state. Mutated in place by `step` for speed; deterministic given seed + inputs. */
export interface GameState {
  /** Which mode this run is. Fixed for the life of the run. */
  mode: GameMode;
  /** Difficulty level of this run. Fixed for the life of the run; the simulation reads its multipliers. */
  difficulty: Difficulty;
  /** Defence: the base house; null in Classic. */
  base: BaseState | null;
  /** Defence: structures players built (and the starting ones). Empty in Classic. */
  structures: Structure[];
  /** Defence: floor traps (spikes and mines). Not solid and never attacked, so they live apart from `structures`. */
  traps: Structure[];
  /** Defence: wave progress; null in Classic. */
  wave: WaveState | null;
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
  /** True once every player is down (Classic) or the base has fallen (Defence). */
  gameOver: boolean;
  /** Events produced since the consumer last cleared this array. */
  events: GameEvent[];
}
