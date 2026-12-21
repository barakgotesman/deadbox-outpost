/** Props for {@link ChoiceRow}. */
interface ChoiceRowProps<T extends string> {
  label: string;
  options: readonly { id: T; label: string }[];
  value: T;
  /** Change handler; absent for a read-only view (everyone but the host). */
  onChange?: (value: T) => void;
}

/**
 * A row of mutually exclusive choices; the host can change it, everyone else just sees the selection.
 * @param props Group label, options, current value and change handler.
 */
export function ChoiceRow<T extends string>({ label, options, value, onChange }: ChoiceRowProps<T>) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap items-center gap-1.5">
      <span className="w-24 font-stat text-sm font-semibold uppercase tracking-widest text-bone-dim">{label}</span>
      {options.map((o) => {
        const selected = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={!onChange}
            onClick={() => onChange?.(o.id)}
            className={`border-[3px] border-black px-3 py-0.5 font-stat text-base font-extrabold uppercase tracking-wide focus-visible:outline-bone ${
              selected ? 'bg-hazard text-ink-950' : 'bg-ink-900 text-bone enabled:hover:border-hazard'
            } disabled:cursor-default`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
