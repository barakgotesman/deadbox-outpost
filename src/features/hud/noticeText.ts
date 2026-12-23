/**
 * Splits a banner into its headline and a smaller detail line ("MINIGUN UNLOCKED - equipped (slot 4)").
 * @param text Banner text.
 * @returns The headline and the detail (empty when there is none).
 */
export function splitNotice(text: string): { title: string; detail: string } {
  const at = text.indexOf(' - ');
  return at < 0 ? { title: text, detail: '' } : { title: text.slice(0, at), detail: text.slice(at + 3) };
}
