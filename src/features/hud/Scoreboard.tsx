import { Notice } from '../../components/Notice';
import { PLAYER_COLORS } from '../../../shared/config/render';
import type { HudSnapshot, ScoreRow } from '../../game/session/types';

/**
 * One scoreboard line: square player swatch, name, score and a small health bar. Downed and departed
 * players say so in words (never colour alone) and are dimmed.
 * @param props The row.
 */
function Row({ row }: { row: ScoreRow }) {
  const color = PLAYER_COLORS[row.id % PLAYER_COLORS.length].css;
  const pct = Math.max(0, Math.round((row.hp / row.maxHp) * 100));
  return (
    <li className={`flex items-center gap-2 ${row.alive ? '' : 'opacity-60'} ${row.isLocal ? 'text-hazard' : 'text-bone'}`}>
      <span className="h-3 w-3 shrink-0 border-2 border-black" style={{ background: color }} aria-hidden="true" />
      <span className="w-20 truncate font-extrabold uppercase tracking-wide" title={row.name}>
        {row.name}
      </span>
      <span className="w-20 text-right font-extrabold tabular-nums">{String(row.score).padStart(7, '0')}</span>
      {row.presence !== 'here' ? (
        // A teammate who is idle or dropped says so in words; the host is holding their seat.
        <span className={`w-12 font-extrabold uppercase tracking-wider ${row.presence === 'lost' ? 'animate-pulse text-blood motion-reduce:animate-none' : 'text-ember'}`}>
          {row.presence === 'lost' ? 'lost' : 'away'}
        </span>
      ) : row.alive ? (
        <span className="h-2.5 w-12 overflow-hidden border-2 border-black bg-ink-950" role="img" aria-label={`${pct}% health`}>
          <span className={pct > 35 ? 'block h-full bg-lime' : 'block h-full bg-blood'} style={{ width: `${pct}%` }} />
        </span>
      ) : (
        <span className="w-12 font-extrabold uppercase tracking-wider text-blood">{row.connected ? 'down' : 'left'}</span>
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
      className="pointer-events-none absolute left-3 top-14 space-y-1 border-[3px] border-black bg-ink-900/85 px-2.5 py-2 font-stat text-base shadow-crate short:top-11"
    >
      {snap.scoreboard.map((row) => (
        <Row key={row.id} row={row} />
      ))}
    </ul>
  );
}

/**
 * Notice shown while this player is down and watching a teammate: the bleed-out countdown and the
 * revive progress.
 * @param props Name of the player being watched, seconds left to bleed out and revive progress 0..1.
 */
export function SpectatorBanner({ name, bleedSeconds, reviveProgress }: { name: string; bleedSeconds: number; reviveProgress: number }) {
  return (
    <div className="pointer-events-none absolute left-1/2 top-16 z-20 -translate-x-1/2 short:top-10">
      <Notice title="You are down">
        Watching {name}.
        {bleedSeconds > 0 && (
          <>
            {' '}
            {reviveProgress > 0 ? 'Being revived...' : `A teammate must reach you: ${bleedSeconds}s left.`}
            <span className="mx-auto mt-2 block h-3 w-44 border-[3px] border-black bg-ink-950" aria-hidden="true">
              <span className="block h-full bg-lime" style={{ width: `${Math.round(reviveProgress * 100)}%` }} />
            </span>
          </>
        )}
      </Notice>
    </div>
  );
}
