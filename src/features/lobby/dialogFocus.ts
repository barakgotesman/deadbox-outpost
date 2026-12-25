import { useEffect } from 'react';

/** Elements that can take keyboard focus inside a dialog. */
const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Keeps Tab and Shift+Tab inside a modal dialog: from the last focusable element Tab wraps to the
 * first, and the other way round.
 * @param root The dialog element.
 * @param e The keydown event (only Tab is handled).
 */
export function trapTab(root: HTMLElement, e: { key: string; shiftKey: boolean; preventDefault: () => void }): void {
  if (e.key !== 'Tab') return;
  const items = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)];
  if (items.length === 0) return;
  const first = items[0];
  const last = items[items.length - 1];
  const active = document.activeElement;
  if (e.shiftKey && (active === first || !root.contains(active))) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && active === last) {
    e.preventDefault();
    first.focus();
  }
}

/** While mounted, remembers what had focus and gives focus back to it on unmount (closing a dialog returns to its button). */
export function useRestoreFocus(): void {
  useEffect(() => {
    const before = document.activeElement;
    return () => {
      if (before instanceof HTMLElement) before.focus();
    };
  }, []);
}
