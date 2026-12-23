import { forwardRef, useEffect, useRef } from 'react';
import type { HudSnapshot } from '../../game/session/types';
import { prefersReducedMotion } from '../../utils/motion';
import { splitNotice } from './noticeText';

/** Number of segments in the combo window bar. */
const COMBO_SEGMENTS = 10;
/** Milliseconds a score change takes to roll to its new value. */
const ROLL_MS = 250;
/** Health fraction under which the screen edge starts to pulse. */
const DANGER_FRACTION = 0.35;

/**
 * A zero-padded number that rolls toward its new value. The text is written straight to the DOM from a
 * short animation, so a score change never costs React renders.
 * @param props Target value and digit count.
 */
function RollingNumber({ value, digits }: { value: number; digits: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const from = shown.current;
    const start = performance.now();
    let raf = 0;
    /**
     * One animation step: ease-out toward the target.
     * @param now Frame timestamp.
     */
    const tick = (now: number): void => {
      const t = prefersReducedMotion() ? 1 : Math.min(1, (now - start) / ROLL_MS);
      shown.current = Math.round(from + (value - from) * (1 - (1 - t) ** 3));
      el.textContent = String(shown.current).padStart(digits, '0');
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, digits]);
  return <span ref={ref} />;
}

/**
 * Top-right score, combo multiplier and combo window. The multiplier punches up each time it grows
 * (its `key` changes), and the window bar turns red for the last fifth.
 * @param props Snapshot.
 */
export function Hud({ snap }: { snap: HudSnapshot }) {
  const filled = Math.ceil(snap.comboFraction * COMBO_SEGMENTS);
  const ending = snap.comboFraction < 0.2;
  return (
    <div className="pointer-events-none absolute right-4 top-3 flex flex-col items-end text-outline short:right-2 short:top-1">
      <div className="font-display text-[clamp(1.75rem,4.2vw,3rem)] leading-none text-bone short:text-2xl" aria-label={`Score ${snap.score}`}>
        <RollingNumber value={snap.score} digits={8} />
      </div>
      <div key={snap.multiplier} className="punch font-display text-[clamp(1.5rem,3.2vw,2.25rem)] leading-tight text-ember short:text-xl">
        x{snap.multiplier}
      </div>
      {/* Combo window: drains toward the moment the streak resets. */}
      <div className="mt-1 flex gap-[3px] border-[3px] border-black bg-black p-[3px]" aria-hidden="true">
        {Array.from({ length: COMBO_SEGMENTS }, (_, i) => (
          <span key={i} className={`h-2.5 w-3 short:h-2 short:w-2 ${i < filled ? (ending ? 'bg-blood' : 'bg-ember') : 'bg-ink-700'}`} />
        ))}
      </div>
      <div className="mt-1 font-stat text-lg font-extrabold uppercase tracking-widest text-bone-dim short:hidden">Kills {snap.kills}</div>
      {snap.defence && (
        <div className="mt-1 font-display text-[clamp(1.4rem,2.6vw,2rem)] leading-none text-lime short:text-xl" aria-label={`Money ${snap.money}`}>
          ${snap.money}
        </div>
      )}
    </div>
  );
}

/**
 * Red screen-edge pulse while the local player is nearly dead. Never shown to a downed player.
 * @param props Snapshot.
 */
export function DangerVignette({ snap }: { snap: HudSnapshot }) {
  if (!snap.localAlive || snap.hp / snap.maxHp >= DANGER_FRACTION) return null;
  return <div className="danger-pulse pointer-events-none absolute inset-0 z-10 shadow-[inset_0_0_140px_rgba(229,50,45,0.75)]" aria-hidden="true" />;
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
      className="pointer-events-none absolute left-0 top-0 text-center font-stat text-sm font-extrabold uppercase tracking-wider text-bone text-outline"
    >
      <div>
        {snap?.weapon ?? 'PISTOL'}:{snap?.ammo ?? 'INF'}
      </div>
      <div className="mx-auto mt-0.5 h-2.5 w-16 overflow-hidden border-2 border-black bg-ink-950" role="img" aria-label={`${pct}% health`}>
        <div className={pct > DANGER_FRACTION * 100 ? 'h-full bg-lime' : 'h-full bg-blood'} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
});

/**
 * A small box near the top of the screen shown briefly when something is unlocked or a wave starts. It is
 * deliberately compact (two short lines) so it never hides the fight.
 * @param props Banner text.
 */
export function UnlockNotice({ text }: { text: string }) {
  const { title, detail } = splitNotice(text);
  return (
    <div
      key={text}
      role="status"
      className="slam-in pointer-events-none absolute left-1/2 top-16 z-20 w-max max-w-[min(20rem,86vw)] -translate-x-1/2 border-[3px] border-black bg-ember px-4 py-1.5 text-center uppercase leading-tight text-ink-950 shadow-crate short:top-10 short:px-3 short:py-1"
    >
      <div className="font-display text-[clamp(0.95rem,2.2vw,1.2rem)]">{title}</div>
      {detail && <div className="font-stat text-xs font-bold normal-case tracking-wide">{detail}</div>}
    </div>
  );
}
