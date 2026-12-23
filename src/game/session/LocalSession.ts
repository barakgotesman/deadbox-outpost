import {
  DEFAULT_SEED,
  MAX_CATCHUP_STEPS,
  MAX_FRAME_DELTA,
  TICK_DT,
  WEAPONS,
  WEAPON_ORDER,
  type WeaponId,
} from '../../../shared/config/game';
import { DEFAULT_DIFFICULTY, type Difficulty } from '../../../shared/config/difficulty';
import { CROWD_CAPACITY, DEBUG_STRESS_COUNT, HUD_SNAPSHOT_INTERVAL } from '../../../shared/config/render';
import { STRUCTURES } from '../../../shared/config/defence';
import { DEV_FLAGS, DEV_MONEY } from '../../dev/flags';
import { readAdaptiveInput } from '../../services/audio/adaptiveAudio';
import { audio } from '../../services/audio/audioEngine';
import { saveRun } from '../../storage/runSave';
import { buildHudSnapshot } from './hudSnapshot';
import { applyTouchInput } from './applyTouchInput';
import type { GameSession, GameView, HudSnapshot, SessionDebug, TouchSource } from './types';
import { debugSpawn, debugUnlockAll } from '../../../shared/state/debug';
import { createState } from '../../../shared/state/createState';
import { step } from '../../../shared/state/step';
import type { BuildCommand, GameEvent, GameMode, GameState, InputSnapshot } from '../../../shared/state/types';

// Types used to live here; re-exported so existing imports keep working.
export type { GameView, HudSnapshot, SessionDebug, TouchSource, WeaponSlot } from './types';

/** Seconds an unlock banner stays up. */
const NOTICE_SECONDS = 3;
/** Seconds the "base under attack" warning lingers after the last hit on the base (game time). */
const BASE_ALERT_SECONDS = 4;

/**
 * Runs the shared simulation in the browser with a fixed timestep and renders with interpolation.
 * The loop lives outside React; the HUD gets a throttled snapshot via `onState`.
 */
export class LocalSession implements GameSession {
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
  /** A build, sell, repair or start-wave command waiting for the next tick (one-shot, like a weapon select). */
  private pendingBuild: BuildCommand | null = null;
  /** Game time of the last enemy hit on the base, for the HUD warning. */
  private lastBaseHit = -Infinity;
  private readonly mode: GameMode;
  private readonly difficulty: Difficulty;
  private notice: string | null = null;
  private touch: TouchSource | null = null;
  private paused = false;
  private noticeTimer = 0;

  /**
   * @param view Renderer-facing interface.
   * @param seed RNG seed for the run.
   * @param initial Saved state to continue from; null starts a fresh run.
   * @param mode Mode of a fresh run; a continued run keeps the mode it was saved with.
   * @param difficulty Difficulty of a fresh run; a continued run keeps the level it was saved with.
   */
  constructor(
    private readonly view: GameView,
    private readonly seed: number = DEFAULT_SEED,
    initial: GameState | null = null,
    mode: GameMode = 'classic',
    difficulty: Difficulty = DEFAULT_DIFFICULTY,
  ) {
    this.mode = initial?.mode ?? mode;
    this.difficulty = initial?.difficulty ?? difficulty;
    this.state = initial ?? this.newState(seed);
  }

  /** Saves the run to browser storage (it is serialised immediately: the state is mutated every tick). */
  persist(): void {
    saveRun(this.state);
  }

  /**
   * Creates a run's initial state. In dev, `?arsenal=1` starts with every weapon unlocked.
   * @param seed RNG seed.
   */
  private newState(seed: number): GameState {
    const s = createState(seed, 1, this.mode, this.difficulty);
    // Dev flag `?hurt`: start with everything badly damaged, to look at cracks, soot and smoke.
    if (DEV_FLAGS.hurt && s.base) {
      s.base.hp = s.base.maxHp * 0.3;
      s.structures.forEach((st, i) => (st.hp = STRUCTURES[st.kind].hp * [0.65, 0.4, 0.15][i % 3]));
    }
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
    this.pendingBuild = null;
    this.lastBaseHit = -Infinity;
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
   * Queues a Defence command (place, sell, repair or start wave) for the next tick. The simulation validates it.
   * @param cmd The command.
   */
  build(cmd: BuildCommand): void {
    this.pendingBuild = cmd;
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
    // A click-to-build from the renderer is a one-shot too: hold it until a tick runs, and never replay it.
    if (fresh.build) this.pendingBuild = fresh.build;
    this.sendInput({ ...fresh, build: null, ping: null });
    if (this.view.consumeStressRequest()) debugSpawn(this.state, DEBUG_STRESS_COUNT, CROWD_CAPACITY);

    // Dev flag `?money`: nothing ever costs anything, so the build menu can be tried freely.
    if (DEV_FLAGS.infiniteMoney) for (const p of this.state.players) p.money = Math.max(p.money, DEV_MONEY);

    this.accumulator += dt;
    let steps = 0;
    while (this.accumulator >= TICK_DT && steps < MAX_CATCHUP_STEPS) {
      step(this.state, { ...this.input, selectWeapon: this.pendingSelect, build: this.pendingBuild }, TICK_DT);
      this.pendingSelect = null;
      this.pendingBuild = null;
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
      } else if (e.type === 'waveStart') {
        this.notice = `WAVE ${e.wave} - HOLD THE LINE`;
        this.noticeTimer = NOTICE_SECONDS;
        this.hudTimer = HUD_SNAPSHOT_INTERVAL;
      } else if (e.type === 'waveClear') {
        this.notice = `WAVE ${e.wave} CLEARED - +$${e.bonus}`;
        this.noticeTimer = NOTICE_SECONDS;
        this.hudTimer = HUD_SNAPSHOT_INTERVAL;
      } else if (e.type === 'structureHit' && e.base) {
        this.lastBaseHit = this.state.time;
      }
    }
    if (this.noticeTimer > 0) {
      this.noticeTimer -= dt;
      if (this.noticeTimer <= 0) this.notice = null;
    }

    this.view.draw(this.state, this.accumulator / TICK_DT, this.pendingEvents, dt);
    audio.handleEvents(this.pendingEvents, this.state.players[0] ?? null, 0);
    audio.updateAdaptive(readAdaptiveInput(this.state, 0), dt);

    this.hudTimer += dt;
    const over = this.pendingEvents.some((e) => e.type === 'gameOver');
    if (this.hudTimer >= HUD_SNAPSHOT_INTERVAL || over) {
      this.hudTimer = 0;
      this.emit();
    }
  };

  /**
   * Overlays touch input on the device input (sticks move; auto-aim and auto-fire at the nearest enemy).
   * @param base Input read from the renderer (mouse/keyboard).
   */
  private applyTouch(base: InputSnapshot): InputSnapshot {
    if (!this.touch) return base;
    return applyTouchInput(this.touch.read(), base, this.state.players[0], this.state.zombies);
  }

  /** Pushes a HUD snapshot to subscribers. */
  private emit(): void {
    // The local player is always player 0 in a local session.
    const underAttack = this.state.time - this.lastBaseHit < BASE_ALERT_SECONDS;
    const snap = buildHudSnapshot(this.state, 0, () => 'You', this.notice, { baseUnderAttack: underAttack });
    for (const cb of this.listeners) cb(snap);
  }
}
