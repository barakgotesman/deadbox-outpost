import { PLAYER_COLORS } from '../../../shared/config/render';
import type { LobbyMessage } from '../../../shared/protocol/messages';

/** Props for {@link Lobby}. */
interface LobbyProps {
  lobby: LobbyMessage;
  /** This player's id. */
  localId: number;
  isHost: boolean;
  /** Round-trip time to the host in ms (0 while unknown). */
  latencyMs: number;
  onStart: () => void;
  onLeave: () => void;
}

/**
 * Waiting room: who is here, where others can join, and (for the host only) the Start button.
 * @param props Lobby state and handlers.
 */
export function Lobby({ lobby, localId, isHost, latencyMs, onStart, onLeave }: LobbyProps) {
  return (
    <main className="flex h-full flex-col items-center overflow-y-auto bg-gradient-to-b from-emerald-950 to-black text-white">
      {/* `m-auto` centres the content when it fits and lets it scroll from the top when it does not. */}
      <div className="m-auto flex flex-col items-center gap-5 px-4 py-6 short:gap-3 short:py-3">
      <h1 className="text-4xl font-black tracking-widest text-amber-400">LOBBY</h1>

      <section aria-label="Room" className="text-center">
        <p className="text-sm text-emerald-200">Room code</p>
        <p className="font-mono text-5xl font-black tracking-[0.3em] text-white">{lobby.roomCode}</p>
        {lobby.joinUrls.length > 0 && (
          <div className="mt-3 text-sm text-emerald-100">
            <p>Others on your network open:</p>
            <ul className="mt-1 space-y-0.5">
              {lobby.joinUrls.map((u) => (
                <li key={u} className="select-all font-mono text-base font-bold text-amber-300">
                  {u}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section aria-label="Players" className="w-full max-w-sm">
        <h2 className="mb-2 text-sm uppercase tracking-wider text-emerald-200">
          Players {lobby.players.length}/{lobby.maxPlayers}
        </h2>
        <ul className="space-y-1.5">
          {lobby.players.map((p) => (
            <li key={p.id} className="flex items-center gap-3 rounded bg-white/10 px-3 py-2">
              <span className="h-4 w-4 shrink-0 rounded-sm" style={{ background: PLAYER_COLORS[p.id % PLAYER_COLORS.length].css }} aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate font-bold">
                {p.name}
                {p.id === localId && <span className="ml-2 text-xs font-normal text-emerald-200">(you)</span>}
              </span>
              {p.isHost && <span className="rounded bg-amber-500 px-2 py-0.5 text-xs font-black text-black">HOST</span>}
            </li>
          ))}
        </ul>
      </section>

      <div className="flex flex-col items-center gap-2">
        {isHost ? (
          <button
            autoFocus
            onClick={onStart}
            className="rounded bg-amber-500 px-10 py-3 text-xl font-bold text-black outline-offset-4 hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-white"
          >
            START GAME
          </button>
        ) : (
          <p role="status" className="text-emerald-100">
            Waiting for the host to start...
          </p>
        )}
        <button
          onClick={onLeave}
          className="rounded bg-white/15 px-6 py-2 font-bold hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-white"
        >
          Leave room
        </button>
        {latencyMs > 0 && <p className="text-xs text-emerald-200/70">Ping {Math.round(latencyMs)} ms</p>}
      </div>
      </div>
    </main>
  );
}
