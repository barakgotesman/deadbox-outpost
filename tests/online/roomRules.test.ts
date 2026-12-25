import { describe, expect, it } from 'vitest';
import type { RoomInfo } from '../../shared/protocol/messages';
import { blocker, codeFromLink, describeClose, formStatus, serverFromLink } from '../../src/features/online/roomRules';
import { CLOSE_ROOM_NOT_FOUND, CLOSE_TIMEOUT } from '../../src/net/closeCodes';

/**
 * Builds a room status with sensible defaults.
 * @param extra Fields to override.
 */
const room = (extra: Partial<RoomInfo> = {}): RoomInfo => ({
  hasHost: true,
  phase: 'lobby',
  players: 1,
  maxPlayers: 4,
  roomCode: 'ABCD',
  joinUrls: [],
  ...extra,
});

describe('codeFromLink', () => {
  it('keeps letters and digits, upper-cased and capped to the code length', () => {
    expect(codeFromLink('?code=ab3d')).toBe('AB3D');
    expect(codeFromLink('?code=AB-CD%20EF')).toBe('ABCD');
  });

  it('returns an empty string when the code is missing', () => {
    expect(codeFromLink('')).toBe('');
    expect(codeFromLink('?other=1')).toBe('');
  });
});

describe('blocker', () => {
  it('explains a missing host and an unanswered status', () => {
    expect(blocker('join', null, true)).toMatch(/No host found/);
    expect(blocker('join', null, false)).toMatch(/Looking for the host/);
  });

  it('refuses to open a second room, but lets the host open when none exists', () => {
    expect(blocker('host', room(), false)).toMatch(/already open/);
    expect(blocker('host', room({ hasHost: false }), false)).toBeNull();
  });

  it('refuses a join with no room, a running match or a full room', () => {
    expect(blocker('join', room({ hasHost: false }), false)).toMatch(/No room is open/);
    expect(blocker('join', room({ phase: 'playing' }), false)).toMatch(/already running/);
    expect(blocker('join', room({ players: 4 }), false)).toMatch(/full/);
    expect(blocker('join', room(), false)).toBeNull();
  });
});

describe('describeClose', () => {
  it('says the host left, without offering a retry', () => {
    const r = describeClose({ closeCode: 1000, errorCode: 'host_left', errorMessage: 'The host left the room.', mode: 'join' });
    expect(r.message).toBe('The host left the room.');
    expect(r.endInfo).toEqual({ title: 'The host left', retry: false });
  });

  it('says the seat was given away, without a retry', () => {
    const r = describeClose({ closeCode: 1000, errorCode: 'session_expired', errorMessage: 'Session expired.', mode: 'join' });
    expect(r.endInfo).toEqual({ title: 'Your seat was given away', retry: false });
  });

  it('treats a plain drop as a lost connection and offers a retry to guests only', () => {
    const guest = describeClose({ closeCode: 1006, errorCode: null, errorMessage: null, mode: 'join' });
    expect(guest.message).toBe('The connection to the host was lost.');
    expect(guest.endInfo).toEqual({ title: 'Connection lost', retry: true });
    expect(describeClose({ closeCode: 1006, errorCode: null, errorMessage: null, mode: 'host' }).endInfo.retry).toBe(false);
  });

  it('describes a polite close as a closed room', () => {
    const r = describeClose({ closeCode: 1000, errorCode: null, errorMessage: null, mode: 'join' });
    expect(r).toEqual({ message: 'The room was closed.', endInfo: { title: 'Room closed', retry: false } });
  });

  it('explains an unknown room code and a blocked direct connection', () => {
    expect(describeClose({ closeCode: CLOSE_ROOM_NOT_FOUND, errorCode: null, errorMessage: null, mode: 'join' }).message).toMatch(/No room has this code/);
    expect(describeClose({ closeCode: CLOSE_TIMEOUT, errorCode: null, errorMessage: null, mode: 'join' }).message).toMatch(/blocking a direct connection/);
  });
});

describe('formStatus', () => {
  const base = { mode: 'join' as const, byCode: true, cloud: false, message: null, blockedBy: null, needsCode: false, info: null };

  it('shows the latest problem first, then what blocks, then the missing code', () => {
    expect(formStatus({ ...base, message: 'Enter a name first.', blockedBy: 'x', needsCode: true })).toBe('Enter a name first.');
    expect(formStatus({ ...base, blockedBy: 'No room is open yet.', needsCode: true })).toBe('No room is open yet.');
    expect(formStatus({ ...base, needsCode: true })).toBe('Enter the 4-letter room code from your friend.');
  });

  it('says what is ready when nothing is wrong', () => {
    expect(formStatus({ ...base, mode: 'host' })).toBe('Ready: you will be the host.');
    expect(formStatus({ ...base, mode: 'host', cloud: true })).toBe('Ready: your room will run on the game server.');
    expect(formStatus(base)).toBe('Ready to join.');
    expect(formStatus({ ...base, byCode: false, info: room({ players: 2 }) })).toBe('Room found (2/4 players).');
  });
});

describe('serverFromLink', () => {
  it('is true only for links that name the game server', () => {
    expect(serverFromLink('?code=ABCD&via=server')).toBe(true);
    expect(serverFromLink('?code=ABCD')).toBe(false);
    expect(serverFromLink('?via=lan')).toBe(false);
  });
});
