import type { GameMode } from '../../../shared/state/types';
import { RecordsTable } from './RecordsTable';
import { rankHeadline } from './runRecord';
import type { RunResult } from './useRecordRun';

/**
 * Where a single-player run landed: a one-line headline and the board with the run highlighted.
 * @param props Mode of the run and the saved result.
 */
export function RunPlace({ mode, result }: { mode: GameMode; result: RunResult }) {
  const headline = rankHeadline(result.rank, result.recorded);
  return (
    <section aria-label="High scores" className="flex w-full flex-col gap-2">
      {headline && (
        <p role="status" className={`text-center font-display text-2xl uppercase leading-none short:text-lg ${result.isBest ? 'text-hazard' : 'text-bone'}`}>
          {headline}
        </p>
      )}
      {result.board.length > 0 && (
        <div className="max-h-[32vh] overflow-y-auto border-[3px] border-black bg-ink-800 py-1 short:max-h-[22vh]">
          <RecordsTable mode={mode} board={result.board} highlightRank={result.rank} />
        </div>
      )}
    </section>
  );
}
