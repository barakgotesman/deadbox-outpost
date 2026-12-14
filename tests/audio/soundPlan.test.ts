import { describe, expect, it } from 'vitest';
import { AUDIO, SFX } from '../../shared/config/audio';
import type { GameEvent } from '../../shared/state/types';
import { offCooldown, planSound, spatialize } from '../../src/services/audio/soundPlan';

const here = { x: 0, z: 0 };

describe('spatialize', () => {
  it('is full volume and centred with no listener', () => {
    expect(spatialize(50, 50, null)).toEqual({ gain: 1, pan: 0 });
  });

  it('fades with distance and is silent beyond the hearing range', () => {
    const near = spatialize(5, 0, here).gain;
    const far = spatialize(25, 0, here).gain;
    expect(near).toBeGreaterThan(far);
    expect(spatialize(AUDIO.hearingRange + 1, 0, here).gain).toBe(0);
  });

  it('pans toward the side the sound is on, within -1..1', () => {
    expect(spatialize(10, 0, here).pan).toBeGreaterThan(0);
    expect(spatialize(-10, 0, here).pan).toBeLessThan(0);
    expect(Math.abs(spatialize(500, 0, here).pan)).toBeLessThanOrEqual(1);
  });
});

describe('planSound', () => {
  const shot = (over: Partial<Extract<GameEvent, { type: 'shot' }>> = {}): GameEvent => ({
    type: 'shot', player: 0, weapon: 'pistol', fromX: 1, fromZ: 0, toX: 9, toZ: 0, first: true, ...over,
  });

  it('plays one sound per trigger pull, not per shotgun pellet', () => {
    expect(planSound(shot({ weapon: 'shotgun' }), here, 0)?.id).toBe('shot_shotgun');
    expect(planSound(shot({ weapon: 'shotgun', first: false }), here, 0)).toBeNull();
  });

  it("makes other players' shots quieter than your own", () => {
    const own = planSound(shot(), here, 0);
    const other = planSound(shot({ player: 1 }), here, 0);
    expect(other!.gain).toBeLessThan(own!.gain);
  });

  it('drops sounds too far away to hear', () => {
    expect(planSound({ type: 'explosion', x: 200, z: 0, radius: 5 }, here, 0)).toBeNull();
  });

  it('only plays personal cues for the local player', () => {
    expect(planSound({ type: 'playerHurt', player: 0, amount: 1 }, here, 0)?.id).toBe('hurt');
    expect(planSound({ type: 'playerHurt', player: 1, amount: 1 }, here, 0)).toBeNull();
    expect(planSound({ type: 'unlock', player: 1, weapon: 'smg' }, here, 0)).toBeNull();
  });

  it('plays the game-over sting for everyone', () => {
    expect(planSound({ type: 'gameOver' }, null, 0)?.id).toBe('gameover');
  });
});

describe('offCooldown', () => {
  it('allows the first play and blocks a repeat inside the cooldown', () => {
    expect(offCooldown('hit', 1000, undefined)).toBe(true);
    expect(offCooldown('hit', 1000 + SFX.hit.cooldownMs - 1, 1000)).toBe(false);
    expect(offCooldown('hit', 1000 + SFX.hit.cooldownMs, 1000)).toBe(true);
  });
});
