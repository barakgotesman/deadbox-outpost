import { describe, expect, it } from 'vitest';
import { nextStepHint, optionsTitle, startLabel, WAYS_TO_PLAY } from '../../src/features/menu/setupCopy';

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

  it('explains how friends join a hosted game, on a LAN host, the game server and the static site', () => {
    expect(nextStepHint('host', 'lan', false)).toMatch(/Wi-Fi/);
    expect(nextStepHint('host', 'cloud', false)).toMatch(/Browse rooms/);
    expect(nextStepHint('host', 'web', false)).toMatch(/Keep this tab open/);
    expect(nextStepHint('host', null, false)).toMatch(/Join a game/);
  });

  it('warns that a new solo game replaces a saved run', () => {
    expect(nextStepHint('solo', null, true)).toMatch(/replaces your saved run/);
    expect(nextStepHint('solo', null, false)).not.toMatch(/replaces/);
  });
});
