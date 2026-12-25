import { useMemo } from 'react';
import { DIFFICULTY, DIFFICULTY_ORDER, type Difficulty } from '../../../shared/config/difficulty';
import type { GameMode } from '../../../shared/state/types';
import { Button } from '../../components/Button';
import { Figure } from '../guide/Figure';
import { ENEMY_VIEW, STRUCTURE_CAM, enemyBoxes, houseBoxes } from '../guide/figures';
import { nextStepHint, startLabel, type PlayKind, type RoomPlace } from './setupCopy';
import { bestRunText, useBestRun } from './useBestRun';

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

/** Props for {@link GameOptionsStep}. */
interface GameOptionsProps {
  /** Solo or host (join and browse have no options). */
  kind: Exclude<PlayKind, 'join' | 'browse'>;
  mode: GameMode;
  difficulty: Difficulty;
  replacesSave: boolean;
  /** Where online rooms live for this page, null while unknown. */
  place: RoomPlace;
  onMode: (mode: GameMode) => void;
  onDifficulty: (difficulty: Difficulty) => void;
  onStart: () => void;
  onBack: () => void;
}

/**
 * Second step of New game: pick the mode and difficulty, then one clear button to start. A line says what happens next.
 * @param props The chosen way, current choices and handlers.
 */
export function GameOptionsStep({ kind, mode, difficulty, replacesSave, place, onMode, onDifficulty, onStart, onBack }: GameOptionsProps) {
  const best = useBestRun(mode, difficulty);
  return (
    <form
      className="flex flex-col gap-3 p-4 short:gap-2 short:p-3"
      onSubmit={(e) => {
        e.preventDefault();
        onStart();
      }}
    >
      <div role="radiogroup" aria-label="Mode" className="flex gap-2">
        {MODE_CARDS.map((c) => (
          <ModeCard key={c.mode} {...c} selected={mode === c.mode} onPick={onMode} />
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
              onClick={() => onDifficulty(d)}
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
      <p role="status" className="font-stat text-base leading-snug text-bone-dim short:text-sm">
        {nextStepHint(kind, place, replacesSave)}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3 short:gap-2">
        <Button type="submit" variant="primary" autoFocus>
          {startLabel(kind)}
        </Button>
        <Button variant="quiet" onClick={onBack}>
          Back
        </Button>
      </div>
    </form>
  );
}
