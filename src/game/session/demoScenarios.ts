import { DEFENCE, STRUCTURES, type StructureKind, isTrapKind } from '../../../shared/config/defence';
import { BARRELS, PLAYER, type EnemyKind } from '../../../shared/config/game';
import { createState } from '../../../shared/state/createState';
import { debugAddZombie } from '../../../shared/state/debug';
import type { GameState, InputSnapshot } from '../../../shared/state/types';

/** Every demo clip in the Field guide: one per enemy and per Defence building. */
export type DemoId = EnemyKind | StructureKind | 'barrel' | 'base';

/** One staged run of a clip: its own game state and the bot that plays it. */
export interface DemoRun {
  /** The simulated world (the real game state, mutated by `step`). */
  readonly state: GameState;
  /** Seconds of play before the clip loops back to the start. */
  readonly seconds: number;
  /** Camera zoom: the multiplier on the visible height (1 is the in-game framing, smaller is closer; the guide clips are small, so they zoom in). */
  readonly zoom: number;
  /**
   * Decides what the demo player does this tick and may add enemies or props. Called once per tick before `step`.
   * @param t Seconds since the clip started.
   * @returns The player's input.
   */
  tick(t: number): InputSnapshot;
}

/** Fixed seed: a clip is the same scene every time, so the page always shows the same lesson. */
const SEED = 4242;
/** Enemies walk in from this distance (m) along +x; the demo player stands at the origin facing them. */
const SPAWN_X = 15;
/** Where the house is parked in the staged arenas: far west of the playable area. */
const FAR_BASE_X = -200;
/** Seconds of the build break the clip's wave timer is set to: effectively forever, so no wave ever starts. */
const NO_WAVE = 1e9;

/**
 * An empty Defence arena with the demo player at the origin facing +x: no waves, no loose barrels or health
 * boxes, and the house parked far outside the arena. (The game needs a base, because losing it is how a
 * Defence run ends; far away it stays out of the picture, and enemies, which march on the base unless a
 * player is close, walk west straight past the player.)
 * @returns The state.
 */
function emptyArena(): GameState {
  const s = createState(SEED, 1, 'defence', 'intermediate');
  if (s.base) {
    s.base.x = FAR_BASE_X;
    s.base.z = 0;
  }
  s.structures.length = 0;
  s.barrels.length = 0;
  s.barrelTimer = NO_WAVE;
  s.pickupTimer = NO_WAVE;
  if (s.wave) s.wave.timer = NO_WAVE;
  const p = s.players[0];
  p.x = p.prevX = 0;
  p.z = p.prevZ = 0;
  p.dirX = 1;
  p.dirZ = 0;
  return s;
}

/**
 * Puts a structure into the world exactly as a built one would be.
 * @param s State (mutated).
 * @param kind Structure kind.
 * @param x World x.
 * @param z World z.
 */
function place(s: GameState, kind: StructureKind, x: number, z: number): void {
  const def = STRUCTURES[kind];
  // Floor traps live in their own list, and a mine starts armed so the clip needs no waiting.
  (isTrapKind(kind) ? s.traps : s.structures).push({ id: s.nextId++, kind, x, z, radius: def.radius, hp: def.hp, owner: 0, cooldown: 0, angle: 0, heat: 0, overheated: false });
}

/**
 * The input of a calm player standing still: aiming at a point and optionally firing.
 * @param aimX Aim point x.
 * @param aimZ Aim point z.
 * @param fire True to hold the trigger.
 * @param move Optional movement axes.
 * @returns The input.
 */
function input(aimX: number, aimZ: number, fire: boolean, move: { x?: number; z?: number } = {}): InputSnapshot {
  return { moveX: move.x ?? 0, moveZ: move.z ?? 0, aimX, aimZ, fire, selectWeapon: null };
}

/**
 * The enemy closest to the player, or null when there is none.
 * @param s State.
 * @returns The enemy and its distance.
 */
function nearest(s: GameState): { x: number; z: number; d: number } | null {
  const p = s.players[0];
  let best: { x: number; z: number; d: number } | null = null;
  for (const z of s.zombies) {
    const d = Math.hypot(z.x - p.x, z.z - p.z);
    if (!best || d < best.d) best = { x: z.x, z: z.z, d };
  }
  return best;
}

/**
 * A bot that shoots the nearest enemy once it is within range, and otherwise keeps facing the enemy side.
 * @param s State.
 * @param range Shooting range (m).
 * @param enabled False to hold fire (so the clip can show the enemy first).
 * @param move Optional movement axes.
 * @returns The input.
 */
