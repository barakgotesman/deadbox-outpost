import { forwardRef } from 'react';
import type { HudSnapshot } from '../../game/session/types';

/**
 * Top-right score and combo multiplier.
 * @param props Snapshot.
 */
export function Hud({ snap }: { snap: HudSnapshot }) {
  return (
    <div className="pointer-events-none absolute right-4 top-3 text-right font-mono text-white [text-shadow:0_2px_0_rgba(0,0,0,0.8)]">
      <div className="text-5xl font-black tracking-wider">{String(snap.score).padStart(8, '0')}</div>
      <div className="text-3xl font-black text-amber-300">x{snap.multiplier}</div>
      {/* Combo window bar: drains toward the moment the streak resets. */}
      <div className="ml-auto mt-1 h-1.5 w-32 overflow-hidden rounded bg-black/40">
        <div className="h-full bg-amber-400" style={{ width: `${Math.round(snap.comboFraction * 100)}%` }} />
      </div>
      <div className="mt-1 text-sm text-emerald-100">Kills {snap.kills}</div>
    </div>
  );
}

/**
 * Weapon, ammo and health label that the renderer positions above the player.
 * The ref's transform is set by the renderer each frame; React only supplies content.
 */
export const PlayerLabel = forwardRef<HTMLDivElement, { snap: HudSnapshot | null }>(function PlayerLabel(
  { snap },
  ref,
) {
  const pct = snap ? Math.max(0, Math.round((snap.hp / snap.maxHp) * 100)) : 100;
  return (
    <div
      ref={ref}
      // The renderer positions this every frame; hide it while the player is down.
      style={{ visibility: snap && !snap.localAlive ? 'hidden' : 'visible' }}
      className="pointer-events-none absolute left-0 top-0 text-center font-mono text-xs font-bold text-white [text-shadow:0_1px_0_#000]"
    >
      <div>
        {snap?.weapon ?? 'PISTOL'}:{snap?.ammo ?? 'INF'}
      </div>
      <div className="mx-auto mt-0.5 h-1.5 w-14 overflow-hidden rounded-sm bg-black/60">
        <div className={pct > 35 ? 'h-full bg-lime-400' : 'h-full bg-red-500'} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
});

/**
 * Centre banner shown briefly when something is unlocked.
 * @param props Banner text.
 */
export function UnlockNotice({ text }: { text: string }) {
  return (
    <div className="pointer-events-none absolute left-1/2 top-1/4 -translate-x-1/2 rounded bg-black/60 px-6 py-3 text-center font-mono text-3xl font-black text-amber-300 [text-shadow:0_3px_0_#000]">
      {text}
    </div>
  );
}
