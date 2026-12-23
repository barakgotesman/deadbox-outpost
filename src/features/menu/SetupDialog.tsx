import { useMemo, useState, type ReactNode } from 'react';
import { DEFAULT_DIFFICULTY, DIFFICULTY, DIFFICULTY_ORDER, type Difficulty } from '../../../shared/config/difficulty';
import type { GameMode } from '../../../shared/state/types';
import { Button } from '../../components/Button';
import { Panel } from '../../components/Panel';
import { Figure } from '../guide/Figure';
import { ENEMY_VIEW, STRUCTURE_CAM, enemyBoxes, houseBoxes } from '../guide/figures';
import { bestRunText, useBestRun } from './useBestRun';

/** How the player wants to play: alone, hosting a room for friends, or joining a friend's room. */
type PlayKind = 'solo' | 'host' | 'join';

/** Props for {@link SetupDialog}. */
interface SetupDialogProps {
  /** True when starting a new run will replace a saved one (shown as a warning for solo play). */
  replacesSave: boolean;
  /**
   * Whether this page is served by a LAN host process: true (friends join on the same network),
   * false (a static site: rooms run in the host's browser and are joined by code), null while unknown.
   */
  lan: boolean | null;
  onPlaySolo: (mode: GameMode, difficulty: Difficulty) => void;
  onOpenRoom: (mode: GameMode, difficulty: Difficulty) => void;
  onJoinRoom: () => void;
  onClose: () => void;
}

/** The three ways to play, in the order they are shown. */
const KINDS: readonly { id: PlayKind; title: string }[] = [
  { id: 'solo', title: 'Single player' },
  { id: 'host', title: 'Host a room' },
  { id: 'join', title: 'Join a room' },
];

/** The two modes as shown on the mode cards. */
const MODE_CARDS: readonly { mode: GameMode; title: string; text: string }[] = [
  { mode: 'classic', title: 'Classic', text: 'Open arena. Shoot, dodge and chain kills into a combo.' },
  { mode: 'defence', title: 'Defence', text: 'Hold your outpost against waves. Earn money, build barricades and turrets.' },
];

/**
 * One selectable mode card: a picture of the mode, its name and a line about it.
 * @param props Mode info, whether it is selected and the pick handler.
 */
function ModeCard({ mode, title, text, selected, onPick }: { mode: GameMode; title: string; text: string; selected: boolean; onPick: (mode: GameMode) => void }) {
  const boxes = useMemo(() => (mode === 'defence' ? houseBoxes() : enemyBoxes('walker')), [mode]);
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={() => onPick(mode)}
      className={`flex flex-1 cursor-pointer flex-col items-center gap-1 border-[3px] p-2 text-center shadow-crate transition-[transform,box-shadow] active:translate-y-[3px] active:shadow-crate-in short:p-1 ${
        selected ? 'border-hazard bg-ink-700' : 'border-black bg-ink-800 hover:border-bone-dim'
      }`}
    >
      <Figure boxes={boxes} view={mode === 'defence' ? STRUCTURE_CAM : ENEMY_VIEW} label="" className="h-16 w-full short:hidden" groundShadow />
      <span className="font-display text-lg uppercase tracking-wide text-hazard short:text-base">{title}</span>
      <span className="font-stat text-sm leading-snug text-bone short:hidden">{text}</span>
    </button>
  );
}

/**
 * A centred dialog over the menu. Escape closes it; tall content scrolls inside instead of the page.
 * @param props Accessible label, close handler and content.
 */
