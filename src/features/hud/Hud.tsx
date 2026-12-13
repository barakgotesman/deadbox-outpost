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

/**
 * Popup shown in a LAN match when the game cannot be trusted to be live: this player's own link is
 * reconnecting or silent, or a teammate (usually the host) is away, for example with the window minimized.
 * @param props The player's link state and the away teammate, if any.
 */
export function ConnectionNotice({ link, waitingFor }: { link: HudSnapshot['link']; waitingFor: HudSnapshot['waitingFor'] }) {
  // Our own link problem comes first: if it is broken, what we know about others is stale anyway.
  const own = link === 'reconnecting' ? 'Connection lost... trying to reconnect' : link === 'stalled' ? 'The host is not responding... please wait' : null;
  const away = waitingFor ? `${waitingFor.isHost ? 'The host' : waitingFor.name} is not here... please wait` : null;
  const text = own ?? away;
  if (!text) return null;
  return (
    <div role="alert" className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/40 backdrop-blur-[2px]">
      <div className="flex flex-col items-center gap-3 rounded bg-black/75 px-8 py-5 text-center font-mono text-white">
        <span className="h-6 w-6 animate-spin rounded-full border-4 border-amber-300 border-t-transparent" aria-hidden="true" />
        <p className="text-xl font-black text-amber-300">{text}</p>
        {own === null && waitingFor && <p className="text-xs text-white/70">The game keeps running; they stand still until they are back.</p>}
      </div>
    </div>
  );
}
