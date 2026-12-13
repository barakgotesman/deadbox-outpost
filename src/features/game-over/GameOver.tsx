import { PLAYER_COLORS } from '../../../shared/config/render';
import type { HudSnapshot } from '../../game/session/types';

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
 * Game-over overlay with final stats. A co-op match shows every player ranked by score.
 * @param props Snapshot and handlers.
 */
export function GameOver({ snap, online = false, onRestart, onExit }: GameOverProps) {
  const ranked = [...snap.scoreboard].sort((a, b) => b.score - a.score);
  const team = snap.scoreboard.length > 1;
  return (
    <div role="dialog" aria-label="Game over" className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 bg-black/70 text-white">
      <h2 className="text-6xl font-black text-red-500">{team ? 'GAME OVER' : 'YOU DIED'}</h2>
      {team ? (
        <table className="font-mono text-lg">
          <thead>
            <tr className="text-xs uppercase tracking-wider text-emerald-200">
              <th className="px-3 text-left">#</th>
              <th className="px-3 text-left">Player</th>
              <th className="px-3 text-right">Score</th>
              <th className="px-3 text-right">Kills</th>
            </tr>
          </thead>
          <tbody>
            {ranked.map((r, i) => (
              <tr key={r.id} className={r.isLocal ? 'font-black text-amber-300' : ''}>
                <td className="px-3">{i + 1}</td>
                <td className="px-3">
                  <span className="mr-2 inline-block h-3 w-3 rounded-sm align-middle" style={{ background: PLAYER_COLORS[r.id % PLAYER_COLORS.length].css }} aria-hidden="true" />
                  {r.name}
                </td>
                <td className="px-3 text-right tabular-nums">{r.score}</td>
                <td className="px-3 text-right tabular-nums">{r.kills}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="font-mono text-2xl">Score {snap.score}</p>
      )}
      <p className="text-emerald-100">
        {team ? `Survived ${Math.floor(snap.seconds)}s` : `${snap.kills} kills - survived ${Math.floor(snap.seconds)}s`}
      </p>
      <div className="mt-2 flex items-center gap-3">
        {onRestart ? (
          <button
            autoFocus
            onClick={onRestart}
            className="rounded bg-amber-500 px-8 py-2 text-lg font-bold text-black hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-white"
          >
            {online ? 'Play again' : 'Restart'}
          </button>
        ) : (
          <p role="status" className="text-emerald-100">
            Waiting for the host to start again...
          </p>
        )}
        <button
          autoFocus={!onRestart}
          onClick={onExit}
          className="rounded bg-white/20 px-8 py-2 text-lg font-bold hover:bg-white/30 focus-visible:outline-2 focus-visible:outline-white"
        >
          {online ? 'Leave' : 'Menu'}
        </button>
      </div>
    </div>
  );
}
