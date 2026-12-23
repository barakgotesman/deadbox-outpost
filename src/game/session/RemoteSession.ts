import { MAX_FRAME_DELTA, WEAPONS, WEAPON_ORDER, type WeaponId } from '../../../shared/config/game';
import { HUD_SNAPSHOT_INTERVAL } from '../../../shared/config/render';
import type { ServerMessage } from '../../../shared/protocol/messages';
import type { BuildCommand, GameEvent, InputSnapshot, PingCommand } from '../../../shared/state/types';
import type { HostClient } from '../../net/hostClient';
import { readAdaptiveInput } from '../../services/audio/adaptiveAudio';
import { audio } from '../../services/audio/audioEngine';
import { buildHudSnapshot } from './hudSnapshot';
import { PresenceTracker, readNetHud } from './netStatus';
import { RemoteWorld } from './remoteWorld';
import { applyTouchInput } from './applyTouchInput';
import type { GameSession, GameView, HudSnapshot, SessionDebug, TouchSource } from './types';

/** Seconds an unlock banner stays up. */
const NOTICE_SECONDS = 3;
/** Input is sent at most this often (ms): about 30 per second, well inside the host's limit. */
const SEND_INTERVAL_MS = 33;

/** Input that stands still and does nothing (used while paused or without a world to read). */
const NEUTRAL: InputSnapshot = { moveX: 0, moveZ: 0, aimX: 0, aimZ: 0, fire: false, selectWeapon: null };

/**
 * Plays a match that runs on the host: it sends this player's input, receives authoritative snapshots
 * and renders them (one snapshot behind, interpolated). It has no simulation of its own, so what the
 * player sees is exactly what the host decided. The loop lives outside React, like the local session.
 */
export class RemoteSession implements GameSession {
  private readonly world = new RemoteWorld();
  private readonly listeners = new Set<(s: HudSnapshot) => void>();
  private readonly names: Map<number, string>;
  /** Tracks who is idle, dropped or gone, for the "waiting for" notice and the join / leave notes. */
  private readonly presence: PresenceTracker;
  private pendingEvents: GameEvent[] = [];
  private pendingSelect: WeaponId | null = null;
  private pendingBuild: BuildCommand | null = null;
  /** A ping waiting to go out with the next input message (a one-shot like `pendingBuild`). */
  private pendingPing: PingCommand | null = null;
  private unsubscribe: (() => void) | null = null;
  private rafId = 0;
  private running = false;
  private lastTime = 0;
  private fps = 60;
  private hudTimer = 0;
  private notice: string | null = null;
  private noticeTimer = 0;
  private touch: TouchSource | null = null;
  private paused = false;
  private seq = 0;
  private lastSentAt = -Infinity;
  private lastFire = false;

  /**
   * @param view Renderer-facing interface.
   * @param client Open connection to the host (already joined).
   * @param localId This player's id, from the host's `welcome`.
   * @param initialNames Player names known from the lobby.
   */
  constructor(
    private readonly view: GameView,
    private readonly client: HostClient,
    private readonly localId: number,
    initialNames: ReadonlyMap<number, string>,
  ) {
    this.names = new Map(initialNames);
    this.presence = new PresenceTracker(localId, initialNames);
    view.setLocalPlayer?.(localId);
    view.setPlayerNames?.(this.names);
  }

