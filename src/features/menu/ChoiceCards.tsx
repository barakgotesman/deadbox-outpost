import type { KeyboardEvent } from 'react';
import { DIFFICULTY, DIFFICULTY_ORDER, type Difficulty } from '../../../shared/config/difficulty';
import type { GameMode } from '../../../shared/state/types';
import { moveIndex } from '../../utils/keyNav';
import { MODE_CARDS, ModeCard } from './ModeCard';

/**
 * Arrow keys move the selection along a radio group and focus follows it (roving tab stop).
 * @param e Keydown event on the group.
 * @param index Index of the selected card.
 * @param count Number of cards.
 * @param pick Selects the card at an index.
 */
function onRadioKey(e: KeyboardEvent<HTMLElement>, index: number, count: number, pick: (i: number) => void): void {
  const next = moveIndex(index, count, e.key);
  if (next === null) return;
  e.preventDefault();
  pick(next);
  e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus();
}

/**
 * Pips showing how hard a level is (the last level's pips are red).
 * @param props Rank of the level (0-based) and pip size class.
 */
export function DifficultyPips({ rank, size = 'size-2.5' }: { rank: number; size?: string }) {
  const top = DIFFICULTY_ORDER.length - 1;
  return (
    <span className="flex gap-0.5" aria-hidden="true">
      {DIFFICULTY_ORDER.map((_, i) => (
        <span key={i} className={`${size} border border-black ${i <= rank ? (rank === top ? 'bg-blood' : 'bg-hazard') : 'bg-ink-950'}`} />
      ))}
    </span>
  );
}

/**
 * The two game modes as picture cards in one radio group.
 * @param props The selected mode and the change handler.
 */
export function ModeCards({ value, onChange }: { value: GameMode; onChange: (mode: GameMode) => void }) {
  const index = MODE_CARDS.findIndex((c) => c.mode === value);
  return (
    <div role="radiogroup" aria-label="Mode" className="flex h-full gap-3 short:gap-2" onKeyDown={(e) => onRadioKey(e, index, MODE_CARDS.length, (i) => onChange(MODE_CARDS[i].mode))}>
      {MODE_CARDS.map((c) => (
        <ModeCard key={c.mode} {...c} selected={value === c.mode} tabIndex={value === c.mode ? 0 : -1} onPick={onChange} />
      ))}
    </div>
  );
}

/**
 * The four difficulty levels as cards (name, pips, one-line description) in one radio group.
 * @param props The selected level and the change handler.
 */
export function DifficultyCards({ value, onChange }: { value: Difficulty; onChange: (d: Difficulty) => void }) {
  const index = DIFFICULTY_ORDER.indexOf(value);
  return (
    <div
      role="radiogroup"
      aria-label="Difficulty"
      className="grid gap-2 sm:grid-cols-2"
      onKeyDown={(e) => onRadioKey(e, index, DIFFICULTY_ORDER.length, (i) => onChange(DIFFICULTY_ORDER[i]))}
    >
      {DIFFICULTY_ORDER.map((d, i) => {
        const selected = d === value;
        return (
          <button
            key={d}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(d)}
            className={`flex cursor-pointer flex-col gap-0.5 border-[3px] px-2.5 py-2 text-left shadow-crate transition-[transform,box-shadow] active:translate-y-[3px] active:shadow-crate-in focus-visible:outline-bone ${
              selected ? 'border-hazard bg-ink-700' : 'border-black bg-ink-800 hover:border-bone-dim'
            }`}
          >
            <span className="flex items-center justify-between gap-2">
              <span className="font-display text-sm uppercase tracking-wide text-hazard">{DIFFICULTY[d].label}</span>
              <DifficultyPips rank={i} />
            </span>
            <span className="font-stat text-sm leading-snug text-bone short:hidden">{DIFFICULTY[d].blurb}</span>
          </button>
        );
      })}
    </div>
  );
}
