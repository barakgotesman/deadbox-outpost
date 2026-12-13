import {
  AUTO_AIM,
  COMBO,
  DEFAULT_SEED,
  MAX_CATCHUP_STEPS,
  MAX_FRAME_DELTA,
  PLAYER,
  TICK_DT,
  WEAPONS,
  WEAPON_ORDER,
  type WeaponId,
} from '../../../shared/config/game';
import { CROWD_CAPACITY, DEBUG_STRESS_COUNT, HUD_SNAPSHOT_INTERVAL, TOUCH_UI } from '../../../shared/config/render';
import { nearestTarget } from '../../../shared/engine/targeting';
import type { TouchReading } from '../touch/TouchInput';
import { debugSpawn, debugUnlockAll } from '../../../shared/state/debug';
import { createState } from '../../../shared/state/createState';
import { step } from '../../../shared/state/step';
import type { GameEvent, GameState, InputSnapshot } from '../../../shared/state/types';

/** What the session needs from a renderer; keeps the session free of Three.js types. */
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

/** Seconds an unlock banner stays up. */
const NOTICE_SECONDS = 3;

/** Source of touch input (the on-screen sticks). */
export interface TouchSource {
  /** Current stick state. */
  read(): TouchReading;
  /** Releases held sticks (used when pausing). */
  releaseAll(): void;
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
  gameOver: boolean;
  seconds: number;
}

/** Live loop diagnostics for the dev overlay. */
export interface SessionDebug {
  fps: number;
  zombies: number;
  tick: number;
}

/**
 * Runs the shared simulation in the browser with a fixed timestep and renders with interpolation.
 * The loop lives outside React; the HUD gets a throttled snapshot via `onState`.
 */
export class LocalSession {
  private state: GameState;
  private rafId = 0;
  private running = false;
  private lastTime = 0;
  private accumulator = 0;
  private hudTimer = 0;
  private fps = 60;
  private input: InputSnapshot = { moveX: 0, moveZ: 0, aimX: 0, aimZ: -1, fire: false, selectWeapon: null };
  private readonly listeners = new Set<(s: HudSnapshot) => void>();
  private pendingEvents: GameEvent[] = [];
  private pendingSelect: WeaponId | null = null;
  private notice: string | null = null;
  private touch: TouchSource | null = null;
  private paused = false;
  private noticeTimer = 0;

  /**
   * @param view Renderer-facing interface.
   * @param seed RNG seed for the run.
   * @param initial Saved state to continue from; null starts a fresh run.
   */
  constructor(
    private readonly view: GameView,
    private readonly seed: number = DEFAULT_SEED,
    initial: GameState | null = null,
  ) {
    this.state = initial ?? this.newState(seed);
  }

  /** Live simulation state for saving. Serialise it immediately; it is mutated every tick. */
  exportState(): GameState {
    return this.state;
  }

  /**
   * Creates a run's initial state. In dev, `?arsenal=1` starts with every weapon unlocked.
   * @param seed RNG seed.
   */
  private newState(seed: number): GameState {
    const s = createState(seed);
    if (import.meta.env.DEV && new URLSearchParams(window.location.search).has('arsenal')) debugUnlockAll(s);
    return s;
  }

