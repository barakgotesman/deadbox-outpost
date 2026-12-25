import { useMemo } from 'react';
import type { GameMode } from '../../../shared/state/types';
import { Figure } from '../guide/Figure';
import { ENEMY_VIEW, STRUCTURE_CAM, enemyBoxes, houseBoxes } from '../guide/figures';

/** The two modes as shown on the mode cards. */
export const MODE_CARDS: readonly { mode: GameMode; title: string; text: string }[] = [
  { mode: 'classic', title: 'Classic', text: 'Open arena. Shoot, dodge and chain kills into a combo.' },
  { mode: 'defence', title: 'Defence', text: 'Hold your outpost against waves. Earn money, build barricades and turrets.' },
];

/** Props for {@link ModeCard}. */
interface ModeCardProps {
  mode: GameMode;
  title: string;
  text: string;
  selected: boolean;
  onPick: (mode: GameMode) => void;
  /** Roving tab index inside its radio group (only the selected card is reachable with Tab). */
  tabIndex?: number;
}

/**
 * One selectable mode card: a picture of the mode, its name and a line about it. Used by the New game
 * dialog and the lobby's Game setup dialog.
 * @param props Mode info, whether it is selected and the pick handler.
 */
export function ModeCard({ mode, title, text, selected, onPick, tabIndex }: ModeCardProps) {
  const boxes = useMemo(() => (mode === 'defence' ? houseBoxes() : enemyBoxes('walker')), [mode]);
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      tabIndex={tabIndex}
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
