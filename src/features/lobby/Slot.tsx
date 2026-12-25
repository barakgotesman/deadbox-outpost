import { PLAYER_COLORS } from '../../../shared/config/render';
import type { LobbyMessage } from '../../../shared/protocol/messages';
import { PingReadout } from './PingReadout';

/** Props for {@link Slot}. */
interface SlotProps {
  /** Seat number; it picks the player's colour. */
  index: number;
  /** The player in the seat, or undefined for an empty one. */
  player: LobbyMessage['players'][number] | undefined;
  isLocal: boolean;
  /** This player's round-trip time to the host in ms (0 while not measured yet). */
  pingMs: number;
}

/**
 * One roster row: colour, name, host marker and ping, or a quiet "open seat". Rows have no boxes; the
 * list draws a hairline between them.
 * @param props Slot index, the player in it and their ping.
 */
export function Slot({ index, player, isLocal, pingMs }: SlotProps) {
  if (!player) {
    return (
      <li className="flex items-center gap-3 py-2 text-bone-dim/70 short:py-1">
        <span className="h-3.5 w-3.5 shrink-0 border-2 border-dashed border-ink-700" aria-hidden="true" />
        <span className="font-stat text-lg font-semibold uppercase tracking-wide">Open seat</span>
      </li>
    );
  }
  return (
    <li className="flex items-center gap-3 py-2 short:py-1">
      <span className="h-3.5 w-3.5 shrink-0" style={{ background: PLAYER_COLORS[index % PLAYER_COLORS.length].css }} aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate font-stat text-xl font-extrabold uppercase tracking-wide text-bone">
        {player.name}
        {isLocal && <span className="ml-2 text-base font-semibold text-bone-dim">(you)</span>}
        {player.isHost && <span className="ml-2 font-display text-xs tracking-wider text-hazard">Host</span>}
      </span>
      {player.connected ? <PingReadout ms={pingMs} /> : <span className="font-stat text-base font-extrabold uppercase tracking-wider text-blood">Away</span>}
    </li>
  );
}
