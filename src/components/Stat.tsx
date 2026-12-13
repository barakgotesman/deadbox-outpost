import type { ReactNode } from 'react';

/** Props for {@link Stat}. */
interface StatProps {
  label: string;
  value: ReactNode;
  /** Colour class for the value (default bone). */
  tone?: string;
}

/**
 * A labelled number: small caption over a big tabular numeral.
 * @param props Label, value and optional tone.
 */
export function Stat({ label, value, tone = 'text-bone' }: StatProps) {
  return (
    <div className="flex flex-col items-center">
      <span className="font-stat text-sm font-semibold uppercase tracking-widest text-bone-dim">{label}</span>
      <span className={`font-display text-4xl leading-none ${tone}`}>{value}</span>
    </div>
  );
}
