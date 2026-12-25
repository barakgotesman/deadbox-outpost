import { roomKindInfo, type RoomKind } from './roomKind';

/** Badge colours per room type: cloud is the warm accent, LAN the bone neutral, peer-to-peer muted (filled chips, no outline). */
const TONE: Readonly<Record<RoomKind, string>> = {
  cloud: 'bg-hazard text-ink-950',
  lan: 'bg-bone text-ink-950',
  p2p: 'bg-ink-700 text-bone',
};

/** Props for {@link RoomKindBadge} and {@link RoomKindNote}. */
interface RoomKindProps {
  kind: RoomKind;
}

/**
 * Small badge naming the room type (LAN, Cloud, P2P), used on room rows and next to the room code.
 * @param props The room type.
 */
export function RoomKindBadge({ kind }: RoomKindProps) {
  return (
    <span className={`inline-block shrink-0 px-1.5 font-display text-xs uppercase leading-5 ${TONE[kind]}`}>{roomKindInfo(kind).badge}</span>
  );
}

/**
 * The room type as one quiet line (badge, title and what it means for the players), with no box around
 * it: shown on the Open / Join room form and in the lobby so nobody has to guess where the game runs.
 * @param props The room type.
 */
export function RoomKindNote({ kind }: RoomKindProps) {
  const info = roomKindInfo(kind);
  return (
    <p className="flex items-start gap-2 text-left font-stat text-sm leading-snug text-bone-dim">
      <RoomKindBadge kind={kind} />
      <span>
        <span className="font-extrabold text-bone">{info.title}.</span> {info.detail}
      </span>
    </p>
  );
}
