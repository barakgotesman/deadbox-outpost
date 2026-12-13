import type { WeaponId } from '../../../shared/config/game';
import type { GameEvent, GameState, InputSnapshot } from '../../../shared/state/types';
import type { TouchReading } from '../touch/touchReading';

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
}

/** Small, throttled snapshot of state for the React HUD (never per-entity data). */
export interface HudSnapshot {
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
  /** Name of the player being watched while this player is down, or null. */
  spectating: string | null;
  /** Whole seconds a downed local player has left to bleed out (0 when not waiting for a revive). */
  bleedSeconds: number;
  /** Revive progress 0..1 of the downed local player. */
  reviveProgress: number;
  /** Every player's score line, in id order. */
  scoreboard: ScoreRow[];
  /** Someone who is not here right now (minimized, reconnecting), or null. LAN matches only. */
  waitingFor: { name: string; isHost: boolean } | null;
  /** This player's own link to the host: fine, reconnecting after a drop, or silent for a while. */
  link: 'ok' | 'reconnecting' | 'stalled';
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
  /** Starts a new run: locally immediately, online by asking the host (host only). */
  restart(): void;
  /** Loop diagnostics for the dev overlay. */
  getDebug(): SessionDebug;
}
