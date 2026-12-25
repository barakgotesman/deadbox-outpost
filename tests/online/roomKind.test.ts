import { describe, expect, it } from 'vitest';
import { moveIndex } from '../../src/utils/keyNav';
import { backendOfKind, defaultHostKind, hostOptions, roomKindOf } from '../../src/features/online/roomKind';
import { pickBackend } from '../../src/hooks/backendRules';

describe('host options', () => {
  it('offers cloud and LAN on a LAN host page with the game server up', () => {
    const o = hostOptions(true, true);
    expect(o.map((x) => [x.kind, x.available])).toEqual([
      ['cloud', true],
      ['lan', true],
    ]);
    expect(defaultHostKind(o)).toBe('cloud');
  });

  it('explains why LAN is not possible on the website', () => {
    const [, lan] = hostOptions(false, true);
    expect(lan.available).toBe(false);
    expect(lan.reason).toMatch(/Host LAN game\.bat/);
  });

  it('turns cloud into peer-to-peer when the game server is down', () => {
    const o = hostOptions(false, false);
    expect(o[0]).toMatchObject({ kind: 'p2p', available: true });
    expect(defaultHostKind(o)).toBe('p2p');
  });

  it('offers nothing while still checking', () => {
    expect(defaultHostKind(hostOptions(null, null))).toBeNull();
  });

  it('maps room types to backends and back', () => {
    expect(backendOfKind('p2p')).toBe('web');
    expect(backendOfKind('cloud')).toBe('cloud');
    expect(roomKindOf('web')).toBe('p2p');
    expect(roomKindOf('checking')).toBeNull();
  });
});

describe('default backend', () => {
  it('prefers the LAN host, then the game server, then peer-to-peer', () => {
    expect(pickBackend(true, null)).toBe('lan');
    expect(pickBackend(false, true)).toBe('cloud');
    expect(pickBackend(false, false)).toBe('web');
    expect(pickBackend(null, true)).toBe('checking');
    expect(pickBackend(false, null)).toBe('checking');
  });
});

describe('tab keyboard movement', () => {
  it('wraps with arrows and jumps with Home and End', () => {
    expect(moveIndex(0, 2, 'ArrowRight')).toBe(1);
    expect(moveIndex(1, 2, 'ArrowRight')).toBe(0);
    expect(moveIndex(0, 4, 'ArrowLeft')).toBe(3);
    expect(moveIndex(2, 4, 'Home')).toBe(0);
    expect(moveIndex(0, 4, 'End')).toBe(3);
    expect(moveIndex(0, 4, 'Enter')).toBeNull();
  });
});
