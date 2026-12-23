import { TRAPS } from '../config/defence';
import type { GameState, Structure } from '../state/types';

/** How a mine's blast reaches enemies: position, radius, centre damage, share left at the edge, shove, and the player credited. */
export type BlastFn = (x: number, z: number, radius: number, damage: number, minFraction: number, knockback: number, ownerId: number) => void;

/**
 * How much of its walking speed an enemy keeps at a point: spikes slow everything standing on them. Pass the trap
 * list only when it is not empty (the caller checks), since this runs once per enemy per tick.
 * @param traps Floor traps.
 * @param x World x of the enemy.
 * @param z World z of the enemy.
 * @returns A speed multiplier in (0, 1].
 */
export function trapSlow(traps: readonly Structure[], x: number, z: number): number {
  for (const t of traps) {
    if (t.kind === 'spikes' && Math.hypot(x - t.x, z - t.z) < t.radius) return TRAPS.spikes.slowFactor;
  }
  return 1;
}

/**
 * Runs every floor trap for one tick, before the enemies move and die so their kills are paid the same tick.
 * Spikes hurt each enemy on the plate and wear out doing it; a mine arms after a delay and then blows up under the
 * first enemy that comes close. Worn spikes and spent mines are removed. Trap damage is credited to the owner but,
 * like a turret's, earns money only: no score, combo or unlock.
 * @param state Game state (mutated).
 * @param dt Tick length.
 * @param blast Applies a blast to enemies (the same one the barrels and rocket turrets use).
 */
export function updateTraps(state: GameState, dt: number, blast: BlastFn): void {
  const traps = state.traps;
  if (traps.length === 0) return;
  let write = 0;
  for (const t of traps) {
    const keep = t.kind === 'spikes' ? tickSpikes(state, t, dt) : t.kind === 'mine' ? tickMine(state, t, dt, blast) : true;
    if (keep) traps[write++] = t;
  }
  traps.length = write;
}

/**
 * One tick of a spike plate: damages the enemies on it and wears down.
 * @param state Game state (enemies are damaged).
 * @param t The spike plate (its `hp` is its durability).
 * @param dt Tick length.
 * @returns False when it has worn out and should be removed.
 */
function tickSpikes(state: GameState, t: Structure, dt: number): boolean {
  const { damagePerSecond, wearPerDamage } = TRAPS.spikes;
  for (const z of state.zombies) {
    if (z.hp <= 0 || Math.hypot(z.x - t.x, z.z - t.z) >= t.radius) continue;
    // Never charge the plate for more damage than the enemy had left.
    const dealt = Math.min(z.hp, damagePerSecond * dt);
    z.hp -= dealt;
    z.lastHitBy = t.owner;
    z.lastHitTurret = true;
    t.hp -= dealt * wearPerDamage;
  }
  if (t.hp > 0) return true;
  state.events.push({ type: 'structureDestroyed', structure: 'spikes', x: t.x, z: t.z });
  return false;
}

/**
 * One tick of a mine: counts down its arming delay, lights its beacon when armed, and detonates under an enemy.
 * @param state Game state.
 * @param t The mine (`cooldown` is the arming time left; `heat` is 1 once armed).
 * @param dt Tick length.
 * @param blast Applies the blast to enemies.
 * @returns False when it has gone off and should be removed.
 */
function tickMine(state: GameState, t: Structure, dt: number, blast: BlastFn): boolean {
  if (t.cooldown > 0) {
    t.cooldown -= dt;
    t.heat = 0;
    return true;
  }
  t.heat = 1;
  const { triggerRadius, blastRadius, damage, minFraction, knockback } = TRAPS.mine;
  const triggered = state.zombies.some((z) => z.hp > 0 && Math.hypot(z.x - t.x, z.z - t.z) < triggerRadius);
  if (!triggered) return true;
  state.events.push({ type: 'explosion', x: t.x, z: t.z, radius: blastRadius });
  blast(t.x, t.z, blastRadius, damage, minFraction, knockback, t.owner);
  return false;
}
