import type { BuildKind } from '../../../shared/config/defence';
import type { Difficulty } from '../../../shared/config/difficulty';
import type { WeaponId } from '../../../shared/config/game';
import type { PlaceFailure } from '../../../shared/engine/structures';
import type { BuildCommand, GameEvent, GameMode, GameState, InputSnapshot, PingCommand } from '../../../shared/state/types';
import type { TouchReading } from '../touch/touchReading';

/** What the player is doing with the build controls: placing a structure, repairing, selling, or nothing (null). */
export type BuildTool = BuildKind | 'repair' | 'sell' | null;

/** Where the placement ghost currently is, and whether a structure could really go there. */
export interface GhostInfo {
  x: number;
  z: number;
  /** True when the placement would be accepted right now. */
  valid: boolean;
  /** Why it would be refused, when it would. */
  reason: PlaceFailure | null;
}

/** What a session needs from a renderer; keeps sessions free of Three.js types. */
export interface GameView {
  /** Reads current device input mapped into world space. */
  readInput(): InputSnapshot;
  /**
   * Draws the current state interpolated by `alpha`. While `paused`, transient effects (shake, muzzle
   * flash, recoil, particles) still settle with `dt`, but the animation clock stays frozen.
   */
  draw(state: GameState, alpha: number, events: readonly GameEvent[], dt: number, paused?: boolean): void;
  /** Clears persistent visual effects for a new run. */
  reset(): void;
  /** True once per dev stress-key press. */
  consumeStressRequest(): boolean;
  /** Tells the view which player this client controls (online play); optional for local play. */
  setLocalPlayer?(id: number): void;
  /** Gives the view the display names to show above other players (online play). */
  setPlayerNames?(names: ReadonlyMap<number, string>): void;
  /** Defence: chooses the build tool; the view shows a placement ghost and turns clicks into build commands. */
  setBuildTool?(tool: BuildTool): void;
  /** Defence: pins the ghost to a world point (touch placement) instead of following the mouse; null follows the mouse. */
  setGhostAt?(point: { x: number; z: number } | null): void;
  /** Defence: the ghost's current position and validity, or null when no tool is active. */
  getGhost?(): GhostInfo | null;
  /** Defence: id of the structure the repair or sell tool is pointing at, or null. */
  getFocus?(): number | null;
  /** Defence: a world point a few meters in front of the local player, a good first spot for a touch placement. */
  suggestGhostSpot?(): { x: number; z: number } | null;
  /** Defence: converts a screen position to a ground point (touch placement drags). */
  screenToGround?(clientX: number, clientY: number): { x: number; z: number } | null;
}

/** One weapon slot as shown in the HUD bar. */
export interface WeaponSlot {
  id: WeaponId;
  key: number;
  label: string;
  unlocked: boolean;
  active: boolean;
  ammo: string;
  /** Ammo left as a fraction of the cap (0..1), or null for infinite ammo. */
  ammoFraction: number | null;
}

/** Source of touch input (the on-screen sticks). */
export interface TouchSource {
  /** Current stick state. */
  read(): TouchReading;
  /** Releases held sticks (used when pausing). */
  releaseAll(): void;
}

/** One player's line on the scoreboard. */
export interface ScoreRow {
  id: number;
  name: string;
  score: number;
  kills: number;
  hp: number;
  maxHp: number;
  /** False while the player is down (spectating). */
  alive: boolean;
  connected: boolean;
  isLocal: boolean;
  /** `away` while their tab is idle or hidden, `lost` while their connection is down and the host holds their seat. */
  presence: 'here' | 'away' | 'lost';
}

/** One entry of the build menu: a structure, its price, and whether this player can afford it. */
export interface BuildOption {
  kind: BuildKind;
  label: string;
  cost: number;
  /** Free placements won from loot; placing spends these before money. */
  stock: number;
  affordable: boolean;
}

/** Defence extras for the HUD: money, wave progress, base condition and the build menu. */
export interface DefenceHud {
  /** The wave being fought, or the next one during a break. */
  wave: number;
  phase: 'build' | 'combat';
  /** Whole seconds left in the build break (0 during combat). */
  countdown: number;
  /** Enemies of the current wave still to come plus those alive. */
  remaining: number;
  /** Base condition 0..1. */
  baseFraction: number;
  /** True for a few seconds after enemies hit the base. */
  baseUnderAttack: boolean;
  /** Whole seconds until a dead local player reappears (0 while alive). */
  respawnSeconds: number;
  options: BuildOption[];
}

