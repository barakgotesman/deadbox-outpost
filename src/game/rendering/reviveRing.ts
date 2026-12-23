/** How the revive zone is drawn this frame. */
export interface ReviveLook {
  /** Colour of the thick ring (0xRRGGBB). */
  color: number;
  /** Opacity of the ring, pulsing 0..1. */
  opacity: number;
}

/** Ring colour while a teammate is waiting to be revived. */
const WAITING = 0xffb02e;
/** Ring colour once the bleed-out clock is nearly spent. */
const URGENT = 0xff4a2e;
/** Ring colour while the revive is under way. */
const REVIVING = 0x6dff8a;
/** Share of the bleed-out time left below which the ring turns urgent. */
const URGENT_BELOW = 0.25;

/**
 * Colour and pulse of the revive zone ring. Amber means "stand here to help", it turns red and pulses faster when
 * the downed player is close to bleeding out, and green once a teammate is reviving them. The colours stand out
 * against the bright grass, which the original pale-green outline did not.
 * @param progress Revive progress 0..1.
 * @param bleedFraction Share of the bleed-out time still left, 0..1.
 * @param time Render time in seconds.
 * @returns The ring colour and opacity.
 */
export function reviveLook(progress: number, bleedFraction: number, time: number): ReviveLook {
  const reviving = progress > 0;
  const urgent = !reviving && bleedFraction < URGENT_BELOW;
  const speed = urgent ? 9 : reviving ? 3 : 5;
  return {
    color: reviving ? REVIVING : urgent ? URGENT : WAITING,
    opacity: 0.8 + Math.sin(time * speed) * 0.2,
  };
}
