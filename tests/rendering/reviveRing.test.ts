import { describe, expect, it } from 'vitest';
import { reviveLook } from '../../src/game/rendering/reviveRing';

describe('revive ring look', () => {
  it('is amber while a teammate waits and green while they are being revived', () => {
    const waiting = reviveLook(0, 1, 0);
    const reviving = reviveLook(0.4, 1, 0);
    expect(waiting.color).not.toBe(reviving.color);
    expect(reviving.color).toBe(0x6dff8a);
  });

  it('turns red when the bleed-out clock is nearly spent, unless help has arrived', () => {
    const calm = reviveLook(0, 0.8, 0);
    const urgent = reviveLook(0, 0.1, 0);
    expect(urgent.color).not.toBe(calm.color);
    expect(reviveLook(0.3, 0.1, 0).color).toBe(0x6dff8a);
  });

  it('pulses between visible values and never disappears', () => {
    for (let t = 0; t < 5; t += 0.1) {
      const { opacity } = reviveLook(0, 1, t);
      expect(opacity).toBeGreaterThanOrEqual(0.6);
      expect(opacity).toBeLessThanOrEqual(1);
    }
  });
});
