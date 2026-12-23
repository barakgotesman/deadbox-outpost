import { describe, expect, it } from 'vitest';
import { CORPSES, MULTI_KILL } from '../../shared/config/combatFx';
import { CORPSE_LIFE, corpsePose, type CorpsePose } from '../../src/game/rendering/enemyDeath';
import { MultiKillTracker } from '../../src/game/rendering/multiKill';

describe('corpse pose', () => {
  const out: CorpsePose = { tilt: 0, drop: 0, slide: 0 };

  it('starts standing, falls onto its back and lies flat at the end of the fall', () => {
    expect(corpsePose(0, 0.8, out)).toBe(true);
    expect(out.tilt).toBeCloseTo(0);
    expect(out.drop).toBe(0);
    corpsePose(CORPSES.fallSeconds, 0.8, out);
    expect(out.tilt).toBeCloseTo(CORPSES.tilt);
    expect(out.drop).toBeCloseTo(0.8 - CORPSES.lyingHeight);
    expect(out.slide).toBeCloseTo(1);
  });

  it('falls faster than linear: most of the tilt happens early', () => {
    corpsePose(CORPSES.fallSeconds / 2, 0.8, out);
    expect(Math.abs(out.tilt)).toBeGreaterThan(Math.abs(CORPSES.tilt) * 0.5);
  });

  it('lies still, then sinks out of sight and is dropped at the end of its life', () => {
    corpsePose(CORPSES.fallSeconds + 0.5, 0.8, out);
    const lying = out.drop;
    corpsePose(CORPSE_LIFE - 0.05, 0.8, out);
    expect(out.drop).toBeGreaterThan(lying);
    expect(corpsePose(CORPSE_LIFE, 0.8, out)).toBe(false);
    expect(corpsePose(-1, 0.8, out)).toBe(false);
  });
});

describe('multi-kill tracker', () => {
  it('says nothing for a single kill', () => {
    expect(new MultiKillTracker().record(0)).toBeNull();
  });

  it('announces DOUBLE, TRIPLE and MASSACRE once each as a burst grows', () => {
    const t = new MultiKillTracker();
    const seen: string[] = [];
    for (let i = 0; i < 6; i++) {
      const tier = t.record(i * 0.05);
      if (tier) seen.push(tier.label);
    }
    expect(seen).toEqual(['DOUBLE', 'TRIPLE', 'MASSACRE']);
  });

  it('starts a new burst after a quiet moment', () => {
    const t = new MultiKillTracker();
    t.record(0);
    expect(t.record(0.1)?.label).toBe('DOUBLE');
    expect(t.record(0.1 + MULTI_KILL.windowSeconds + 0.5)).toBeNull();
    expect(t.record(0.1 + MULTI_KILL.windowSeconds + 0.55)?.label).toBe('DOUBLE');
  });

  it('forgets the burst on reset', () => {
    const t = new MultiKillTracker();
    t.record(0);
    t.reset();
    expect(t.record(0.05)).toBeNull();
  });
});
