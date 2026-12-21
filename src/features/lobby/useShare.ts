import { useEffect, useRef, useState } from 'react';

/** Milliseconds the "Copied" confirmation stays visible. */
const COPIED_MS = 1800;

/** What {@link useShare} gives the buttons. */
export interface Share {
  /** Short status ("Code copied", or why copying failed), or null. */
  note: string | null;
  /** Copies the room code to the clipboard. */
  copyCode: () => Promise<void>;
  /** Opens the system share sheet with a link that opens Join with the code filled in; copies the link where there is no sheet. */
  shareLink: () => Promise<void>;
}

/**
 * Clipboard and Web Share actions for a room code, with a short confirmation note.
 * @param code The room code.
 * @returns The note and the two actions.
 */
export function useShare(code: string): Share {
  const [note, setNote] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const link = `${window.location.origin}/room/join?code=${encodeURIComponent(code)}`;

  /**
   * Shows a short status next to the buttons, then clears it.
   * @param text Message to show.
   */
  const flash = (text: string): void => {
    setNote(text);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setNote(null), COPIED_MS);
  };

  /**
   * Copies text to the clipboard and says so; a blocked clipboard gets a clear message instead of silence.
   * @param text Text to copy.
   * @param done Confirmation to show on success.
   */
  const copy = async (text: string, done: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
      flash(done);
    } catch {
      flash('Could not copy. Select it and copy by hand.');
    }
  };

  /** Opens the system share sheet if there is one, otherwise copies the link. */
  const shareLink = async (): Promise<void> => {
    if (!navigator.share) {
      await copy(link, 'Link copied');
      return;
    }
    try {
      await navigator.share({ title: 'Deadbox Outpost', text: `Join my game with code ${code}`, url: link });
    } catch (e) {
      // Closing the share sheet is not an error.
      if (!(e instanceof DOMException && e.name === 'AbortError')) await copy(link, 'Link copied');
    }
  };

  return { note, copyCode: () => copy(code, 'Code copied'), shareLink };
}
