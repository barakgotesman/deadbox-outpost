import { Button } from '../../components/Button';
import { Panel } from '../../components/Panel';
import { Stat } from '../../components/Stat';
import { PLAYER_COLORS } from '../../../shared/config/render';
import type { HudSnapshot } from '../../game/session/types';
import { RunPlace } from './RunPlace';
import { useRecordRun } from './useRecordRun';

/** Props for {@link GameOver}. */
interface GameOverProps {
  snap: HudSnapshot;
  /** True in a LAN match (results are per player and the host decides what happens next). */
  online?: boolean;
  /** Starts another match. Undefined for a guest: only the host can start one. */
  onRestart?: () => void;
  onExit: () => void;
}

/**
 * Game-over overlay with final stats. A co-op match shows every player ranked by score; a single-player run
 * is also put on its high-score board and shows its place.
 * @param props Snapshot and handlers.
 */
export function GameOver({ snap, online = false, onRestart, onExit }: GameOverProps) {
  const ranked = [...snap.scoreboard].sort((a, b) => b.score - a.score);
  const team = snap.scoreboard.length > 1;
  const result = useRecordRun(snap, online);
  return (
    <div role="dialog" aria-label="Game over" className="absolute inset-0 z-30 flex items-center justify-center bg-black/65 p-3">
      <Panel striped className="slam-in w-[min(94vw,32rem)]">
        <div className="flex flex-col items-center gap-5 px-6 py-6 short:gap-2 short:py-3">
          <h2 className="font-display text-5xl uppercase leading-none text-blood text-outline short:text-3xl">{team ? 'Overrun' : 'You died'}</h2>
          {team ? (
            <table className="w-full font-stat text-xl">
              <thead>
                <tr className="text-sm uppercase tracking-widest text-bone-dim">
                  <th className="px-2 text-left">#</th>
                  <th className="px-2 text-left">Player</th>
                  <th className="px-2 text-right">Score</th>
                  <th className="px-2 text-right">Kills</th>
                </tr>
              </thead>
              <tbody>
                {ranked.map((r, i) => (
                  <tr key={r.id} className={r.isLocal ? 'text-hazard' : 'text-bone'}>
                    <td className="px-2 font-extrabold">{i + 1}</td>
                    <td className="px-2 font-extrabold uppercase">
                      <span className="mr-2 inline-block h-3 w-3 border-2 border-black align-middle" style={{ background: PLAYER_COLORS[r.id % PLAYER_COLORS.length].css }} aria-hidden="true" />
                      {r.name}
                    </td>
                    <td className="px-2 text-right font-extrabold tabular-nums">{r.score}</td>
                    <td className="px-2 text-right font-extrabold tabular-nums">{r.kills}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="flex gap-8">
              <Stat label="Score" value={snap.score} tone="text-hazard" />
              <Stat label="Kills" value={snap.kills} />
              {snap.defence && <Stat label="Wave" value={snap.defence.wave} />}
              <Stat label="Survived" value={`${Math.floor(snap.seconds)}s`} />
            </div>
          )}
          {team && <p className="font-stat text-lg text-bone-dim">Survived {Math.floor(snap.seconds)}s</p>}
          {result && !online && <RunPlace mode={snap.mode} result={result} />}
          <div className="flex flex-wrap items-center justify-center gap-3">
            {onRestart ? (
              <Button autoFocus variant="primary" onClick={onRestart}>
                {online ? 'Play again' : 'Restart'}
              </Button>
            ) : (
              <p role="status" className="font-stat text-lg text-bone-dim">
                Waiting for the host to start again...
              </p>
            )}
            <Button autoFocus={!onRestart} onClick={onExit}>
              {online ? 'Leave' : 'Menu'}
            </Button>
          </div>
        </div>
      </Panel>
    </div>
  );
}
