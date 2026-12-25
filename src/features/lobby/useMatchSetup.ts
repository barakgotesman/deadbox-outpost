import { useState } from 'react';
import type { Difficulty } from '../../../shared/config/difficulty';
import type { GameMode } from '../../../shared/state/types';
import type { SetupTab } from './setupTabs';

/** The host's match choice. */
export interface MatchChoice {
  mode: GameMode;
  difficulty: Difficulty;
}

/** What the lobby needs from the Game setup dialog. */
export interface MatchSetup {
  /** The choice the match will start with. */
  choice: MatchChoice;
  /** True while the dialog is open. */
  open: boolean;
  /** The tab showing in the dialog. */
  tab: SetupTab;
  setTab: (tab: SetupTab) => void;
  /** The choice being edited in the dialog; it only becomes `choice` on confirm. */
  draft: MatchChoice;
  setDraftMode: (mode: GameMode) => void;
  setDraftDifficulty: (difficulty: Difficulty) => void;
  /** Opens the dialog on a tab, starting from the current choice. */
  openOn: (tab: SetupTab) => void;
  /** Keeps the draft and closes. */
  confirm: () => void;
  /** Throws the draft away and closes. */
  cancel: () => void;
}

/**
 * State of the lobby's Game setup dialog: the committed choice, plus a draft that the dialog edits so
 * Cancel (or Escape) really leaves the setup as it was.
 * @param initial The choice to start from (the setup dialog's pick, or what the room holds).
 * @returns The choice, the dialog state and its actions.
 */
export function useMatchSetup(initial: MatchChoice): MatchSetup {
  const [choice, setChoice] = useState<MatchChoice>(initial);
  const [draft, setDraft] = useState<MatchChoice>(initial);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<SetupTab>('mode');
  return {
    choice,
    open,
    tab,
    setTab,
    draft,
    setDraftMode: (mode) => setDraft((d) => ({ ...d, mode })),
    setDraftDifficulty: (difficulty) => setDraft((d) => ({ ...d, difficulty })),
    openOn: (t) => {
      setDraft(choice);
      setTab(t);
      setOpen(true);
    },
    confirm: () => {
      setChoice(draft);
      setOpen(false);
    },
    cancel: () => setOpen(false),
  };
}