  /** Starts listening to the host and drawing. Safe to call once. */
  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.unsubscribe = this.client.onMessage((m) => this.handle(m));
    this.rafId = requestAnimationFrame(this.frame);
  }

  /** Stops drawing and listening. The connection itself belongs to whoever created it. */
  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.listeners.clear();
  }

  /** Asks the host to start a new match (only the host's request is honoured). */
  restart(): void {
    this.client.send({ t: 'start' });
  }

  /**
   * Switches control to touch: sticks drive movement; aim and fire are automatic unless overridden.
   * @param source Touch source, or null for mouse and keyboard.
   */
  setTouchSource(source: TouchSource | null): void {
    this.touch = source;
  }

  /**
   * Stops sending input (the character stands still). The match itself keeps running on the host.
   * @param paused True to hold still.
   */
  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) this.touch?.releaseAll();
  }

  /**
   * Requests a weapon, as the on-screen weapon buttons do.
   * @param id Weapon to equip (the host ignores it if it is locked).
   */
  selectWeapon(id: WeaponId): void {
    this.pendingSelect = id;
  }

  /**
   * Queues a Defence command (place, sell, repair, start wave) to go out with the next input message.
   * The host's simulation validates range, money, space and ownership.
   * @param cmd The command.
   */
  build(cmd: BuildCommand): void {
    this.pendingBuild = cmd;
  }

  /**
   * Queues a ping (from the touch button) to go out with the next input message. The host clamps the point and
   * limits how often a player can ping.
   * @param cmd The ping.
   */
  ping(cmd: PingCommand): void {
    this.pendingPing = cmd;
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
    return { fps: this.fps, zombies: this.world.state.zombies.length, tick: this.world.state.tick };
  }

  /**
   * Reacts to a host message: snapshots update the world, lobby messages update names.
   * @param m Validated host message.
   */
  private handle(m: ServerMessage): void {
    if (m.t === 'snap') {
      const before = this.world.state.tick;
      const events = this.world.apply(m, performance.now());
      this.presence.onAway(this.world.awayIds, performance.now());
      // The tick going backwards means the host started a new match: clear old blood and scorch marks.
      if (this.world.state.tick < before) this.view.reset();
      for (const e of events) {
        this.pendingEvents.push(e);
        if (e.type === 'unlock' && e.player === this.localId) {
          this.notice = `${WEAPONS[e.weapon].label} UNLOCKED - equipped (slot ${WEAPON_ORDER.indexOf(e.weapon) + 1})`;
          this.noticeTimer = NOTICE_SECONDS;
          this.hudTimer = HUD_SNAPSHOT_INTERVAL;
        }
        if (e.type === 'gameOver') this.hudTimer = HUD_SNAPSHOT_INTERVAL;
      }
    } else if (m.t === 'lobby') {
      this.names.clear();
      for (const p of m.players) {
        this.names.set(p.id, p.name);
      }
      this.presence.onLobby(m.players, performance.now());
      this.view.setPlayerNames?.(this.names);
      this.hudTimer = HUD_SNAPSHOT_INTERVAL;
    }
  }

  /**
   * One animation frame: read input and send it, then draw the newest world, interpolated.
   * @param now High-resolution timestamp in ms.
   */
  private readonly frame = (now: number): void => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.frame);
    const dt = Math.min((now - this.lastTime) / 1000, MAX_FRAME_DELTA);
    this.lastTime = now;
    if (dt > 0) this.fps += (1 / dt - this.fps) * 0.1;

    this.sendInput(now);
    if (!this.world.ready) return;

    const events = this.pendingEvents;
    this.pendingEvents = [];
    this.view.draw(this.world.state, this.world.alpha(performance.now()), events, dt);
    audio.handleEvents(events, this.world.state.players[this.localId] ?? null, this.localId);
    audio.updateAdaptive(readAdaptiveInput(this.world.state, this.localId), dt);

    if (this.noticeTimer > 0) {
      this.noticeTimer -= dt;
      if (this.noticeTimer <= 0) this.notice = null;
    }
    this.hudTimer += dt;
    if (this.hudTimer >= HUD_SNAPSHOT_INTERVAL) {
      this.hudTimer = 0;
      const snap = buildHudSnapshot(this.world.state, this.localId, (id) => this.nameOf(id), this.notice, {
        net: this.netHud(now),
        waitingFor: this.presence.waitingFor(now),
        presence: this.presence.currentNotes(now),
        presenceOf: (id) => this.presence.presenceOf(id),
      });
      for (const cb of this.listeners) cb(snap);
    }
  };

  /**
   * Reads this frame's input (keyboard and mouse, or touch) and sends it to the host at a steady rate,
   * and immediately when the trigger changes or a weapon is requested.
   * @param now Frame timestamp in ms.
   */
  private sendInput(now: number): void {
    const base = this.view.readInput();
    if (base.selectWeapon) this.pendingSelect = base.selectWeapon;
    // A click-to-build from the renderer is a one-shot: held until it is sent, never repeated.
    if (base.build) this.pendingBuild = base.build;
    if (base.ping) this.pendingPing = base.ping;
    const me = this.world.state.players.find((p) => p.id === this.localId);
    let input = base;
    if (this.paused || !me) input = NEUTRAL;
    else if (this.touch) input = applyTouchInput(this.touch.read(), base, me, this.world.state.zombies);

    const urgent = input.fire !== this.lastFire || this.pendingSelect !== null || this.pendingBuild !== null || this.pendingPing !== null;
    if (!urgent && now - this.lastSentAt < SEND_INTERVAL_MS) return;
    this.lastSentAt = now;
    this.lastFire = input.fire;
    this.client.send({
      t: 'input',
      seq: ++this.seq,
      moveX: input.moveX,
      moveZ: input.moveZ,
      aimX: input.aimX,
      aimZ: input.aimZ,
      fire: input.fire,
      weapon: this.pendingSelect,
      build: this.pendingBuild,
      ping: this.pendingPing,
    });
    this.pendingSelect = null;
    this.pendingBuild = null;
    this.pendingPing = null;
  }

  /**
   * State of this screen's own connection for the signal badge and the connection notice.
   * @param now Frame timestamp in ms.
   */
  private netHud(now: number): HudSnapshot['net'] {
    return readNetHud({
      latencyMs: this.client.latencyMs,
      silentMs: now - this.client.lastMessageAt,
      reconnecting: this.client.reconnecting,
      reconnectSecondsLeft: this.client.reconnectSecondsLeft,
      browserOnline: typeof navigator === 'undefined' || navigator.onLine,
    });
  }

  /**
   * Display name for a player id.
   * @param id Player id.
   */
  private nameOf(id: number): string {
    return this.names.get(id) ?? `Player ${id + 1}`;
  }
}
