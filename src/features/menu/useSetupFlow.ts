import { useState } from 'react';
import { DEFAULT_DIFFICULTY, type Difficulty } from '../../../shared/config/difficulty';
import type { GameMode } from '../../../shared/state/types';
import { defaultHostKind, type HostOption, type RoomKind } from '../online/roomKind';
import type { OptionsTab, PlayKind } from './setupCopy';

/** Handlers the flow calls once the player has decided. */
interface SetupActions {
  onPlaySolo: (mode: GameMode, difficulty: Difficulty) => void;
  onOpenRoom: (mode: GameMode, difficulty: Difficulty, roomKind: RoomKind) => void;
  onJoinRoom: () => void;
  onBrowseRooms: () => void;
}

/** What the setup dialog shows and the changes it can make. */
export interface SetupFlow {
  /** The way chosen on the first step, or null while that step is showing. */
  kind: PlayKind | null;
  mode: GameMode;
  difficulty: Difficulty;
  setMode: (mode: GameMode) => void;
  setDifficulty: (difficulty: Difficulty) => void;
  /** Host only: the room type that will be opened (the player's pick if still possible, else the first available), or null. */
  roomKind: RoomKind | null;
  setRoomKind: (kind: RoomKind) => void;
  /** The tab showing on the options step. */
  tab: OptionsTab;
  /** Shows a tab and remembers that the player has seen it. */
  setTab: (tab: OptionsTab) => void;
  /** Tabs the player has opened on this options step (hosting needs all of them). */
  seen: ReadonlySet<OptionsTab>;
  /** Picks a way to play: solo and host go on to the options, join and browse leave the dialog at once. */
  choose: (kind: PlayKind) => void;
  /** Returns to the first step. */
  back: () => void;
  /** Starts the chosen game (solo or host). */
  start: () => void;
}

/**
 * State of the two-step New game dialog: first how to play, then (for solo and host) the mode and difficulty.
 * @param actions Where each choice leads.
 * @param hostOptions The ways this page can host, for the Host a game step.
 * @returns The current step's data and its handlers.
 */
export function useSetupFlow({ onPlaySolo, onOpenRoom, onJoinRoom, onBrowseRooms }: SetupActions, hostOptions: readonly HostOption[]): SetupFlow {
  const [kind, setKind] = useState<PlayKind | null>(null);
  const [mode, setMode] = useState<GameMode>('classic');
  const [difficulty, setDifficulty] = useState<Difficulty>(DEFAULT_DIFFICULTY);
  const [picked, setPicked] = useState<RoomKind | null>(null);
  const [tab, setTabState] = useState<OptionsTab>('mode');
  const [seen, setSeen] = useState<ReadonlySet<OptionsTab>>(() => new Set<OptionsTab>(['mode']));
  /**
   * Shows a tab and marks it seen.
   * @param t The tab.
   */
  const setTab = (t: OptionsTab): void => {
    setTabState(t);
    setSeen((prev) => (prev.has(t) ? prev : new Set([...prev, t])));
  };
  // The player's pick only counts while it is still available (the game server can go down meanwhile).
  const roomKind = hostOptions.some((o) => o.kind === picked && o.available) ? picked : defaultHostKind(hostOptions);

  return {
    kind,
    mode,
    difficulty,
    setMode,
    setDifficulty,
    roomKind,
    setRoomKind: setPicked,
    tab,
    setTab,
    seen,
    choose: (way) => {
      // Joining needs no mode or difficulty (the host chooses), so it goes straight to the code screen.
      if (way === 'join') onJoinRoom();
      else if (way === 'browse') onBrowseRooms();
      else {
        // Hosting starts on the Room tab (the new decision); solo play starts on Mode.
        const first: OptionsTab = way === 'host' ? 'room' : 'mode';
        setTabState(first);
        setSeen(new Set([first]));
        setKind(way);
      }
    },
    back: () => setKind(null),
    start: () => {
      if (kind === 'solo') onPlaySolo(mode, difficulty);
      else if (kind === 'host' && roomKind) onOpenRoom(mode, difficulty, roomKind);
    },
  };
}
