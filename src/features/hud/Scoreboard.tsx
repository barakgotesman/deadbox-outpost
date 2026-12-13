import { PLAYER_COLORS } from '../../../shared/config/render';
import type { HudSnapshot, ScoreRow } from '../../game/session/types';

/**
 * One scoreboard line: colour dot, name, score and a small health bar. Downed and departed players
 * are dimmed so you can see at a glance who is still fighting.
 * @param props The row.
 */
function Row({ row }: { row: ScoreRow }) {
  const color = PLAYER_COLORS[row.id % PLAYER_COLORS.length].css;
  const pct = Math.max(0, Math.round((row.hp / row.maxHp) * 100));
  return (
    <li className={`flex items-center gap-2 ${row.alive ? '' : 'opacity-50'} ${row.isLocal ? 'font-black' : ''}`}>
      <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: color }} aria-hidden="true" />
      <span className="w-20 truncate">{row.name}</span>
      <span className="w-20 text-right tabular-nums">{String(row.score).padStart(7, '0')}</span>
      {row.alive ? (
        <span className="h-1.5 w-10 overflow-hidden rounded-sm bg-black/50" aria-label={`${pct}% health`}>
          <span className={pct > 35 ? 'block h-full bg-lime-400' : 'block h-full bg-red-500'} style={{ width: `${pct}%` }} />
        </span>
      ) : (
        <span className="w-10 text-[10px] uppercase tracking-wider text-red-300">{row.connected ? 'down' : 'left'}</span>
      )}
    </li>
  );
}

/**
 * Live per-player scores in co-op (hidden in single-player). Sits below the pause button so it never
 * covers the action.
 * @param props Latest HUD snapshot.
 */
export function Scoreboard({ snap }: { snap: HudSnapshot }) {
  if (snap.scoreboard.length < 2) return null;
  return (
    <ul
      aria-label="Scores"
      className="pointer-events-none absolute left-3 top-14 space-y-1 rounded bg-black/35 px-2.5 py-2 font-mono text-xs text-white [text-shadow:0_1px_0_#000]"
    >
      {snap.scoreboard.map((row) => (
        <Row key={row.id} row={row} />
      ))}
    </ul>
  );
}

/**
 * Banner shown while this player is down and watching a teammate.
 * @param props Name of the player being watched.
 */
export function SpectatorBanner({ name, bleedSeconds, reviveProgress }: { name: string; bleedSeconds: number; reviveProgress: number }) {
  return (
    <div
      role="status"
      className="pointer-events-none absolute left-1/2 top-16 -translate-x-1/2 rounded bg-black/60 px-5 py-2 text-center font-mono text-sm font-bold text-white [text-shadow:0_1px_0_#000]"
    >
      <span className="text-red-300">YOU ARE DOWN</span> - watching {name}
      {bleedSeconds > 0 && (
        <div className="mt-1 text-xs text-orange-300">
          {reviveProgress > 0 ? 'Being revived...' : `Wait for a teammate to reach you - bleeding out in ${bleedSeconds}s`}
          <div className="mx-auto mt-1 h-1.5 w-40 overflow-hidden rounded-sm bg-black/60" aria-hidden="true">
            <div className="h-full bg-lime-400" style={{ width: `${Math.round(reviveProgress * 100)}%` }} />
          </div>
        </div>
      )}
    </div>
  );
}
