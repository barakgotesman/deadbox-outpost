/**
 * Keyboard movement in a row of tabs or radio cards (WAI-ARIA pattern): arrows move and wrap, Home and
 * End jump to the ends. Other keys do nothing.
 * @param index Currently focused index.
 * @param count Number of items.
 * @param key `KeyboardEvent.key`.
 * @returns The index to move to, or null when the key is not a movement key.
 */
export function moveIndex(index: number, count: number, key: string): number | null {
  if (count <= 0) return null;
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return (index + 1) % count;
    case 'ArrowLeft':
    case 'ArrowUp':
      return (index - 1 + count) % count;
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}
