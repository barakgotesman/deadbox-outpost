import type { DefenceHud as DefenceData, HudSnapshot } from '../../game/session/types';

/** Segments of the base condition meter. */
const BASE_SEGMENTS = 10;

/** Props for {@link BaseMeter}. */
interface BaseMeterProps {
  data: DefenceData;
}

/**
 * Condition of the base house as a segmented meter. The base is the one thing with a gauge, because losing it ends
 * the run; every other building shows its damage on the model itself. Flashes red while enemies are hitting it.
 * @param props Defence data.
 */
function BaseMeter({ data }: BaseMeterProps) {
  const filled = Math.ceil(data.baseFraction * BASE_SEGMENTS);
  const tone = data.baseFraction > 0.6 ? 'bg-lime' : data.baseFraction > 0.3 ? 'bg-ember' : 'bg-blood';
  return (
    <div className={`flex items-center gap-2 ${data.baseUnderAttack ? 'danger-pulse' : ''}`} role="meter" aria-label="Base condition" aria-valuenow={Math.round(data.baseFraction * 100)} aria-valuemin={0} aria-valuemax={100}>
      <span className="font-display text-xs uppercase tracking-widest text-bone">Base</span>
      <div className="flex gap-[3px] border-[3px] border-black bg-black p-[3px]" aria-hidden="true">
        {Array.from({ length: BASE_SEGMENTS }, (_, i) => (
          <span key={i} className={`h-2.5 w-3 short:h-2 short:w-2 ${i < filled ? tone : 'bg-ink-700'}`} />
        ))}
      </div>
      <span className="w-10 font-stat text-sm font-extrabold tabular-nums text-bone">{Math.round(data.baseFraction * 100)}%</span>
    </div>
  );
}

/** Props for {@link DefenceHud}. */
interface DefenceHudProps {
  snap: HudSnapshot;
  /** Starts the next wave early (build break only); omitted when the player cannot. */
  onStartWave?: () => void;
  /** Show the keyboard hint (desktop). */
  showKeys?: boolean;
}

/**
 * Defence HUD, top centre: the wave number, the build-break countdown with a "start now" button (or how many
 * enemies are left), the base condition, an under-attack warning and the respawn countdown.
 * @param props Snapshot and handlers.
 */
export function DefenceHud({ snap, onStartWave, showKeys = false }: DefenceHudProps) {
  const d = snap.defence;
  if (!d) return null;
  const mins = Math.floor(d.countdown / 60);
  const secs = String(d.countdown % 60).padStart(2, '0');
  return (
    <>
      <div className="pointer-events-none absolute left-1/2 top-3 z-10 flex -translate-x-1/2 flex-col items-center gap-1 text-outline short:top-1">
        <div className="font-display text-[clamp(1.25rem,2.6vw,1.9rem)] uppercase leading-none text-hazard">Wave {d.wave}</div>
        {d.phase === 'build' ? (
          <div className="flex items-center gap-2 font-stat text-base font-extrabold uppercase tracking-wider text-bone short:text-sm">
            <span>
              Build time {mins}:{secs}
            </span>
            {onStartWave && (
              <button
                onClick={onStartWave}
                className="pointer-events-auto cursor-pointer border-[3px] border-black bg-hazard px-2 py-0.5 font-display text-xs text-ink-950 shadow-crate hover:bg-[#ffd750] active:translate-y-0.5"
              >
                {showKeys && <span className="mr-1 border-2 border-black bg-ink-950 px-1 text-hazard">G</span>}
                Start now
              </button>
            )}
          </div>
        ) : (
          <div className="font-stat text-base font-extrabold uppercase tracking-wider text-bone short:text-sm">Zombies left {d.remaining}</div>
        )}
        <BaseMeter data={d} />
        {d.baseUnderAttack && <div className="danger-pulse font-display text-sm uppercase tracking-wider text-blood">Base under attack!</div>}
      </div>
      {!snap.localAlive && !snap.gameOver && (
        <div className="pointer-events-none absolute left-1/2 top-1/3 z-20 -translate-x-1/2 border-[3px] border-black bg-ink-900/90 px-6 py-3 text-center font-display text-xl uppercase text-bone shadow-crate-lg text-outline">
          You fell. Back at the base in <span className="text-hazard">{d.respawnSeconds}</span>
        </div>
      )}
    </>
  );
}
