import { describe, expect, it } from 'vitest';
import { eventSchema } from '../../shared/protocol/messages';

describe('combat-feel events', () => {
  it('accepts an enemy hit and a hurt event with its source', () => {
    expect(eventSchema.safeParse({ type: 'enemyHit', zombie: 7 }).success).toBe(true);
    expect(eventSchema.safeParse({ type: 'playerHurt', player: 0, amount: 10, fromX: 3, fromZ: -2 }).success).toBe(true);
  });

  it('requires the enemy id on a hit and the id and kind on a kill', () => {
    expect(eventSchema.safeParse({ type: 'hit', x: 0, z: 0, dirX: 1, dirZ: 0, zombie: 4 }).success).toBe(true);
    expect(eventSchema.safeParse({ type: 'hit', x: 0, z: 0, dirX: 1, dirZ: 0 }).success).toBe(false);
    const kill = { type: 'kill', player: 0, x: 1, z: 2, dirX: 1, dirZ: 0, points: 100, multiplier: 1, zombie: 4, kind: 'runner' };
    expect(eventSchema.safeParse(kill).success).toBe(true);
    expect(eventSchema.safeParse({ ...kill, kind: 'dragon' }).success).toBe(false);
    expect(eventSchema.safeParse({ ...kill, kind: undefined }).success).toBe(false);
  });

  it('rejects a hurt event without a source and a non-numeric enemy id', () => {
    expect(eventSchema.safeParse({ type: 'playerHurt', player: 0, amount: 10 }).success).toBe(false);
    expect(eventSchema.safeParse({ type: 'enemyHit', zombie: 'x' }).success).toBe(false);
  });
});
