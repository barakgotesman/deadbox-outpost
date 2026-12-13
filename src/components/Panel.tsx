import type { HTMLAttributes, ReactNode } from 'react';

/** Props for {@link Panel}. */
interface PanelProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  /** Optional title shown in a bar across the top. */
  title?: ReactNode;
  /** Draws the hazard stripe along the top edge (system states only). */
  striped?: boolean;
}

/**
 * A crate-like container: ink fill, thick border, hard shadow, optional title bar and hazard-stripe edge.
 * @param props Native div props plus `title` and `striped`.
 */
export function Panel({ title, striped = false, className = '', children, ...rest }: PanelProps) {
  return (
    <div className={`border-[3px] border-black bg-ink-900 shadow-crate-lg ${className}`} {...rest}>
      {striped && <div className="hazard-stripe h-2.5 border-b-[3px] border-black" aria-hidden="true" />}
      {title && (
        <div className="border-b-[3px] border-black bg-ink-800 px-4 py-2 font-display text-sm uppercase tracking-wider text-hazard">{title}</div>
      )}
      {children}
    </div>
  );
}
