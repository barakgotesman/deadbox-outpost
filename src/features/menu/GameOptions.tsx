import { DIFFICULTY, type Difficulty } from '../../../shared/config/difficulty';
import type { GameMode } from '../../../shared/state/types';
import { Button } from '../../components/Button';
import { Tabs, type TabItem } from '../../components/Tabs';
import { roomKindInfo, type HostOption, type RoomKind } from '../online/roomKind';
import { DifficultyCards, ModeCards } from './ChoiceCards';
import { HostWhereChoice } from './HostWhereChoice';
import { MODE_CARDS } from './ModeCard';
import { startLabel, unseenHint, unseenTabs, type OptionsTab, type PlayKind } from './setupCopy';
import { bestRunText, useBestRun } from './useBestRun';

/** Props for {@link GameOptionsStep}. */
interface GameOptionsProps {
  /** Solo or host (join and browse have no options). */
  kind: Exclude<PlayKind, 'join' | 'browse'>;
  mode: GameMode;
  difficulty: Difficulty;
  replacesSave: boolean;
  /** Host only: the ways this page can host (cloud or peer-to-peer, and LAN). */
  hostOptions: readonly HostOption[];
  /** Host only: the chosen room type, or null while none is available. */
  roomKind: RoomKind | null;
  onRoomKind: (kind: RoomKind) => void;
  /** The tab showing. */
  tab: OptionsTab;
  /** Tabs the player has opened (hosting needs all of them before Create room). */
  seen: ReadonlySet<OptionsTab>;
  onTab: (tab: OptionsTab) => void;
  onMode: (mode: GameMode) => void;
  onDifficulty: (difficulty: Difficulty) => void;
  onStart: () => void;
  onBack: () => void;
}

/**
 * Second step of New game, as tabs over one fixed-size panel: Room (host only), Mode and Difficulty.
 * Every tab shows its current value, so the defaults can be accepted at a glance and only what matters
 * is changed. One footer holds a short note and the single start button.
 * @param props The chosen way, current choices, tab and handlers.
 */
export function GameOptionsStep({ kind, mode, difficulty, replacesSave, hostOptions, roomKind, onRoomKind, tab, seen, onTab, onMode, onDifficulty, onStart, onBack }: GameOptionsProps) {
  const best = useBestRun(mode, difficulty);
  // Hosting needs somewhere to host and a look at every tab; solo play can always start.
  const unseen = unseenTabs(kind, seen);
  const canStart = kind !== 'host' || (roomKind !== null && unseen.length === 0);
  const tracked = kind === 'host';
  const modeTitle = MODE_CARDS.find((c) => c.mode === mode)?.title ?? mode;
  const tabs: TabItem<OptionsTab>[] = [
    ...(kind === 'host' ? [{ id: 'room' as const, label: 'Room', value: roomKind ? roomKindInfo(roomKind).title : 'Checking...', done: seen.has('room') }] : []),
    { id: 'mode', label: 'Mode', value: modeTitle, ...(tracked ? { done: seen.has('mode') } : {}) },
    { id: 'difficulty', label: 'Difficulty', value: DIFFICULTY[difficulty].label, ...(tracked ? { done: seen.has('difficulty') } : {}) },
  ];
  // One short line in the footer: the saved-run warning or best run (solo), or what is left to check (host).
  const note = kind === 'solo' ? (replacesSave ? 'Starting a new game replaces your saved run.' : bestRunText(mode, best)) : unseen.length > 0 ? unseenHint(unseen) : 'All set. Create the room when ready.';

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (canStart) onStart();
      }}
    >
      {/* A fixed panel height keeps the dialog the same size on every tab and every choice. */}
      <Tabs label="Game options" tabs={tabs} active={tab} onChange={onTab} panelClassName="h-[17.5rem] overflow-y-auto p-4 short:h-[8.5rem] short:p-2">
        {tab === 'room' && <HostWhereChoice options={hostOptions} value={roomKind} onChange={onRoomKind} />}
        {tab === 'mode' && <ModeCards value={mode} onChange={onMode} />}
        {tab === 'difficulty' && <DifficultyCards value={difficulty} onChange={onDifficulty} />}
      </Tabs>
      <div className="flex items-center justify-between gap-3 border-t-[3px] border-black bg-ink-800 px-4 py-3 short:py-1.5">
        <p className="min-w-0 truncate font-stat text-sm font-semibold text-hazard" role="status">
          {note}
        </p>
        <div className="flex shrink-0 items-center gap-2">
          <Button variant="quiet" onClick={onBack}>
            Back
          </Button>
          <Button type="submit" variant="primary" autoFocus disabled={!canStart}>
            {startLabel(kind)}
          </Button>
        </div>
      </div>
    </form>
  );
}
