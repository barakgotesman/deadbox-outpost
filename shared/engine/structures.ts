import { BARREL_BUILD, DEFENCE, STRUCTURES, TRAPS, isTrapKind, type BuildKind } from '../config/defence';
import { ARENA_HALF_SIZE, BARRELS, PLAYER } from '../config/game';
import type { BuildCommand, GameState, Player, Structure } from '../state/types';
import { OBSTACLES } from './arena';

/** Why a placement was refused. */
export type PlaceFailure = 'mode' | 'dead' | 'unknown' | 'invalid' | 'far' | 'blocked' | 'money' | 'limit';

/** Outcome of a placement check: where the structure would really go (snapped to the grid), or why not. */
export type PlaceResult = { ok: true; x: number; z: number; cost: number; free: boolean } | { ok: false; reason: PlaceFailure };

/**
 * Snaps a coordinate to the build grid.
 * @param v World coordinate.
 * @returns The nearest grid line (never -0).
 */
export function snapToGrid(v: number): number {
  return Math.round(v / DEFENCE.gridSize) * DEFENCE.gridSize + 0;
}

/**
 * Checks whether a player could place a structure at a point right now. Pure and shared: the simulation uses it
 * to accept or refuse a command, and the renderer uses it to colour the placement ghost green or red, so the
 * preview can never disagree with what the game does.
 * @param state Game state (not mutated).
 * @param player Who is placing (must be alive and have the money).
 * @param kind Structure to place.
 * @param x Requested world x (snapped to the grid).
 * @param z Requested world z (snapped to the grid).
 * @returns The snapped position and cost, or the reason it is refused.
 */
export function canPlace(state: GameState, player: Player, kind: BuildKind, x: number, z: number): PlaceResult {
  const isBarrel = kind === 'barrel';
  const def = isBarrel ? BARREL_BUILD : (STRUCTURES as Partial<Record<string, (typeof STRUCTURES)[keyof typeof STRUCTURES]>>)[kind];
  if (!def) return { ok: false, reason: 'unknown' };
  if (state.mode !== 'defence' || !state.base) return { ok: false, reason: 'mode' };
  if (player.hp <= 0) return { ok: false, reason: 'dead' };
  const trap = isTrapKind(kind);
  const full = isBarrel ? boughtBarrels(state) >= DEFENCE.maxBoughtBarrels : trap ? state.traps.length >= DEFENCE.maxTraps : state.structures.length >= DEFENCE.maxStructures;
  if (full) return { ok: false, reason: 'limit' };
  if (!Number.isFinite(x) || !Number.isFinite(z)) return { ok: false, reason: 'invalid' };
  const sx = snapToGrid(x);
  const sz = snapToGrid(z);
  const edge = ARENA_HALF_SIZE - 2;
  if (Math.abs(sx) > edge || Math.abs(sz) > edge) return { ok: false, reason: 'far' };
  if (Math.hypot(sx - player.x, sz - player.z) > DEFENCE.buildReach) return { ok: false, reason: 'far' };

  if (Math.hypot(sx - state.base.x, sz - state.base.z) < state.base.radius + def.radius) return { ok: false, reason: 'blocked' };
  for (const o of OBSTACLES) if (Math.hypot(sx - o.x, sz - o.z) < o.radius + def.radius) return { ok: false, reason: 'blocked' };
  for (const b of state.barrels) if (b.fuse !== -2 && Math.hypot(sx - b.x, sz - b.z) < b.radius + def.radius) return { ok: false, reason: 'blocked' };
  // One structure per grid cell. Neighbours are allowed to overlap slightly, which is how a row of barricades seals.
  for (const s of state.structures) if (Math.hypot(sx - s.x, sz - s.z) < DEFENCE.gridSize * 0.9) return { ok: false, reason: 'blocked' };
  for (const s of state.traps) if (Math.hypot(sx - s.x, sz - s.z) < DEFENCE.gridSize * 0.9) return { ok: false, reason: 'blocked' };
  // Nobody may be standing where something solid would appear. A floor trap is flat and walked over, so it is fine.
  if (!trap) {
    for (const p of state.players) {
      if (p.hp > 0 && Math.hypot(sx - p.x, sz - p.z) < PLAYER.radius + def.radius) return { ok: false, reason: 'blocked' };
    }
  }
  // Free placements won from loot are spent before any money.
  const free = (player.buildStock?.[kind] ?? 0) > 0;
  if (!free && player.money < def.cost) return { ok: false, reason: 'money' };
  return { ok: true, x: sx, z: sz, cost: free ? 0 : def.cost, free };
}

