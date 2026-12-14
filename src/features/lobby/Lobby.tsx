import { useEffect } from 'react';
import { MuteButton } from '../audio/SoundControls';
import { audio } from '../../services/audio/audioEngine';
import { Button } from '../../components/Button';
import { Panel } from '../../components/Panel';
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
 * One roster slot: a player, or an empty seat waiting for someone to join.
 * @param props Slot index and the player in it (undefined for an empty seat).
 */
function Slot({ index, player, isLocal }: { index: number; player: LobbyMessage['players'][number] | undefined; isLocal: boolean }) {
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

/**
 * Waiting room: the four seats, the room code and join links, and (for the host only) the Start button.
 * The room code and the seats sit side by side on wide and landscape-phone screens so nothing scrolls.
 * @param props Lobby state and handlers.
 */
export function Lobby({ lobby, localId, isHost, latencyMs, onStart, onLeave }: LobbyProps) {
  useEffect(() => {
    audio.playMusic('menu');
  }, []);
  const seats = Array.from({ length: lobby.maxPlayers }, (_, i) => lobby.players.find((p) => p.id === i));
  return (
    <main className="relative flex h-full flex-col items-center justify-center overflow-y-auto bg-ink-950 px-4 py-4 short:py-1">
      <MuteButton className="absolute right-3 top-3 z-20" />
      <Panel striped title="Lobby" className="slam-in w-full max-w-3xl">
        <div className="grid gap-5 p-5 short:gap-3 short:p-3 sm:grid-cols-2">
          <section aria-label="Room" className="flex flex-col items-center justify-center gap-2 text-center">
            <p className="font-stat text-sm font-semibold uppercase tracking-widest text-bone-dim">Room code</p>
            <p className="font-display text-[clamp(2.25rem,7vw,3.75rem)] leading-none tracking-[0.2em] text-hazard short:text-4xl">{lobby.roomCode}</p>
            {lobby.joinUrls.length > 0 && (
              <div className="font-stat text-base text-bone-dim">
                <p>Others on your network open:</p>
                <ul className="mt-1 space-y-0.5">
                  {lobby.joinUrls.slice(0, 2).map((u) => (
                    <li key={u} className="select-all break-all font-extrabold text-bone">
                      {u}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section aria-label="Players" className="flex flex-col gap-3 short:gap-2">
            <h2 className="font-stat text-sm font-semibold uppercase tracking-widest text-bone-dim">
              Players {lobby.players.length}/{lobby.maxPlayers}
            </h2>
            <ul className="space-y-1.5 short:space-y-1">
              {seats.map((p, i) => (
                <Slot key={i} index={i} player={p} isLocal={p?.id === localId} />
              ))}
            </ul>
            <div className="flex flex-wrap items-center gap-3 short:gap-2">
              {isHost ? (
                <Button autoFocus variant="primary" onClick={onStart}>
                  Start game
                </Button>
              ) : (
                <p role="status" className="font-stat text-lg text-bone">
                  Waiting for the host to start...
                </p>
              )}
              <Button onClick={onLeave}>Leave room</Button>
              {latencyMs > 0 && <span className="font-stat text-base text-bone-dim">Ping {Math.round(latencyMs)} ms</span>}
            </div>
          </section>
        </div>
      </Panel>
    </main>
  );
}
