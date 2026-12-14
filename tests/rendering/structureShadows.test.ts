import { describe, expect, it } from 'vitest';
import { SHADOW } from '../../shared/config/render';
import { placeShadow } from '../../src/game/rendering/shadowMath';

describe('placeShadow', () => {
  it('throws the shadow away from the sun, farther for taller buildings', () => {
    const low = placeShadow(0, 0, 2, 2, 1);
    const tall = placeShadow(0, 0, 2, 2, 4);
    // The sun is at -x, +z of the player, so shadows fall toward +x and -z.
    expect(Math.sign(tall.cx)).toBe(-Math.sign(SHADOW.offsetX));
    expect(Math.sign(tall.cz)).toBe(-Math.sign(SHADOW.offsetZ));
    expect(Math.hypot(tall.cx, tall.cz)).toBeGreaterThan(Math.hypot(low.cx, low.cz));
  });

  it('stretches along the sun direction by the building height', () => {
    const flat = placeShadow(0, 0, 2, 2, 0);
    const tall = placeShadow(0, 0, 2, 2, 3);
    expect(flat.sz).toBeCloseTo(2);
    expect(tall.sz).toBeGreaterThan(flat.sz);
    // Across the sun direction it stays as wide as the building (a little wider for softness).
    expect(tall.sx).toBeGreaterThanOrEqual(2);
  });

  it('is centred on the building when it has no height', () => {
    const p = placeShadow(5, -3, 2, 2, 0);
    expect(p.cx).toBeCloseTo(5);
    expect(p.cz).toBeCloseTo(-3);
  });
});
