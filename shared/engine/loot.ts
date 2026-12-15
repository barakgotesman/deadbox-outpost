import { BUILD_ORDER, type BuildKind } from '../config/defence';
import { DIFFICULTY } from '../config/difficulty';
import { LOOT, PICKUPS, PLAYER, WEAPONS, WEAPON_ORDER, type EnemyKind, type WeaponId } from '../config/game';
import type { GameState, Pickup, PickupKind, Player } from '../state/types';
import { nextFloat } from './rng';

/**
 * Picks one key from a weight table using the seeded RNG.
 * @param state Game state (RNG advances once).
 * @param table Candidate keys with their relative weights (zero or negative weights never win).
 * @returns The chosen key, or null when every weight is zero.
 */
function pickWeighted<K extends string>(state: GameState, table: readonly (readonly [K, number])[]): K | null {
  let total = 0;
  for (const [, w] of table) total += Math.max(0, w);
  if (total <= 0) return null;
  let roll = nextFloat(state.rng) * total;
  for (const [key, w] of table) {
    roll -= Math.max(0, w);
    if (roll < 0) return key;
  }
  return table[table.length - 1][0];
}

/**
 * Rolls whether a dead zombie drops loot and, if so, what. Uses only the seeded RNG so runs stay deterministic.
 * The chance and the value both scale with difficulty: harder levels drop less often but richer loot.
 * @param state Game state (RNG advances; a pickup may be added, recycling the oldest drop at the cap).
 * @param kind The enemy that died.
 * @param x Where it died.
 * @param z Where it died.
 * @param killer The player credited with the kill (ammo drops are for a weapon they own).
 */
export function rollLoot(state: GameState, kind: EnemyKind, x: number, z: number, killer: Player): void {
  const diff = DIFFICULTY[state.difficulty];
  if (nextFloat(state.rng) >= LOOT.chance[kind] * diff.dropRate) return;

  const w = LOOT.weights[state.mode];
  const spareGuns = killer.unlocked.filter((id): id is WeaponId => WEAPONS[id].maxAmmo !== null);
  const drop = pickWeighted<PickupKind>(state, [
    ['health', w.health],
    // Ammo needs a gun that uses it; with only the pistol it is not offered.
    ['ammo', spareGuns.length > 0 ? w.ammo : 0],
    ['cash', w.cash],
    ['build', w.build],
  ]);
  if (!drop) return;

  const pickup: Pickup = { id: state.nextId++, x, z, life: LOOT.lifetime, kind: drop };
  if (drop === 'health') {
    pickup.value = Math.max(1, Math.round(LOOT.health * diff.lootValue));
  } else if (drop === 'cash') {
    pickup.value = Math.max(1, Math.round(LOOT.cash * diff.lootValue));
  } else if (drop === 'ammo') {
    const gun = spareGuns[Math.min(spareGuns.length - 1, Math.floor(nextFloat(state.rng) * spareGuns.length))];
    pickup.item = gun;
    pickup.value = Math.max(1, Math.round((WEAPONS[gun].maxAmmo ?? 0) * LOOT.ammoFraction * diff.lootValue));
  } else {
    const entries = BUILD_ORDER.map((id): readonly [BuildKind, number] => [id, LOOT.build[id]?.weight ?? 0]);
    const item = pickWeighted<BuildKind>(state, entries);
    if (!item) return;
    pickup.item = item;
    pickup.value = Math.max(1, Math.round(LOOT.build[item].count * diff.lootValue));
  }

  // Recycle the oldest dropped loot when the map is full. Timed health boxes carry no `kind` and are left alone.
  const loot = state.pickups.filter((p) => p.kind !== undefined);
  if (loot.length >= LOOT.maxActive) state.pickups.splice(state.pickups.indexOf(loot[0]), 1);
  state.pickups.push(pickup);
}

/**
 * Whether a player could use a pickup right now (a full-health player does not waste a health drop).
 * @param pk The pickup.
 * @param p The player.
 * @returns True if collecting it would help.
 */
export function canUseLoot(pk: Pickup, p: Player): boolean {
  if (p.hp <= 0) return false;
  return (pk.kind ?? 'health') !== 'health' || p.hp < PLAYER.maxHp;
}

/**
 * Applies a collected pickup to a player and reports what it gave.
 * @param pk The pickup being collected.
 * @param p The collecting player (mutated: hp, ammo, money or build stock).
 * @returns The HP restored for health, otherwise the loot kind, item and amount for the `loot` event.
 */
export function applyLoot(pk: Pickup, p: Player): { healed: number } | { kind: Exclude<PickupKind, 'health'>; item: string; amount: number } {
  const kind = pk.kind ?? 'health';
  if (kind === 'health') {
    const healed = Math.min(pk.value ?? PICKUPS.healAmount, PLAYER.maxHp - p.hp);
    p.hp += healed;
    return { healed };
  }
  const value = pk.value ?? 1;
  if (kind === 'cash') {
    p.money += value;
    return { kind, item: 'cash', amount: value };
  }
  const item = pk.item ?? '';
  if (kind === 'ammo') {
    const gun = WEAPON_ORDER.find((id) => id === item);
    const max = gun ? WEAPONS[gun].maxAmmo : null;
    if (gun && max !== null) p.ammo[gun] = Math.min(max, p.ammo[gun] + value);
    return { kind, item, amount: value };
  }
  const stock = (p.buildStock ??= {});
  const id = BUILD_ORDER.find((b) => b === item);
  if (id) stock[id] = (stock[id] ?? 0) + value;
  return { kind, item, amount: value };
}
