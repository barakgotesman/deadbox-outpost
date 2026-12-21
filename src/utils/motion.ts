/**
 * Whether the visitor asked their system for less motion.
 * @returns True if animations should not start by themselves (false when the browser cannot say).
 */
export function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}
