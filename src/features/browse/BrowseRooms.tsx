import { Button } from '../../components/Button';
import { Panel } from '../../components/Panel';
import type { BrowsedRoom } from '../../net/roomBrowser';
import { joinPath, listNote, pingQuality, pingText, roomDetails, roomState, sortRooms, sourceSummary } from './browseRules';
import { useRoomBrowser } from './useRoomBrowser';

/** Text colour per ping quality. */
const PING_TONE = { good: 'text-lime', ok: 'text-hazard', poor: 'text-blood', unknown: 'text-bone-dim' } as const;

/** Badge colours per room state. */
const STATE_TONE = { Open: 'bg-lime text-ink-950', Full: 'bg-ink-700 text-bone', 'In match': 'bg-ember text-ink-950' } as const;

/** Props for {@link BrowseRooms}. */
interface BrowseRoomsProps {
  /** Goes to the join screen for a room (the path carries the code). */
  onJoin: (path: string) => void;
  /** Opens the host form. */
  onHost: () => void;
  onBack: () => void;
}

/**
 * One room in the list: type (LAN or server), host and code, mode, players, state, ping and Join.
 * @param props The room and the join handler.
 */
function RoomRow({ room, onJoin }: { room: BrowsedRoom; onJoin: (path: string) => void }) {
  const state = roomState(room);
  const details = roomDetails(room);
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-1 border-[3px] border-black bg-ink-800 px-3 py-2 shadow-crate">
      <span className={`w-16 shrink-0 border-2 border-black px-1 text-center font-display text-xs uppercase text-ink-950 ${room.kind === 'lan' ? 'bg-bone' : 'bg-hazard'}`}>
        {room.kind === 'lan' ? 'LAN' : 'Server'}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-stat text-xl font-extrabold text-bone">
          {room.hostName} <span className="font-display text-base tracking-[0.2em] text-hazard">{room.code}</span>
        </span>
        {details && <span className="block font-stat text-sm text-bone-dim">{details}</span>}
      </span>
      <span className="font-stat text-lg text-bone" aria-label="Players">
        {room.players}/{room.maxPlayers}
      </span>
      <span className={`border-2 border-black px-2 font-stat text-sm font-bold uppercase ${STATE_TONE[state]}`}>{state}</span>
      <span className={`w-16 text-right font-stat text-lg font-bold ${PING_TONE[pingQuality(room.pingMs)]}`} aria-label="Ping">
        {pingText(room.pingMs)}
      </span>
      <Button disabled={!room.open} onClick={() => onJoin(joinPath(room))} aria-label={`Join ${room.hostName}'s room ${room.code}`}>
        Join
      </Button>
    </li>
  );
}

/**
 * The Browse rooms page: every room this page can reach (the LAN host's room when a LAN host served the
 * page, and the game server's public rooms), refreshed every few seconds, each with its ping.
 * @param props Join, host and back handlers.
 */
export function BrowseRooms({ onJoin, onHost, onBack }: BrowseRoomsProps) {
  const { result, loading, refresh } = useRoomBrowser();
  const rooms = result ? sortRooms(result) : [];
  const note = listNote(result, rooms.length);
  return (
    <main className="flex h-full flex-col items-center justify-center overflow-y-auto bg-ink-950 px-4 py-4 short:py-1">
      <Panel title="Browse rooms" className="slam-in w-full max-w-3xl">
        <div className="flex flex-col gap-3 p-5 short:gap-2 short:p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 font-stat text-base text-bone-dim">
            <span>{result ? sourceSummary(result) : ''}</span>
            <Button variant="quiet" onClick={refresh} disabled={loading}>
              {loading ? 'Refreshing...' : 'Refresh'}
            </Button>
          </div>
          {rooms.length > 0 && (
            <ul className="flex flex-col gap-2" aria-label="Rooms">
              {rooms.map((r) => (
                <RoomRow key={`${r.kind}-${r.code}`} room={r} onJoin={onJoin} />
              ))}
            </ul>
          )}
          {note && (
            <p role="status" className="font-stat text-lg leading-tight text-bone-dim">
              {note}
            </p>
          )}
          <div className="flex flex-wrap gap-3 short:gap-2">
            <Button variant="primary" onClick={onHost}>
              Host a game
            </Button>
            <Button onClick={onBack}>Back</Button>
          </div>
        </div>
      </Panel>
    </main>
  );
}