function MenuDialog({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  return (
    <div
      role="dialog"
      aria-label={label}
      className="absolute inset-0 z-20 flex items-center justify-center bg-black/55 p-3"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
    >
      <Panel title={label} className="slam-in max-h-full w-[min(94vw,40rem)] overflow-y-auto">
        {children}
      </Panel>
    </div>
  );
}

/**
 * The one place a new game is set up: single player, host a room or join one, then (for the first
 * two) the mode and difficulty. Hosting passes the choice on to the lobby, where it can still change.
 * @param props Handlers for each way to start, and what the page can do.
 */
export function SetupDialog({ replacesSave, lan, onPlaySolo, onOpenRoom, onJoinRoom, onClose }: SetupDialogProps) {
  const [kind, setKind] = useState<PlayKind>('solo');
  const [mode, setMode] = useState<GameMode>('classic');
  const [difficulty, setDifficulty] = useState<Difficulty>(DEFAULT_DIFFICULTY);
  const best = useBestRun(mode, difficulty);

  const hostHint =
    lan === true ? 'Friends on your Wi-Fi open this computer’s address and enter your code.' : 'Friends open this site and enter your 4-letter code. Keep this tab open.';
  const hints: Record<PlayKind, string> = {
    solo: replacesSave ? 'Starting a new game replaces your saved run.' : 'Just you against the horde.',
    host: hostHint,
    join: 'Enter the 4-letter code from your friend.',
  };

  /** Starts the chosen way of playing. */
  const go = (): void => {
    if (kind === 'solo') onPlaySolo(mode, difficulty);
    else if (kind === 'host') onOpenRoom(mode, difficulty);
    else onJoinRoom();
  };

  return (
    <MenuDialog label="New game" onClose={onClose}>
      <form
        className="flex flex-col gap-3 p-4 short:gap-2 short:p-3"
        onSubmit={(e) => {
          e.preventDefault();
          go();
        }}
      >
        <div role="radiogroup" aria-label="How to play" className="grid grid-cols-3 gap-2">
          {KINDS.map((k) => (
            <button
              key={k.id}
              type="button"
              role="radio"
              aria-checked={kind === k.id}
              autoFocus={k.id === 'solo'}
              onClick={() => setKind(k.id)}
              className={`border-[3px] px-2 py-2 font-display text-sm uppercase tracking-wide shadow-crate focus-visible:outline-bone short:py-1 sm:text-base ${
                kind === k.id ? 'border-hazard bg-hazard text-ink-950' : 'border-black bg-ink-800 text-bone hover:border-bone-dim'
              }`}
            >
              {k.title}
            </button>
          ))}
        </div>
        <p role="status" className="font-stat text-base leading-snug text-bone-dim short:text-sm">
          {hints[kind]}
        </p>

        {kind !== 'join' && (
          <>
            <div role="radiogroup" aria-label="Mode" className="flex gap-2">
              {MODE_CARDS.map((c) => (
                <ModeCard key={c.mode} {...c} selected={mode === c.mode} onPick={setMode} />
              ))}
            </div>
            <div>
              <div role="radiogroup" aria-label="Difficulty" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {DIFFICULTY_ORDER.map((d) => (
                  <button
                    key={d}
                    type="button"
                    role="radio"
                    aria-checked={difficulty === d}
                    onClick={() => setDifficulty(d)}
                    className={`border-[3px] px-2 py-1.5 font-display text-sm uppercase tracking-wide shadow-crate focus-visible:outline-bone ${
                      difficulty === d ? 'border-hazard bg-hazard text-ink-950' : 'border-black bg-ink-800 text-bone hover:border-bone-dim'
                    }`}
                  >
                    {DIFFICULTY[d].label}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 font-stat text-sm leading-snug text-bone-dim short:hidden">{DIFFICULTY[difficulty].blurb}</p>
              {kind === 'solo' && <p className="mt-1 font-stat text-sm font-semibold text-hazard">{bestRunText(mode, best)}</p>}
            </div>
          </>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3 short:gap-2">
          <Button type="submit" variant="primary">
            {kind === 'solo' ? 'Play' : kind === 'host' ? 'Open room' : 'Enter code'}
          </Button>
          <Button variant="quiet" onClick={onClose}>
            Back
          </Button>
        </div>
      </form>
    </MenuDialog>
  );
}
