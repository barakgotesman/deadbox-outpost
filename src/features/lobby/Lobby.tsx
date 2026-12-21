import { useEffect, useRef, useState } from 'react';
import { DIFFICULTY, DIFFICULTY_ORDER, type Difficulty } from '../../../shared/config/difficulty';
import type { GameMode } from '../../../shared/state/types';
import { MuteButton } from '../audio/SoundControls';
import { audio } from '../../services/audio/audioEngine';
import { Button } from '../../components/Button';
import { Panel } from '../../components/Panel';
import { PLAYER_COLORS } from '../../../shared/config/render';
import type { LobbyMessage } from '../../../shared/protocol/messages';
import { pingQuality } from '../../game/session/netStatus';
import { ConnectionBadge } from '../hud/ConnectionStatus';

/** Props for {@link Lobby}. */
interface LobbyProps {
  lobby: LobbyMessage;
  /** This player's id. */
  localId: number;
  isHost: boolean;
  /** Round-trip time to the host in ms (0 while unknown). */
  latencyMs: number;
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
 * A row of mutually exclusive choices; the host can change it, everyone else just sees the selection.
 * @param props Group label, options, current value, change handler (absent for a read-only view).
 */
function ChoiceRow<T extends string>({ label, options, value, onChange }: { label: string; options: readonly { id: T; label: string }[]; value: T; onChange?: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap items-center gap-1.5">
      <span className="w-24 font-stat text-sm font-semibold uppercase tracking-widest text-bone-dim">{label}</span>
      {options.map((o) => {
        const selected = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={!onChange}
            onClick={() => onChange?.(o.id)}
            className={`border-[3px] border-black px-3 py-0.5 font-stat text-base font-extrabold uppercase tracking-wide focus-visible:outline-bone ${
              selected ? 'bg-hazard text-ink-950' : 'bg-ink-900 text-bone enabled:hover:border-hazard'
            } disabled:cursor-default`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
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

/** Seconds the "Copied" confirmation stays on a share button. */
const COPIED_MS = 1800;

/**
 * Buttons that put the room code, or a link that opens Join with the code filled in, in front of friends:
 * copy to the clipboard, or the phone's share sheet where the browser has one.
 * @param props The room code.
 */
function ShareButtons({ code }: { code: string }) {
  const [note, setNote] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const link = `${window.location.origin}/room/join?code=${encodeURIComponent(code)}`;

  /**
   * Shows a short status next to the buttons, then clears it.
   * @param text Message to show.
   */
  const flash = (text: string): void => {
    setNote(text);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setNote(null), COPIED_MS);
  };

  /**
   * Copies text to the clipboard and says so; a blocked clipboard gets a clear message instead of silence.
   * @param text Text to copy.
   * @param done Confirmation to show on success.
   */
  const copy = async (text: string, done: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
      flash(done);
    } catch {
      flash('Could not copy. Select it and copy by hand.');
    }
  };

  /** Opens the system share sheet if there is one, otherwise copies the link. */
  const share = async (): Promise<void> => {
    if (!navigator.share) {
      await copy(link, 'Link copied');
      return;
    }
    try {
      await navigator.share({ title: 'Deadbox Outpost', text: `Join my game with code ${code}`, url: link });
    } catch (e) {
      // Closing the share sheet is not an error.
      if (!(e instanceof DOMException && e.name === 'AbortError')) await copy(link, 'Link copied');
    }
  };

  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={() => void copy(code, 'Code copied')}>Copy code</Button>
        <Button onClick={() => void share()}>Share link</Button>
      </div>
      <p role="status" aria-live="polite" className="h-5 font-stat text-sm text-bone-dim">
        {note}
      </p>
    </div>
  );
}

/**
 * Waiting room: the four seats, the room code and join links, and (for the host only) the Start button.
 * The room code and the seats sit side by side on wide and landscape-phone screens so nothing scrolls.
 * @param props Lobby state and handlers.
 */
export function Lobby({ lobby, localId, isHost, latencyMs, initialMode, initialDifficulty, onStart, onLeave }: LobbyProps) {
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
      <Panel striped title="Lobby" className="slam-in w-full max-w-3xl">
        <div className="grid gap-5 p-5 short:gap-3 short:p-3 sm:grid-cols-2">
          <section aria-label="Room" className="flex flex-col items-center justify-center gap-2 text-center">
            <p className="font-stat text-sm font-semibold uppercase tracking-widest text-bone-dim">Room code</p>
            <p className="font-display text-[clamp(2.25rem,7vw,3.75rem)] leading-none tracking-[0.2em] text-hazard short:text-4xl">{lobby.roomCode}</p>
            <ShareButtons code={lobby.roomCode} />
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
              <Button onClick={onLeave}>Leave room</Button>
              <ConnectionBadge net={{ pingMs: latencyMs, quality: pingQuality(latencyMs), state: 'ok', giveUpSeconds: 0, silentSeconds: 0 }} />
            </div>
          </section>
        </div>
      </Panel>
    </main>
  );
}
