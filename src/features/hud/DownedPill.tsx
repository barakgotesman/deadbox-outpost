/** Props for {@link DownedPill}. */
interface DownedPillProps {
  /** Whole seconds before the local player bleeds out. */
  bleedSeconds: number;
  /** Revive progress 0..1 while a teammate stands next to them. */
  reviveProgress: number;
}

/**
 * A slim "Down" tag shown while the local player waits for a revive. The camera stays on their body, so this
 * only says how long they have and whether help has arrived; a teammate who is out of view sees the downed
 * marker on the edge of their own screen.
 * @param props Bleed-out seconds and revive progress.
 */
export function DownedPill({ bleedSeconds, reviveProgress }: DownedPillProps) {
  const reviving = reviveProgress > 0;
  return (
    <div
      role="status"
      className="pointer-events-none absolute left-1/2 top-16 z-20 flex -translate-x-1/2 items-center gap-2 border-[3px] border-black bg-ink-900/90 px-3 py-1 font-stat text-sm font-extrabold uppercase tracking-wide shadow-crate short:top-10"
    >
      <span className="text-blood">Down</span>
      <span className="text-bone-dim">{reviving ? 'Reviving' : `${bleedSeconds}s`}</span>
      {reviving && (
        <span className="block h-2.5 w-20 border-2 border-black bg-ink-950" aria-hidden="true">
          <span className="block h-full bg-lime" style={{ width: `${Math.round(reviveProgress * 100)}%` }} />
        </span>
      )}
    </div>
  );
}
