import { describe, expect, it } from 'vitest';
import { joinPath, listNote, pingQuality, roomDetails, roomState, sortRooms, sourceSummary } from '../../src/features/browse/browseRules';
import type { BrowseResult, BrowsedRoom, SourceResult } from '../../src/net/roomBrowser';

/**
 * A list row with sensible defaults.
 * @param over Fields to change.
 * @returns The row.
 */
function room(over: Partial<BrowsedRoom> = {}): BrowsedRoom {
  return { kind: 'server', code: 'ABCD', hostName: 'Ana', players: 1, maxPlayers: 4, phase: 'lobby', mode: 'classic', difficulty: 'expert', open: true, pingMs: 60, ...over };
}

/**
 * A source result.
 * @param status Source status.
 * @param rooms Rooms it returned.
 * @param pingMs Ping to it.
 * @returns The result.
 */
function source(status: SourceResult['status'], rooms: BrowsedRoom[] = [], pingMs: number | null = null): SourceResult {
  return { status, rooms, pingMs };
}

describe('browse rules', () => {
  it('lists joinable rooms first, then by ping', () => {
    const r: BrowseResult = {
      lan: source('ok', [room({ kind: 'lan', code: 'LLLL', pingMs: 3, open: false, phase: 'playing' })], 3),
      server: source('ok', [room({ code: 'FAR1', pingMs: 140 }), room({ code: 'NEAR', pingMs: 40 })], 40),
    };
    expect(sortRooms(r).map((x) => x.code)).toEqual(['NEAR', 'FAR1', 'LLLL']);
  });

  it('names the state and colours the ping', () => {
    expect(roomState(room())).toBe('Open');
    expect(roomState(room({ players: 4 }))).toBe('Full');
    expect(roomState(room({ phase: 'playing' }))).toBe('In match');
    expect(pingQuality(30)).toBe('good');
    expect(pingQuality(120)).toBe('ok');
    expect(pingQuality(300)).toBe('poor');
    expect(pingQuality(null)).toBe('unknown');
  });

  it('describes mode and difficulty when known', () => {
    expect(roomDetails(room({ mode: 'defence' }))).toMatch(/^Defence · /);
    expect(roomDetails(room({ mode: null, difficulty: null }))).toBe('');
  });

  it('sends server rooms through the game server even from a LAN page', () => {
    expect(joinPath(room())).toBe('/room/join?code=ABCD&via=server');
    expect(joinPath(room({ kind: 'lan' }))).toBe('/room/join?code=ABCD');
  });

  it('summarises the sources and explains an empty or broken list', () => {
    expect(sourceSummary({ lan: source('ok', [], 2), server: { ...source('ok', [], 64), region: 'Europe' } })).toBe('Game server (Europe): 64 ms · LAN host: 2 ms');
    expect(listNote(null, 0)).toMatch(/Looking/);
    expect(listNote({ lan: source('off'), server: source('down') }, 0)).toMatch(/not answering/);
    expect(listNote({ lan: source('off'), server: source('off') }, 0)).toMatch(/code/);
    expect(listNote({ lan: source('off'), server: source('ok') }, 0)).toMatch(/No open rooms/);
    expect(listNote({ lan: source('off'), server: source('ok') }, 2)).toBeNull();
  });
});
