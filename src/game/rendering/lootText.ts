import { BARREL_BUILD, STRUCTURES, type StructureKind } from '../../../shared/config/defence';
import { WEAPONS, type WeaponId } from '../../../shared/config/game';
import type { GameEvent } from '../../../shared/state/types';

/** A `loot` game event. */
type LootEvent = Extract<GameEvent, { type: 'loot' }>;

/**
 * Builds the floating text shown when auto-loot picks something up, e.g. "+12 SHOTGUN AMMO" or "+$40".
 * @param e The loot event.
 * @returns The text and its CSS colour.
 */
export function lootText(e: LootEvent): { text: string; color: string } {
  if (e.kind === 'cash') return { text: `+$${Math.round(e.amount)}`, color: '#ffd23a' };
  if (e.kind === 'ammo') {
    const gun = WEAPONS[e.item as WeaponId] as (typeof WEAPONS)[WeaponId] | undefined;
    return { text: `+${Math.round(e.amount)} ${gun?.label ?? ''} AMMO`.replace('  ', ' '), color: '#f2c230' };
  }
  const def = e.item === 'barrel' ? BARREL_BUILD : (STRUCTURES[e.item as StructureKind] as (typeof STRUCTURES)[StructureKind] | undefined);
  return { text: `+${Math.round(e.amount)} ${def?.label ?? 'BUILD'}`, color: '#4ad8ff' };
}
