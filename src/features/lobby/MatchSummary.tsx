import { DIFFICULTY, DIFFICULTY_ORDER, type Difficulty } from '../../../shared/config/difficulty';
import type { GameMode } from '../../../shared/state/types';
import { TextButton } from '../../components/TextButton';
import type { SetupTab } from './setupTabs';

/** Labels for the two modes. */
const MODE_LABEL = { classic: 'Classic', defence: 'Defence' } as const;

/** Props for {@link MatchSummary}. */
interface MatchSummaryProps {
  mode: GameMode;
  difficulty: Difficulty;
  /** Opens the setup dialog on a tab (host only); absent for guests, who see a read-only summary. */
  onEdit?: (tab: SetupTab) => void;
}

/**
 * The lobby's match setup as one quiet line (for example `Classic · Intermediate ▪▪▫▫`). The host gets a
 * Change link that opens the Game setup dialog; guests just see what the host chose.
 * @param props The current choice and the edit handler.
 */
export function MatchSummary({ mode, difficulty, onEdit }: MatchSummaryProps) {
  const rank = DIFFICULTY_ORDER.indexOf(difficulty);
  const top = DIFFICULTY_ORDER.length - 1;
  return (
    <section aria-label="Game setup" className="flex items-center justify-between gap-3 border-t border-ink-700/60 pt-3 short:pt-2">
      <p className="flex min-w-0 flex-wrap items-center gap-x-2 font-stat text-lg font-extrabold uppercase tracking-wide text-bone">
        <span>{MODE_LABEL[mode]}</span>
        <span className="text-bone-dim" aria-hidden="true">
          ·
        </span>
        <span>{DIFFICULTY[difficulty].label}</span>
        <span className="flex gap-0.5" aria-hidden="true">
          {DIFFICULTY_ORDER.map((_, i) => (
            <span key={i} className={`size-2 ${i <= rank ? (rank === top ? 'bg-blood' : 'bg-hazard') : 'bg-ink-700'}`} />
          ))}
        </span>
      </p>
      {onEdit ? (
        <TextButton onClick={() => onEdit('mode')} aria-haspopup="dialog" aria-label={`Change game setup: ${MODE_LABEL[mode]}, ${DIFFICULTY[difficulty].label}`}>
          Change
        </TextButton>
      ) : (
        <span className="font-stat text-sm text-bone-dim">Set by the host</span>
      )}
    </section>
  );
}