  /** Starts the loop. Safe to call once; a second call is ignored. */
  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.frame);
  }

  /** Stops the loop and drops listeners. */
  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    this.listeners.clear();
  }

  /** Starts a fresh run with a new seed. */
  restart(): void {
    this.state = this.newState((this.seed + this.state.tick + 1) >>> 0);
    this.accumulator = 0;
    this.pendingEvents = [];
    this.pendingSelect = null;
    this.notice = null;
    this.view.reset();
    this.emit();
  }

  /**
   * Switches control to touch: sticks drive movement, and aim/fire are automatic unless overridden.
   * @param source Touch source, or null for mouse and keyboard.
   */
  setTouchSource(source: TouchSource | null): void {
    this.touch = source;
  }

  /**
   * Pauses or resumes the simulation (used while a phone is held in portrait).
   * @param paused True to freeze.
   */
  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) this.touch?.releaseAll();
    // Skip the time spent paused so resuming does not trigger a catch-up burst.
    this.lastTime = performance.now();
    this.accumulator = 0;
  }

  /**
   * Requests a weapon, as the on-screen weapon buttons do.
   * @param id Weapon to equip (ignored by the simulation if locked).
   */
  selectWeapon(id: WeaponId): void {
    this.pendingSelect = id;
  }

  /**
   * Latest input to apply on upcoming ticks.
   * @param input Input snapshot.
   */
  sendInput(input: InputSnapshot): void {
    this.input = input;
  }

  /**
   * Subscribes to throttled HUD snapshots.
   * @param cb Listener.
   * @returns Unsubscribe function.
   */
  onState(cb: (s: HudSnapshot) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  /** Loop diagnostics for the dev overlay. */
  getDebug(): SessionDebug {
    return { fps: this.fps, zombies: this.state.zombies.length, tick: this.state.tick };
  }

  /**
   * One animation frame: read input, run fixed ticks, render interpolated.
   * @param now High-resolution timestamp in ms.
   */
  private readonly frame = (now: number): void => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.frame);

    // Clamp so a stalled tab does not trigger a huge catch-up burst on return.
    const dt = Math.min((now - this.lastTime) / 1000, MAX_FRAME_DELTA);
    this.lastTime = now;
    if (dt > 0) this.fps += (1 / dt - this.fps) * 0.1;

    if (this.paused) {
      // Frozen: no input and no ticks, but let leftover shake, flash and recoil fade out instead of
      // freezing mid-shot behind the pause menu.
      this.view.draw(this.state, 0, [], dt, true);
      return;
    }
    const fresh = this.applyTouch(this.view.readInput());
    // A weapon key press is a one-shot; hold it until a tick actually runs so it is never lost on a 0-tick frame.
    if (fresh.selectWeapon) this.pendingSelect = fresh.selectWeapon;
    this.sendInput(fresh);
    if (this.view.consumeStressRequest()) debugSpawn(this.state, DEBUG_STRESS_COUNT, CROWD_CAPACITY);

    this.accumulator += dt;
    let steps = 0;
    while (this.accumulator >= TICK_DT && steps < MAX_CATCHUP_STEPS) {
      step(this.state, { ...this.input, selectWeapon: this.pendingSelect }, TICK_DT);
      this.pendingSelect = null;
      this.accumulator -= TICK_DT;
      steps++;
    }
    // If we hit the step cap, discard the backlog: slowing down beats spiralling.
    if (steps === MAX_CATCHUP_STEPS) this.accumulator = 0;

    // Hand events to the view, then clear so they are processed exactly once.
    const events = this.state.events;
    this.pendingEvents = events.slice();
    events.length = 0;

    for (const e of this.pendingEvents) {
      if (e.type === 'unlock') {
        this.notice = `${WEAPONS[e.weapon].label} UNLOCKED - equipped (slot ${WEAPON_ORDER.indexOf(e.weapon) + 1})`;
        this.noticeTimer = NOTICE_SECONDS;
        this.hudTimer = HUD_SNAPSHOT_INTERVAL;
      }
    }
    if (this.noticeTimer > 0) {
      this.noticeTimer -= dt;
      if (this.noticeTimer <= 0) this.notice = null;
    }

    this.view.draw(this.state, this.accumulator / TICK_DT, this.pendingEvents, dt);

    this.hudTimer += dt;
    const over = this.pendingEvents.some((e) => e.type === 'gameOver');
    if (this.hudTimer >= HUD_SNAPSHOT_INTERVAL || over) {
      this.hudTimer = 0;
      this.emit();
    }
  };

  /**
   * Overlays touch input on the device input: sticks move the player; the aim point follows the
   * manual stick when dragged, otherwise the nearest enemy in range (auto-aim and auto-fire).
   * @param base Input read from the renderer (mouse/keyboard).
   */
  private applyTouch(base: InputSnapshot): InputSnapshot {
    if (!this.touch) return base;
    const t = this.touch.read();
    const p = this.state.players[0];
    let aimX = p.x + p.dirX * TOUCH_UI.manualAimDistance;
    let aimZ = p.z + p.dirZ * TOUCH_UI.manualAimDistance;
    let fire = false;
    if (t.aiming) {
      aimX = p.x + t.aimDirX * TOUCH_UI.manualAimDistance;
      aimZ = p.z + t.aimDirZ * TOUCH_UI.manualAimDistance;
      fire = true;
    } else {
      const target = nearestTarget(this.state.zombies, p.x, p.z, AUTO_AIM.range);
      if (target) {
        aimX = target.x;
        aimZ = target.z;
        fire = true;
      }
    }
    return { moveX: t.moveX, moveZ: t.moveZ, aimX, aimZ, fire, selectWeapon: base.selectWeapon };
  }

  /**
   * Ammo label for a weapon.
   * @param id Weapon.
   */
  private ammoText(id: WeaponId): string {
    return WEAPONS[id].startAmmo === null ? 'INF' : String(this.state.players[0].ammo[id]);
  }

  /**
   * Ammo as a fraction of the weapon cap.
   * @param id Weapon.
   * @returns 0..1, or null when the weapon has infinite ammo.
   */
  private ammoFraction(id: WeaponId): number | null {
    const max = WEAPONS[id].maxAmmo;
    return max === null ? null : Math.min(1, this.state.players[0].ammo[id] / max);
  }

  /** Pushes a HUD snapshot to subscribers. */
  private emit(): void {
    const s = this.state;
    // The local player is always player 0 in a local session.
    const me = s.players[0];
    const snap: HudSnapshot = {
      score: me.score,
      kills: me.kills,
      multiplier: me.combo.multiplier,
      streak: me.combo.streak,
      comboFraction: Math.min(1, me.combo.timer / COMBO.window),
      hp: me.hp,
      maxHp: PLAYER.maxHp,
      weapon: WEAPONS[me.weapon].label,
      ammo: this.ammoText(me.weapon),
      slots: WEAPON_ORDER.map((id, i) => ({
        id,
        key: i + 1,
        label: WEAPONS[id].label,
        unlocked: me.unlocked.includes(id),
        active: me.weapon === id,
        ammo: this.ammoText(id),
        ammoFraction: this.ammoFraction(id),
      })),
      notice: this.notice,
      gameOver: s.gameOver,
      seconds: s.time,
    };
    for (const cb of this.listeners) cb(snap);
  }
}
