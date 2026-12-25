import { useEffect, useState } from 'react';
import { DIFFICULTY, DIFFICULTY_ORDER, type Difficulty } from '../../../shared/config/difficulty';
import type { GameMode } from '../../../shared/state/types';
import { MuteButton } from '../audio/SoundControls';
import { audio } from '../../services/audio/audioEngine';
import { Button } from '../../components/Button';
import { TextButton } from '../../components/TextButton';
import { Panel } from '../../components/Panel';
import type { LobbyMessage } from '../../../shared/protocol/messages';
import type { RoomKind } from '../online/roomKind';
import { RoomKindNote } from '../online/RoomKindBadge';
import { ChoiceRow } from './ChoiceRow';
import { ShareButtons } from './ShareButtons';
import { Slot } from './Slot';

/** Props for {@link Lobby}. */
interface LobbyProps {
  lobby: LobbyMessage;
  /** This player's id. */
  localId: number;
  isHost: boolean;
  /** Round-trip time to the host in ms (0 while unknown). */
  latencyMs: number;
  /** Where the room runs (LAN, cloud server or the host's tab), shown under the code. */
  roomKind: RoomKind | null;
  /** Mode and difficulty to preselect for the host (from the setup dialog); defaults to what the room holds. */
  initialMode?: GameMode;
  initialDifficulty?: Difficulty;
  /** Starts the match with the mode and difficulty the host picked. */
  onStart: (mode: GameMode, difficulty: Difficulty) => void;
  onLeave: () => void;
}

/** The four difficulty levels as selectable options. */
const DIFFICULTY_CHOICES: readonly { id: Difficulty; label: string }[] = DIFFICULTY_ORDER.map((id) => ({ id, label: DIFFICULTY[id].label }));

/** Labels for the two game modes. */
const MODES: readonly { id: GameMode; label: string }[] = [
  { id: 'classic', label: 'Classic' },
  { id: 'defence', label: 'Defence' },
];

/**
 * Waiting room: the four seats with each player's ping, the room code and join links, and (for the host
 * only) the Start button. Leave room is a danger button in the title bar, away from Start.
 * The room code and the seats sit side by side on wide and landscape-phone screens so nothing scrolls.
 * @param props Lobby state and handlers.
 */
export function Lobby({ lobby, localId, isHost, latencyMs, roomKind, initialMode, initialDifficulty, onStart, onLeave }: LobbyProps) {
  useEffect(() => {
    audio.playMusic('menu');
  }, []);
  // The host's pick; it starts from what the room already holds (the last match's choice).
  const [mode, setMode] = useState<GameMode>(initialMode ?? lobby.mode);
  const [difficulty, setDifficulty] = useState<Difficulty>(initialDifficulty ?? lobby.difficulty);
  const shownMode = isHost ? mode : lobby.mode;
  const shownDifficulty = isHost ? difficulty : lobby.difficulty;
  const seats = Array.from({ length: lobby.maxPlayers }, (_, i) => lobby.players.find((p) => p.id === i));
  return (
    <main className="relative flex h-full flex-col items-center justify-center overflow-y-auto bg-ink-950 px-4 py-4 short:py-1">
      <MuteButton className="absolute right-3 top-3 z-20" />
      <Panel
        striped
        title={
          // Leaving is a danger action, so it is a red text link in the corner, far from Start game.
          <span className="flex items-center gap-4">
            <TextButton tone="danger" onClick={onLeave} className="text-sm">
              ‹ Leave room
            </TextButton>
            <span>Lobby</span>
          </span>
        }
        className="slam-in w-full max-w-3xl"
      >
        <div className="grid gap-5 p-5 short:gap-3 short:p-3 sm:grid-cols-2">
          <section aria-label="Room" className="flex flex-col items-center justify-center gap-2 text-center">
            <p className="font-stat text-sm font-semibold uppercase tracking-widest text-bone-dim">Room code</p>
            <p className="font-display text-[clamp(2.25rem,7vw,3.75rem)] leading-none tracking-[0.2em] text-hazard short:text-4xl">{lobby.roomCode}</p>
            <ShareButtons code={lobby.roomCode} />
            {roomKind && <RoomKindNote kind={roomKind} />}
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
            <ul className="divide-y divide-ink-700/60">
              {seats.map((p, i) => (
                // Your own ping is read live from your connection; everyone else's is what they report to the host.
                <Slot key={i} index={i} player={p} isLocal={p?.id === localId} pingMs={p?.id === localId ? latencyMs : (p?.ping ?? 0)} />
              ))}
            </ul>
            <div className="flex flex-col gap-1.5">
              <ChoiceRow label="Mode" options={MODES} value={shownMode} onChange={isHost ? setMode : undefined} />
              <ChoiceRow label="Level" options={DIFFICULTY_CHOICES} value={shownDifficulty} onChange={isHost ? setDifficulty : undefined} />
            </div>
            <div className="flex flex-wrap items-center gap-3 short:gap-2">
              {isHost ? (
                <Button autoFocus variant="primary" onClick={() => onStart(mode, difficulty)}>
                  Start game
                </Button>
              ) : (
                <p role="status" className="font-stat text-lg text-bone">
                  Waiting for the host to start...
                </p>
              )}
            </div>
          </section>
        </div>
      </Panel>
    </main>
  );
}
