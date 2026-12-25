import { pingQuality } from '../../game/session/netStatus';
import type { LinkQuality } from '../../game/session/types';

/** How many of the three signal bars are lit for each quality. */
const LIT: Record<LinkQuality, number> = { unknown: 0, poor: 1, fair: 2, good: 3 };
/** Text and bar colour for each quality. */
const TONE: Record<LinkQuality, { text: string; bar: string }> = {
  unknown: { text: 'text-bone-dim', bar: 'bg-bone-dim' },
  poor: { text: 'text-blood', bar: 'bg-blood' },
  fair: { text: 'text-hazard', bar: 'bg-hazard' },
  good: { text: 'text-lime', bar: 'bg-lime' },
};

/**
 * A player's ping as plain inline text: three small signal bars and the milliseconds, with no box around
 * them. Colour carries quality, and the same words are in the accessible label.
 * @param props Round-trip time in ms (0 while not measured yet).
 */
export function PingReadout({ ms }: { ms: number }) {
  const quality = pingQuality(ms);
  const tone = TONE[quality];
  const rounded = Math.round(ms);
  const spoken = quality === 'unknown' ? 'Measuring connection' : `Connection ${quality}, ${rounded} milliseconds`;
  return (
    <span role="status" aria-label={spoken} title={spoken} className={`flex items-center gap-1.5 font-stat text-base font-bold tabular-nums ${tone.text}`}>
      <span className="flex h-3.5 items-end gap-[2px]" aria-hidden="true">
        {[5, 9, 13].map((h, i) => (
          <span key={h} style={{ height: h }} className={`w-[3px] ${i < LIT[quality] ? tone.bar : 'bg-ink-700'}`} />
        ))}
      </span>
      <span className="w-14 text-right">{quality === 'unknown' ? '...' : `${rounded} ms`}</span>
    </span>
  );
}
