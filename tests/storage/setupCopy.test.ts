import { describe, expect, it } from 'vitest';
import { optionsTitle, startLabel, unseenHint, unseenTabs, WAYS_TO_PLAY } from '../../src/features/menu/setupCopy';

describe('setup copy', () => {
  it('offers the four ways to play, each with an explanation', () => {
    expect(WAYS_TO_PLAY.map((w) => w.id)).toEqual(['solo', 'host', 'join', 'browse']);
    for (const w of WAYS_TO_PLAY) expect(w.text.length).toBeGreaterThan(10);
  });

  it('names the start button after what it does', () => {
    expect(startLabel('solo')).toBe('Play');
    expect(startLabel('host')).toBe('Create room');
    expect(optionsTitle('host')).toBe('Host a game');
  });

  it('asks a host to look at every tab before creating the room', () => {
    expect(unseenTabs('host', new Set(['room']))).toEqual(['mode', 'difficulty']);
    expect(unseenTabs('host', new Set(['room', 'mode', 'difficulty']))).toEqual([]);
    expect(unseenTabs('solo', new Set(['mode']))).toEqual([]);
    expect(unseenHint(['mode', 'difficulty'])).toBe('Check Mode and Difficulty to continue.');
    expect(unseenHint(['difficulty'])).toBe('Check Difficulty to continue.');
  });
});