/** Small, throttled snapshot of state for the React HUD (never per-entity data). */
export interface HudSnapshot {
  mode: GameMode;
  /** Difficulty level of the run (decides which high-score board it belongs to). */
  difficulty: Difficulty;
  /** This player's money (always 0 in Classic). */
  money: number;
  /** Defence HUD data, or null in Classic. */
  defence: DefenceHud | null;
  score: number;
  kills: number;
  multiplier: number;
  streak: number;
  /** Remaining combo window, 0..1. */
  comboFraction: number;
  hp: number;
  maxHp: number;
  weapon: string;
  ammo: string;
  /** One entry per weapon slot for the weapon bar. */
  slots: WeaponSlot[];
  /** Transient banner text (e.g. an unlock), or null. */
  notice: string | null;
  /** True once the match is over (every player is down). */
  gameOver: boolean;
  seconds: number;
  /** This player's id. */
  localId: number;
  /** False while this player is down. */
  localAlive: boolean;
  /** True while this player is down and waiting for a teammate to revive them (the camera stays on their body). */
  localDowned: boolean;
  /** Name of the player being watched while this player is down, or null. */
  spectating: string | null;
  /** Whole seconds a downed local player has left to bleed out (0 when not waiting for a revive). */
  bleedSeconds: number;
  /** Revive progress 0..1 of the downed local player. */
  reviveProgress: number;
  /** Every player's score line, in id order. */
  scoreboard: ScoreRow[];
  /** Someone who is not here right now (minimized, reconnecting), or null. Online matches only. */
  waitingFor: WaitingFor | null;
  /** This player's own link to the host (always fine in a local game). */
  net: NetHud;
  /** Recent join / leave / reconnect notes, oldest first. Online matches only. */
  presence: PresenceNote[];
}

/** Rough quality of a connection, from its round-trip time. */
export type LinkQuality = 'unknown' | 'good' | 'fair' | 'poor';

/** A teammate this screen is waiting for. */
export interface WaitingFor {
  name: string;
  isHost: boolean;
  /** True when their connection dropped (the host holds their seat); false when they are just idle or minimized. */
  dropped: boolean;
  /** Whole seconds since they went away. */
  seconds: number;
  /** For a dropped player: whole seconds before the host gives their seat away. */
  graceSeconds: number;
}

/** This screen's own connection to the host, for the signal badge and the "connection lost" notice. */
export interface NetHud {
  /** Latest round-trip time in ms (0 while unknown or in a local game). */
  pingMs: number;
  quality: LinkQuality;
  /** Fine, browser offline, reconnecting after a drop, or connected but hearing nothing from the host. */
  state: 'ok' | 'offline' | 'reconnecting' | 'stalled';
  /** While offline or reconnecting: whole seconds before this screen gives up. */
  giveUpSeconds: number;
  /** While stalled: whole seconds since the last message from the host. */
  silentSeconds: number;
}

/** A short "Ana joined" style line shown briefly in the HUD. */
export interface PresenceNote {
  /** Unique and increasing: used as the React key so each note animates in once. */
  id: number;
  text: string;
  tone: 'good' | 'bad' | 'info';
}

/** Live loop diagnostics for the dev overlay. */
export interface SessionDebug {
  fps: number;
  zombies: number;
  tick: number;
}

/** What the React screen needs from a session, whether it runs the game locally or follows a host. */
export interface GameSession {
  /** Starts the loop. */
  start(): void;
  /** Stops the loop and drops listeners. */
  stop(): void;
  /** Subscribes to throttled HUD snapshots; returns the unsubscribe function. */
  onState(cb: (s: HudSnapshot) => void): () => void;
  /** Switches control to touch (or back to mouse and keyboard with null). */
  setTouchSource(source: TouchSource | null): void;
  /** Freezes input (and, locally, the simulation), e.g. while a phone is held in portrait. */
  setPaused(paused: boolean): void;
  /** Requests a weapon, as the on-screen weapon buttons do. */
  selectWeapon(id: WeaponId): void;
  /** Defence: queues a build, sell, repair or start-wave command for the next tick (ignored in Classic and online). */
  build(cmd: BuildCommand): void;
  /** Co-op: sends a ping from the touch button (the keyboard path goes through the view's input). Online sessions only. */
  ping?(cmd: PingCommand): void;
  /** Saves the run so it can be continued after a reload. Local sessions only; online matches have nothing to save. */
  persist?(): void;
  /** Starts a new run: locally immediately, online by asking the host (host only). */
  restart(): void;
  /** Loop diagnostics for the dev overlay. */
  getDebug(): SessionDebug;
}
