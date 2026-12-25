import { useId, useRef } from 'react';
import { DIFFICULTY } from '../../../shared/config/difficulty';
import { Button } from '../../components/Button';
import { Panel } from '../../components/Panel';
import { Tabs, type TabItem } from '../../components/Tabs';
import { DifficultyCards, ModeCards } from '../menu/ChoiceCards';
import { MODE_CARDS } from '../menu/ModeCard';
import { trapTab, useRestoreFocus } from './dialogFocus';
import type { SetupTab } from './setupTabs';
import type { MatchSetup } from './useMatchSetup';

/** Props for {@link MatchSetupDialog}. */
interface MatchSetupDialogProps {
  setup: MatchSetup;
}

/**
 * The host's Game setup dialog in the lobby: a Mode tab and a Difficulty tab over one fixed-size panel
 * (the same tabs and cards as Host a game). Changes are a draft until Save; Cancel, Escape or clicking
 * outside leave the setup as it was.
 * @param props The dialog state from {@link useMatchSetup}.
 */
export function MatchSetupDialog({ setup }: MatchSetupDialogProps) {
  const { draft, tab } = setup;
  const rootRef = useRef<HTMLDivElement>(null);
  const id = useId();
  useRestoreFocus();
  const tabs: TabItem<SetupTab>[] = [
    { id: 'mode', label: 'Mode', value: MODE_CARDS.find((c) => c.mode === draft.mode)?.title ?? draft.mode },
    { id: 'difficulty', label: 'Difficulty', value: DIFFICULTY[draft.difficulty].label },
  ];

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/60 p-3"
      onMouseDown={(e) => {
        // A click on the dimmed backdrop (not inside the panel) cancels, like Escape.
        if (e.target === e.currentTarget) setup.cancel();
      }}
    >
      <div
        ref={rootRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        className="max-h-full w-[min(94vw,38rem)] overflow-y-auto"
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            setup.cancel();
          } else if (rootRef.current) trapTab(rootRef.current, e);
        }}
      >
        <Panel striped title={<span id={`${id}-title`}>Game setup</span>} className="slam-in">
          <Tabs label="Game setup" tabs={tabs} active={tab} onChange={setup.setTab} autoFocus panelClassName="h-[15.5rem] overflow-y-auto p-4 short:h-[8.5rem] short:p-2">
            {tab === 'mode' ? <ModeCards value={draft.mode} onChange={setup.setDraftMode} /> : <DifficultyCards value={draft.difficulty} onChange={setup.setDraftDifficulty} />}
          </Tabs>
          <div className="flex items-center justify-end gap-2 border-t-[3px] border-black bg-ink-800 px-4 py-3 short:py-1.5">
            <Button variant="quiet" onClick={setup.cancel}>
              Cancel
            </Button>
            <Button variant="primary" onClick={setup.confirm}>
              Save
            </Button>
          </div>
        </Panel>
      </div>
    </div>
  );
}
