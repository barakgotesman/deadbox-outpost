import type { ReactNode } from 'react';
import { Panel } from '../../components/Panel';

/** Props for {@link Section}. */
interface SectionProps {
  title: string;
  children: ReactNode;
}

/**
 * A titled block of a guide page.
 * @param props Title and content.
 */
export function Section({ title, children }: SectionProps) {
  return (
    <Panel title={title} className="mb-5">
      <div className="space-y-3 px-5 py-4 font-stat text-lg leading-snug text-bone">{children}</div>
    </Panel>
  );
}

/** Props for {@link StatList}. */
interface StatListProps {
  /** Label and value pairs, in display order. */
  rows: readonly (readonly [string, ReactNode])[];
}

/**
 * Two-column list of labelled numbers (damage, range, speed...).
 * @param props Rows.
 */
export function StatList({ rows }: StatListProps) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 font-stat text-base">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="uppercase tracking-wide text-bone-dim">{k}</dt>
          <dd className="text-right font-bold tabular-nums text-bone sm:text-left">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Props for {@link Key}. */
interface KeyProps {
  children: ReactNode;
}

/**
 * A keyboard key cap, for control lists.
 * @param props Key label.
 */
export function Key({ children }: KeyProps) {
  return <kbd className="mx-0.5 inline-block border-2 border-black bg-ink-700 px-2 py-0.5 font-display text-sm text-hazard shadow-crate">{children}</kbd>;
}

/** Props for {@link Badge}. */
interface BadgeProps {
  children: ReactNode;
  tone?: 'ready' | 'soon';
}

/**
 * Small status tag, e.g. "Playable" or "Planned".
 * @param props Label and tone.
 */
export function Badge({ children, tone = 'ready' }: BadgeProps) {
  const style = tone === 'ready' ? 'bg-lime text-ink-950' : 'bg-ink-700 text-bone';
  return <span className={`inline-block border-2 border-black px-2 py-0.5 font-display text-xs uppercase tracking-wider ${style}`}>{children}</span>;
}

/** Which device's instructions a guide page shows. */
export type GuideDevice = 'desktop' | 'touch';

/** Props for {@link DeviceToggle}. */
interface DeviceToggleProps {
  value: GuideDevice;
  onChange: (device: GuideDevice) => void;
}

/**
 * Two-way switch between the keyboard-and-mouse and the touch version of the instructions.
 * @param props Current device and change handler.
 */
export function DeviceToggle({ value, onChange }: DeviceToggleProps) {
  const options: readonly { id: GuideDevice; label: string }[] = [
    { id: 'desktop', label: 'Keyboard & mouse' },
    { id: 'touch', label: 'Phone & tablet' },
  ];
  return (
    <div role="group" aria-label="Show instructions for" className="flex">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={`border-[3px] border-black px-3 py-1 font-display text-sm uppercase tracking-wide ${
            value === o.id ? 'bg-hazard text-ink-950' : 'bg-ink-800 text-bone hover:text-hazard'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Colour of a stat bar; fixed per kind of stat so the same colour always means the same thing. */
export type BarTone = 'hazard' | 'blood' | 'lime' | 'ember' | 'sky';

const BAR_FILL: Readonly<Record<BarTone, string>> = {
  hazard: 'bg-hazard',
  blood: 'bg-blood',
  lime: 'bg-lime',
  ember: 'bg-ember',
  sky: 'bg-[#5ec8ff]',
};

/** Props for {@link StatBar}. */
interface StatBarProps {
  label: string;
  /** Fill from 0 (empty) to 1 (full); values outside are clamped. */
  fraction: number;
  /** The number or phrase shown beside the bar. */
  text: string;
  tone?: BarTone;
}

/**
 * One stat as a chunky segmented bar with its number beside it. Bars are scaled against the strongest
 * weapon or enemy of that stat, so a longer bar always means "more than the others".
 * @param props Label, fill, text and colour.
 */
export function StatBar({ label, fraction, text, tone = 'hazard' }: StatBarProps) {
  const pct = Math.round(Math.max(0, Math.min(1, fraction)) * 100);
  return (
    <div className="grid grid-cols-[6.5rem_1fr_auto] items-center gap-3 font-stat text-base">
      <span className="uppercase tracking-wide text-bone-dim">{label}</span>
      <div
        role="meter"
        aria-label={`${label}: ${text}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        className="relative h-4 border-[3px] border-black bg-ink-800"
      >
        <div className={`h-full ${BAR_FILL[tone]}`} style={{ width: `${pct}%` }} />
        {/* Ten notches over the fill give the bar its segmented, easy-to-compare look. */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{ backgroundImage: 'repeating-linear-gradient(90deg, transparent 0 calc(10% - 2px), rgba(0,0,0,0.75) calc(10% - 2px) 10%)' }}
          aria-hidden="true"
        />
      </div>
      <span className="min-w-[6.5rem] text-right font-bold tabular-nums text-bone">{text}</span>
    </div>
  );
}
