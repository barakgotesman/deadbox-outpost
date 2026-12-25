import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { moveIndex } from '../utils/keyNav';

/** One tab: its id, name, and the value it currently holds (shown under the name). */
export interface TabItem<T extends string> {
  id: T;
  label: string;
  value: string;
  /** True once the player has looked at this tab (shows a check mark); leave unset when it does not matter. */
  done?: boolean;
}

/** Props for {@link Tabs}. */
interface TabsProps<T extends string> {
  /** Accessible name of the tab list. */
  label: string;
  tabs: readonly TabItem<T>[];
  active: T;
  onChange: (id: T) => void;
  /** Content of the active tab. */
  children: ReactNode;
  /** Classes for the panel; give it a fixed height so switching tabs never resizes the dialog. */
  panelClassName?: string;
  /** Focus the active tab when mounted (the first thing a dialog's keyboard user lands on). */
  autoFocus?: boolean;
}

/**
 * Folder-style tabs over one panel. Each tab shows its name and current value, so the whole setup can be
 * read without opening every tab. Follows the WAI-ARIA tabs pattern: arrows, Home and End move between
 * tabs, and only the active tab is in the Tab order.
 * @param props Tabs, active tab, change handler and panel content.
 */
export function Tabs<T extends string>({ label, tabs, active, onChange, children, panelClassName = '', autoFocus = false }: TabsProps<T>) {
  const id = useId();
  const listRef = useRef<HTMLDivElement>(null);

  /**
   * Switches tab with the arrow keys and moves focus with it.
   * @param e Keydown event on the tab list.
   */
  const onKey = (e: KeyboardEvent<HTMLDivElement>): void => {
    const next = moveIndex(tabs.findIndex((t) => t.id === active), tabs.length, e.key);
    if (next === null) return;
    e.preventDefault();
    onChange(tabs[next].id);
    listRef.current?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
  };

  return (
    <>
      <div ref={listRef} role="tablist" aria-label={label} className="flex border-b-[3px] border-black bg-ink-950" onKeyDown={onKey}>
        {tabs.map((t) => {
          const selected = t.id === active;
          return (
            <button
              key={t.id}
              id={`${id}-tab-${t.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`${id}-panel`}
              tabIndex={selected ? 0 : -1}
              autoFocus={autoFocus && selected}
              onClick={() => onChange(t.id)}
              className={`relative -mb-[3px] flex min-w-0 flex-1 cursor-pointer flex-col items-start border-x-[3px] border-t-[3px] px-3 py-1.5 text-left focus-visible:outline-bone first:border-l-0 short:py-1 ${
                selected ? 'border-black border-b-[3px] border-b-ink-900 bg-ink-900' : 'border-transparent border-b-[3px] border-b-black bg-ink-950 hover:bg-ink-800'
              }`}
            >
              {selected && <span className="absolute inset-x-0 top-0 h-1 bg-hazard" aria-hidden="true" />}
              <span className={`flex items-center gap-1 font-display text-xs uppercase tracking-wider ${selected ? 'text-hazard' : 'text-bone-dim'}`}>
                {t.label}
                {t.done !== undefined && (
                  <span className={t.done ? 'text-lime' : 'text-ink-700'} aria-label={t.done ? 'seen' : 'not seen yet'}>
                    {t.done ? '✓' : '•'}
                  </span>
                )}
              </span>
              <span className={`w-full truncate font-stat text-base font-extrabold ${selected ? 'text-bone' : 'text-bone-dim'}`}>{t.value}</span>
            </button>
          );
        })}
      </div>
      <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-tab-${active}`} className={panelClassName}>
        {children}
      </div>
    </>
  );
}
