import { PING_KINDS, PING_LABEL } from '../../../shared/config/ping';
import type { PingMode } from './usePingMode';

/** Props for {@link PingButton}. */
interface PingButtonProps {
  mode: PingMode;
  /** True when the local player is down (the button then starts on "help"). */
  downed: boolean;
}

/**
 * The touch ping button, above the aim label at the bottom right. Pressing it asks "tap where", with three small
 * choices for the kind of ping; the next tap on the map sends it.
 * @param props The ping mode and whether the player is down.
 */
export function PingButton({ mode, downed }: PingButtonProps) {
  return (
    <div className="absolute bottom-24 right-5 z-20 flex flex-col items-end gap-2 short:bottom-16">
      {mode.armed && (
        <>
          <p role="status" className="border-[3px] border-black bg-ink-900/90 px-2 py-0.5 font-stat text-xs font-extrabold uppercase text-hazard">
            Tap the map
          </p>
          <div role="radiogroup" aria-label="Ping type" className="flex gap-1.5">
            {PING_KINDS.map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={mode.kind === k}
                onClick={() => mode.setKind(k)}
                className={`border-[3px] px-2 py-1 font-display text-[11px] uppercase ${
                  mode.kind === k ? 'border-hazard bg-hazard text-ink-950' : 'border-black bg-ink-900/90 text-bone'
                }`}
              >
                {PING_LABEL[k]}
              </button>
            ))}
          </div>
        </>
      )}
      <button
        type="button"
        aria-label="Ping teammates"
        aria-pressed={mode.armed}
        onClick={() => mode.toggle(downed)}
        className={`h-12 w-12 rounded-full border-[3px] border-black font-display text-xs uppercase shadow-crate active:translate-y-0.5 ${
          mode.armed ? 'bg-hazard text-ink-950' : 'bg-ink-900/90 text-bone'
        }`}
      >
        Ping
      </button>
    </div>
  );
}
