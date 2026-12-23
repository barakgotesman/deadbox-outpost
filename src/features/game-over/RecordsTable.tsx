import type { RunRecord } from '../../../shared/engine/records';
import type { GameMode } from '../../../shared/state/types';
import { formatDuration } from './runRecord';

/** Props for {@link RecordsTable}. */
interface RecordsTableProps {
  mode: GameMode;
  board: readonly RunRecord[];
  /** 1-based place of the run just finished; its row is highlighted. */
  highlightRank?: number | null;
}

/**
 * A high-score board: place, name, score and time (and wave in Defence). The just-finished run stands out.
 * @param props Mode, entries and the place to highlight.
 */
export function RecordsTable({ mode, board, highlightRank }: RecordsTableProps) {
  const defence = mode === 'defence';
  return (
    <table className="w-full font-stat text-base">
      <thead>
        <tr className="text-xs uppercase tracking-widest text-bone-dim">
          <th className="px-2 text-left">#</th>
          <th className="px-2 text-left">Name</th>
          {defence && <th className="px-2 text-right">Wave</th>}
          <th className="px-2 text-right">Score</th>
          <th className="px-2 text-right">Time</th>
        </tr>
      </thead>
      <tbody>
        {board.map((r, i) => (
          <tr key={`${r.date}-${i}`} className={i + 1 === highlightRank ? 'bg-ink-700 text-hazard' : 'text-bone'} aria-current={i + 1 === highlightRank ? 'true' : undefined}>
            <td className="px-2 font-extrabold tabular-nums">{i + 1}</td>
            <td className="max-w-[9rem] truncate px-2 font-extrabold uppercase">{r.name}</td>
            {defence && <td className="px-2 text-right tabular-nums">{r.wave ?? '-'}</td>}
            <td className="px-2 text-right font-extrabold tabular-nums">{r.score}</td>
            <td className="px-2 text-right tabular-nums">{formatDuration(r.seconds)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