/**
 * Counts barrels bought by players that still stand (map barrels are not counted; they refill on their own).
 * @param state Game state.
 * @returns The number of standing barrels flagged `bought`.
 */
function boughtBarrels(state: GameState): number {
  return state.barrels.filter((b) => b.fuse !== -2 && b.bought === true).length;
}

/**
 * Applies a player's build command. Anything invalid (too far, no money, not yours...) is silently ignored,
 * so a network client can never do more than the rules allow.
 * @param state Game state (mutated).
 * @param player The player issuing the command.
 * @param cmd The command.
 */
export function applyBuild(state: GameState, player: Player, cmd: BuildCommand): void {
  if (state.mode !== 'defence' || !state.base || player.hp <= 0) return;
  switch (cmd.kind) {
    case 'place': {
      const r = canPlace(state, player, cmd.structure, cmd.x, cmd.z);
      if (!r.ok) return;
      if (r.free && player.buildStock) player.buildStock[cmd.structure] = (player.buildStock[cmd.structure] ?? 0) - 1;
      player.money -= r.cost;
      if (cmd.structure === 'barrel') {
        // A bought barrel is an ordinary map barrel: shootable, explosive, chain-reacting, credited to its last shooter.
        state.barrels.push({ id: state.nextId++, x: r.x, z: r.z, radius: BARRELS.radius, hp: BARRELS.hp, fuse: -1, owner: player.id, bought: true });
        state.events.push({ type: 'built', player: player.id, structure: 'barrel', x: r.x, z: r.z });
        return;
      }
      const def = STRUCTURES[cmd.structure];
      const placed = {
        id: state.nextId++,
        kind: cmd.structure,
        x: r.x,
        z: r.z,
        radius: def.radius,
        hp: def.hp,
        owner: player.id,
        // A new turret takes a moment to spin up before its first shot; a new mine takes a moment to arm.
        cooldown: cmd.structure === 'mine' ? TRAPS.mine.armSeconds : 0.6,
        angle: 0,
        heat: 0,
        overheated: false,
      };
      (isTrapKind(cmd.structure) ? state.traps : state.structures).push(placed);
      state.events.push({ type: 'built', player: player.id, structure: cmd.structure, x: r.x, z: r.z });
      return;
    }
    case 'sell': {
      const list = state.structures.some((o) => o.id === cmd.id) ? state.structures : state.traps;
      const s = list.find((o) => o.id === cmd.id);
      // Only the builder can sell, and only when standing close.
      if (!s || s.owner !== player.id || !withinReach(player, s)) return;
      const refund = Math.floor(STRUCTURES[s.kind].cost * DEFENCE.sellRefund);
      player.money += refund;
      list.splice(list.indexOf(s), 1);
      state.events.push({ type: 'sold', player: player.id, x: s.x, z: s.z, refund });
      return;
    }
    case 'repair': {
      repair(state, player, cmd.id);
      return;
    }
    case 'startWave': {
      // Skip the rest of a break; ignored while a wave is already running.
      if (state.wave && state.wave.phase === 'build') state.wave.timer = 0;
      return;
    }
  }
}

/**
 * Whether a player is close enough to touch a circle (build reach plus the circle's own size).
 * @param player The player.
 * @param c The structure or base.
 * @returns True within reach.
 */
function withinReach(player: Player, c: { x: number; z: number; radius: number }): boolean {
  return Math.hypot(player.x - c.x, player.z - c.z) <= DEFENCE.buildReach + c.radius;
}

/**
 * Repairs a structure by one chunk (a fraction of its max HP), paying per hit point restored. With too little money
 * it repairs as much as the player can afford. Anyone may repair anyone's structure. The base cannot be repaired
 * for money: it only recovers a little between waves, so protecting it is the whole game.
 * @param state Game state (mutated).
 * @param player The paying player.
 * @param id Structure id (anything that is not a structure, including the base, is ignored).
 */
function repair(state: GameState, player: Player, id: number): void {
  const target: Structure | undefined = state.structures.find((o) => o.id === id) ?? state.traps.find((o) => o.id === id);
  if (!target || !withinReach(player, target)) return;
  const maxHp = STRUCTURES[target.kind].hp;
  const missing = maxHp - target.hp;
  if (missing <= 0) return;
  const heal = Math.floor(Math.min(missing, maxHp * DEFENCE.repairChunk, player.money / DEFENCE.repairCostPerHp));
  if (heal <= 0) return;
  player.money -= Math.ceil(heal * DEFENCE.repairCostPerHp);
  target.hp += heal;
  state.events.push({ type: 'repaired', player: player.id, x: target.x, z: target.z });
}
