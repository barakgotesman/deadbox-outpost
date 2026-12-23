import { describe, expect, it } from 'vitest';
import { formatDuration, rankHeadline } from '../../src/features/game-over/runRecord';
import { bestRunText } from '../../src/features/menu/useBestRun';

describe('run record text', () => {
  it('formats durations as m:ss', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(187.9)).toBe('3:07');
    expect(formatDuration(-4)).toBe('0:00');
  });

  it('words the rank headline', () => {
    expect(rankHeadline(1, true)).toBe('New best!');
    expect(rankHeadline(4, true)).toBe('Rank #4');
    expect(rankHeadline(null, true)).toBe('Not in the top 10');
    expect(rankHeadline(null, false)).toBeNull();
  });

  it('describes a best run per mode', () => {
    const run = { name: 'A', score: 900, kills: 5, seconds: 30, wave: 6, date: 1 };
    expect(bestRunText('classic', null)).toMatch(/No best/);
    expect(bestRunText('classic', run)).toBe('Best: 900 points');
    expect(bestRunText('defence', run)).toBe('Best: wave 6, 900 points');
  });
});
