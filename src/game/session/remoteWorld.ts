import { DEFAULT_DIFFICULTY } from '../../../shared/config/difficulty';
import { BARRELS } from '../../../shared/config/game';
import { NET } from '../../../shared/config/net';
import { ENEMY_KIND_ORDER, type SnapshotMessage } from '../../../shared/protocol/messages';
import type { Barrel, GameEvent, GameState, Pickup, Player, Projectile, Structure, Zombie } from '../../../shared/state/types';

/** An entity that jumps farther than this (m) between snapshots teleported or respawned: do not slide it. */
const SNAP_DISTANCE = 4;

/**
 * Turns the host's snapshots into a render-ready `GameState` with previous positions filled in, so the
 * renderer can interpolate between snapshots exactly as it does between local ticks. The world is
 * drawn one snapshot behind the newest data (about 50 ms), which hides network jitter.
 */
export class RemoteWorld {
  /** The state to render. Replaced entity lists, same object: safe to hold. */
  readonly state: GameState = {
    mode: 'classic',
    // Replaced by the host's mode and difficulty with every snapshot.
    difficulty: DEFAULT_DIFFICULTY,
    base: null,
    structures: [],
    traps: [],
    wave: null,
    tick: 0,
    time: 0,
    rng: { s: 0 },
    players: [],
    zombies: [],
    projectiles: [],
    barrels: [],
    barrelTimer: 0,
    pickups: [],
    pickupTimer: 0,
    nextId: 0,
    gameOver: false,
    events: [],
  };

  /** Ids of players who are not sending input right now (tab minimized, reconnecting). */
  awayIds: ReadonlySet<number> = new Set();

  private appliedAt = 0;
  private received = false;

  /** True once at least one snapshot has been applied. */
  get ready(): boolean {
    return this.received;
  }

  /**
   * Interpolation factor between the previous and the newest snapshot.
   * @param nowMs Current time in milliseconds (same clock as `apply`).
   * @returns 0 right after a snapshot arrived, 1 one snapshot interval later (held there if the next is late).
   */
  alpha(nowMs: number): number {
    const interval = 1000 / NET.snapshotRate;
    return Math.max(0, Math.min(1, (nowMs - this.appliedAt) / interval));
  }

  /**
   * Replaces the world with a new snapshot. Entities that were in the previous snapshot keep their
   * old position as `prevX/prevZ`; new ones, teleporters and everything after a restart start where
   * they are.
   * @param msg Validated snapshot from the host.
   * @param nowMs Current time in milliseconds.
   * @returns The gameplay events carried by the snapshot, to be drawn exactly once.
   */
  apply(msg: SnapshotMessage, nowMs: number): GameEvent[] {
    const s = this.state;
    // A smaller tick than before means the host started a new match: nothing to interpolate from.
    const fresh = !this.received || msg.tick < s.tick;
    const oldPlayers = new Map(s.players.map((p) => [p.id, p]));
    const oldZombies = new Map(s.zombies.map((z) => [z.id, z]));
    const oldProjectiles = new Map(s.projectiles.map((p) => [p.id, p]));

    /**
     * Previous coordinate for an entity: its old position, unless it is new or moved too far.
     * @param old Previous value (undefined for a new entity).
     * @param x New x.
     * @param z New z.
     */
    const prev = (old: { x: number; z: number } | undefined, x: number, z: number): { x: number; z: number } =>
      !fresh && old && Math.hypot(x - old.x, z - old.z) <= SNAP_DISTANCE ? old : { x, z };

    s.players = msg.players.map((sp): Player => {
      const from = prev(oldPlayers.get(sp.id), sp.x, sp.z);
      return {
        id: sp.id,
        connected: sp.connected,
        score: sp.score,
        kills: sp.kills,
        combo: { ...sp.combo },
        unlocked: [...sp.unlocked],
        x: sp.x,
        z: sp.z,
        prevX: from.x,
        prevZ: from.z,
        dirX: sp.dirX,
        dirZ: sp.dirZ,
        hp: sp.hp,
        fireCooldown: 0,
        kickX: 0,
        kickZ: 0,
        weapon: sp.weapon,
        ammo: { ...sp.ammo },
        money: sp.money,
        respawnTimer: sp.respawn,
        ...(sp.buildStock ? { buildStock: { ...sp.buildStock } } : {}),
        downed: sp.downed,
        bleed: sp.bleed,
        reviveProgress: sp.revive,
        revivesLeft: sp.revivesLeft,
      };
    });

    // Defence world: the host decides the mode, the base, the waves and every structure.
    s.mode = msg.mode;
    s.difficulty = msg.difficulty;
    s.base = msg.base ? { ...msg.base } : null;
    s.wave = msg.wave ? { ...msg.wave } : null;
    s.structures = msg.structures.map((st): Structure => ({ ...st, cooldown: 0 }));
    s.traps = msg.traps.map((st): Structure => ({ ...st, cooldown: 0 }));

    const zombies: Zombie[] = [];
    for (const [id, kindIndex, x, z, hp, charge] of msg.zombies) {
      const kind = ENEMY_KIND_ORDER[kindIndex];
      // An unknown kind (a newer host) is skipped rather than crashing the renderer.
      if (!kind) continue;
      const from = prev(oldZombies.get(id), x, z);
      zombies.push({ id, kind, x, z, prevX: from.x, prevZ: from.z, hp, speed: 0, attackCooldown: 0, lastHitBy: 0, blinkTimer: 0, telegraph: charge, shootTimer: 0 });
    }
    s.zombies = zombies;

    s.projectiles = msg.projectiles.map(([id, x, z, vx, vz, radius]): Projectile => {
      const from = prev(oldProjectiles.get(id), x, z);
      return { id, x, z, prevX: from.x, prevZ: from.z, vx, vz, life: 1, radius, damage: 0 };
    });
    s.barrels = msg.barrels.map((b): Barrel => ({ id: b.id, x: b.x, z: b.z, radius: BARRELS.radius, hp: b.hp, fuse: b.fuse, owner: 0 }));
    s.pickups = msg.pickups.map((p): Pickup => ({ id: p.id, x: p.x, z: p.z, life: p.life, kind: p.kind, value: p.value, item: p.item }));

    this.awayIds = new Set(msg.players.filter((p) => p.away).map((p) => p.id));
    s.tick = msg.tick;
    s.time = msg.time;
    s.gameOver = msg.over;
    this.appliedAt = nowMs;
    this.received = true;
    return msg.events;
  }
}
