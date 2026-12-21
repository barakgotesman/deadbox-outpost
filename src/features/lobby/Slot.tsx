import { PLAYER_COLORS } from '../../../shared/config/render';
import type { LobbyMessage } from '../../../shared/protocol/messages';

/** Props for {@link Slot}. */
interface SlotProps {
  /** Seat number; it picks the player's colour. */
  index: number;
  /** The player in the seat, or undefined for an empty one. */
  player: LobbyMessage['players'][number] | undefined;
  isLocal: boolean;
}

/**
 * One roster slot: a player, or an empty seat waiting for someone to join.
 * @param props Slot index and the player in it.
 */
export function Slot({ index, player, isLocal }: SlotProps) {
  if (!player) {
    return (
      <li className="flex items-center gap-3 border-[3px] border-dashed border-ink-700 px-3 py-1.5 text-bone-dim short:py-0.5">
        <span className="h-4 w-4 shrink-0 border-2 border-ink-700" aria-hidden="true" />
        <span className="font-stat text-lg font-semibold uppercase tracking-wide">Waiting for player</span>
      </li>
    );
  }
  return (
    <li className="flex items-center gap-3 border-[3px] border-black bg-ink-800 px-3 py-1.5 shadow-crate-in short:py-0.5">
      <span className="h-4 w-4 shrink-0 border-2 border-black" style={{ background: PLAYER_COLORS[index % PLAYER_COLORS.length].css }} aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate font-stat text-xl font-extrabold uppercase tracking-wide text-bone">
        {player.name}
        {isLocal && <span className="ml-2 text-base font-semibold text-bone-dim">(you)</span>}
      </span>
      {player.isHost && <span className="border-2 border-black bg-hazard px-2 font-display text-xs text-ink-950">Host</span>}
      {!player.connected && <span className="font-stat text-base font-extrabold uppercase tracking-wider text-blood">Away</span>}
    </li>
  );
}
