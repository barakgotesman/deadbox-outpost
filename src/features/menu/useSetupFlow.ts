import { useState } from 'react';
import { DEFAULT_DIFFICULTY, type Difficulty } from '../../../shared/config/difficulty';
import type { GameMode } from '../../../shared/state/types';
import type { PlayKind } from './setupCopy';

/** Handlers the flow calls once the player has decided. */
interface SetupActions {
  onPlaySolo: (mode: GameMode, difficulty: Difficulty) => void;
  onOpenRoom: (mode: GameMode, difficulty: Difficulty) => void;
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
 * @returns The current step's data and its handlers.
 */
export function useSetupFlow({ onPlaySolo, onOpenRoom, onJoinRoom, onBrowseRooms }: SetupActions): SetupFlow {
  const [kind, setKind] = useState<PlayKind | null>(null);
  const [mode, setMode] = useState<GameMode>('classic');
  const [difficulty, setDifficulty] = useState<Difficulty>(DEFAULT_DIFFICULTY);

  return {
    kind,
    mode,
    difficulty,
    setMode,
    setDifficulty,
    choose: (picked) => {
      // Joining needs no mode or difficulty (the host chooses), so it goes straight to the code screen.
      if (picked === 'join') onJoinRoom();
      else if (picked === 'browse') onBrowseRooms();
      else setKind(picked);
    },
    back: () => setKind(null),
    start: () => {
      if (kind === 'solo') onPlaySolo(mode, difficulty);
      else if (kind === 'host') onOpenRoom(mode, difficulty);
    },
  };
}