function shooter(s: GameState, range: number, enabled = true, move: { x?: number; z?: number } = {}): InputSnapshot {
  const n = nearest(s);
  if (!n) return input(10, 0, false, move);
  return input(n.x, n.z, enabled && n.d < range, move);
}

/**
 * Starts a one-enemy-at-a-time scene: spawns `kind` whenever the field is empty, up to a time limit.
 * @param s State (mutated).
 * @param kind Enemy to spawn.
 * @param t Seconds since the clip started.
 * @param until Stop spawning after this many seconds.
 * @param z Lane (m) to spawn it in.
 */
function respawnWhenEmpty(s: GameState, kind: EnemyKind, t: number, until: number, z: number): void {
  if (s.zombies.length === 0 && t < until) debugAddZombie(s, kind, SPAWN_X, z);
}

/** The scenes, by clip id. Each call builds a fresh run. */
export const DEMOS: Readonly<Record<DemoId, () => DemoRun>> = {
  walker: () => {
    const state = emptyArena();
    let spawned = 0;
    return {
      state,
      seconds: 14,
      zoom: 0.55,
      tick(t) {
        // A slow trickle of single shamblers, a new one every 3.5 s.
        if (spawned < 4 && t >= spawned * 3.5) {
          debugAddZombie(state, 'walker', SPAWN_X, (spawned % 3) * 3 - 3);
          spawned++;
        }
        return shooter(state, 9);
      },
    };
  },

  runner: () => {
    const state = emptyArena();
    let wave = 0;
    return {
      state,
      seconds: 14,
      zoom: 0.55,
      tick(t) {
        // A walker and a runner start side by side: watch which one arrives first. Fire is held for 4 s to let that show.
        if (wave < 2 && t >= wave * 7) {
          debugAddZombie(state, 'walker', SPAWN_X, -2);
          debugAddZombie(state, 'runner', SPAWN_X, 2);
          wave++;
        }
        const phase = t % 7;
        return shooter(state, 9, phase > 4);
      },
    };
  },

  heavy: () => {
    const state = emptyArena();
    return {
      state,
      seconds: 18,
      zoom: 0.50,
      tick(t) {
        respawnWhenEmpty(state, 'heavy', t, 12, 0);
        // The bot backs away while shooting: a heavy takes many hits and barely flinches.
        const closest = nearest(state);
        return shooter(state, 12, t > 1, { x: closest && closest.d < 8 ? -0.6 : 0 });
      },
    };
  },

  flicker: () => {
    const state = emptyArena();
    return {
      state,
      seconds: 16,
      zoom: 0.55,
      tick(t) {
        if (state.zombies.length === 0 && t < 11) {
          // It blinks only while the player is more than 8 m away, so it starts 11 m out with the blink already charging.
          const id = debugAddZombie(state, 'flicker', 11, 2);
          const z = state.zombies.find((e) => e.id === id);
          if (z) z.blinkTimer = 0;
        }
        // Hold fire while it is far: watch it strobe, vanish and land next to the player; then shoot it.
        const near = nearest(state);
        return shooter(state, 6, near !== null && near.d < 7);
      },
    };
  },

  lobber: () => {
    const state = emptyArena();
    return {
      state,
      seconds: 16,
      zoom: 0.60,
      tick(t) {
        respawnWhenEmpty(state, 'lobber', t, 11, 0);
        // The bot weaves sideways to dodge the throws, and only starts shooting back after 6 s.
        return shooter(state, 16, t > 6, { z: Math.sin(t * 1.7) });
      },
    };
  },

  barricade: () => {
    const state = emptyArena();
    for (const z of [-2.4, 0, 2.4]) place(state, 'barricade', 4.5, z);
    let spawned = 0;
    return {
      state,
      seconds: 18,
      zoom: 0.50,
      tick(t) {
        // Walkers keep coming at the wall and chew on it. The bot holds fire for the first 7 s, then shoots over it
        // (barricades never block your own shots).
        if (spawned < 7 && t >= spawned * 1.8) {
          debugAddZombie(state, 'walker', SPAWN_X, ((spawned % 3) - 1) * 2);
          spawned++;
        }
        return shooter(state, 11, t > 7);
      },
    };
  },

  mgTurret: () => {
    const state = emptyArena();
    place(state, 'mgTurret', 2.5, 2.4);
    let spawned = 0;
    return {
      state,
      seconds: 18,
      zoom: 0.58,
      tick(t) {
        // A steady stream: the turret does all the shooting, and runs hot enough to overheat and cool.
        if (t < 13 && t >= spawned * 0.55) {
          debugAddZombie(state, 'walker', SPAWN_X + 1, ((spawned * 3) % 9) - 4);
          spawned++;
        }
        return shooter(state, 0, false);
      },
    };
  },

  rocketTurret: () => {
    const state = emptyArena();
    place(state, 'rocketTurret', 2.5, 2.4);
    let groups = 0;
    return {
      state,
      seconds: 18,
      zoom: 0.68,
      tick(t) {
        // Tight clumps of walkers: one rocket takes out the whole clump.
        if (groups < 3 && t >= groups * 5.5) {
          for (let i = 0; i < 7; i++) debugAddZombie(state, 'walker', SPAWN_X + 4 + (i % 3) * 0.9, -1.5 + Math.floor(i / 3) * 0.9);
          groups++;
        }
        return shooter(state, 0, false);
      },
    };
  },

  spikes: () => {
    const state = emptyArena();
    // Two columns of spike plates across the three lanes the walkers use: a line that funnels and punishes.
    for (const x of [4.5, 6.3]) for (const z of [-1.8, 0, 1.8]) place(state, 'spikes', x, z);
    let spawned = 0;
    return {
      state,
      seconds: 18,
      zoom: 0.55,
      tick(t) {
        // The player holds fire: the spikes wear the shamblers down as they cross, and they crawl while they do.
        if (spawned < 8 && t >= spawned * 1.3) {
          debugAddZombie(state, 'walker', SPAWN_X, ((spawned % 3) - 1) * 1.8);
          spawned++;
        }
        return shooter(state, 0, false);
      },
    };
  },

  mine: () => {
    const state = emptyArena();
    // A line of mines down the middle lane: each goes off under the first enemy of a clump and takes the clump with it.
    for (const x of [3.6, 7.2, 10.8]) place(state, 'mine', x, 0);
    let groups = 0;
    return {
      state,
      seconds: 18,
      zoom: 0.62,
      tick(t) {
        if (groups < 3 && t >= 1 + groups * 5) {
          for (let i = 0; i < 5; i++) debugAddZombie(state, 'walker', SPAWN_X + (i % 2) * 0.9, -0.9 + Math.floor(i / 2) * 0.9);
          groups++;
        }
        return shooter(state, 0, false);
      },
    };
  },

  barrel: () => {
    const state = emptyArena();
    let waves = 0;
    return {
      state,
      seconds: 16,
      zoom: 0.55,
      tick(t) {
        // A barrel stands between the player and a clump of walkers; the bot waits until they reach it, then shoots it.
        if (waves < 2 && t >= waves * 8) {
          state.barrels.length = 0;
          state.barrels.push({ id: state.nextId++, x: 8, z: 0, radius: BARRELS.radius, hp: BARRELS.hp, fuse: -1, owner: 0, bought: true });
          for (let i = 0; i < 6; i++) debugAddZombie(state, 'walker', SPAWN_X + (i % 3) * 0.9, -1 + Math.floor(i / 3) * 1.2);
          waves++;
        }
        const barrel = state.barrels[0];
        if (!barrel || barrel.fuse !== -1) return shooter(state, 12);
        const near = state.zombies.filter((z) => Math.hypot(z.x - barrel.x, z.z - barrel.z) < 3.4).length;
        return input(barrel.x, barrel.z, near >= 3);
      },
    };
  },

  base: () => {
    const state = createState(SEED, 1, 'defence', 'intermediate');
    state.structures.length = 0;
    state.barrels.length = 0;
    state.barrelTimer = NO_WAVE;
    state.pickupTimer = NO_WAVE;
    if (state.wave) state.wave.timer = NO_WAVE;
    // The house starts about half damaged, so the scuffs, cracks and smoke from the guide are visible.
    if (state.base) state.base.hp = Math.round(state.base.maxHp * 0.5);
    const p = state.players[0];
    p.x = p.prevX = -DEFENCE.base.radius - 2.2;
    p.z = p.prevZ = 0;
    p.dirX = 1;
    p.dirZ = 0;
    let spawned = 0;
    return {
      state,
      seconds: 18,
      zoom: 0.50,
      tick(t) {
        // Zombies march on the house from the east and chew on it; the bot only starts shooting them after 9 s.
        if (spawned < 6 && t >= spawned * 1.6) {
          debugAddZombie(state, 'walker', SPAWN_X, ((spawned % 3) - 1) * 2);
          spawned++;
        }
        return shooter(state, 13, t > 9);
      },
    };
  },
};

/** The player's health the demo restores every tick: the bot can be hit (it shows the hit effects) but never dies. */
export const DEMO_PLAYER_HP = PLAYER.maxHp;

/** Display order of the clips, for tests and for the guide pages. */
export const DEMO_IDS: readonly DemoId[] = Object.keys(DEMOS) as DemoId[];
