import { afterEach, describe, expect, it, vi } from 'vitest';
import { NET } from '../../shared/config/net';
import { checkCloudServer, cloudSocketUrl, createCloudRoom, normalizeServerBase } from '../../src/net/cloudRooms';
import { lanRoomFromInfo } from '../../src/net/roomBrowser';

afterEach(() => {
  vi.unstubAllGlobals();
});

/**
 * Makes `fetch` answer with one JSON response.
 * @param status HTTP status.
 * @param body Response body.
 */
function answer(status: number, body: unknown): void {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })));
}

describe('normalizeServerBase', () => {
  it('accepts https, wss and bare host names', () => {
    expect(normalizeServerBase('https://rooms.example.app/')).toBe('https://rooms.example.app');
    expect(normalizeServerBase('wss://rooms.example.app')).toBe('https://rooms.example.app');
    expect(normalizeServerBase('rooms.example.app')).toBe('https://rooms.example.app');
    expect(normalizeServerBase('http://localhost:3000')).toBe('http://localhost:3000');
  });

  it('rejects empty and invalid values', () => {
    expect(normalizeServerBase(undefined)).toBeNull();
    expect(normalizeServerBase('  ')).toBeNull();
    expect(normalizeServerBase('ftp://x')).toBeNull();
  });
});

describe('cloudSocketUrl', () => {
  it('builds the room socket address', () => {
    expect(cloudSocketUrl('https://rooms.example.app', 'abcd')).toBe('wss://rooms.example.app/ws/ABCD');
    expect(cloudSocketUrl('http://localhost:3000', 'ABCD')).toBe('ws://localhost:3000/ws/ABCD');
  });
});

describe('checkCloudServer', () => {
  it('accepts a healthy server on the same protocol', async () => {
    answer(200, { ok: true, protocol: NET.protocolVersion, rooms: 1, maxRooms: 8 });
    await expect(checkCloudServer('https://x')).resolves.toMatchObject({ rooms: 1 });
  });

  it('rejects a server on another protocol version', async () => {
    answer(200, { ok: true, protocol: NET.protocolVersion + 1, rooms: 0, maxRooms: 8 });
    await expect(checkCloudServer('https://x')).rejects.toThrow(/different version/);
  });
});

describe('createCloudRoom', () => {
  it('returns the new code', async () => {
    answer(201, { code: 'ABCD' });
    await expect(createCloudRoom('https://x', true)).resolves.toBe('ABCD');
  });

  it('explains refusals in words', async () => {
    answer(503, { error: 'server_full' });
    await expect(createCloudRoom('https://x', true)).rejects.toThrow(/full/);
  });
});

describe('lanRoomFromInfo', () => {
  const info = { hasHost: true, phase: 'lobby' as const, players: 2, maxPlayers: 4, roomCode: 'WXYZ', joinUrls: [], hostName: 'Ana', mode: 'defence' as const, difficulty: 'expert' as const };

  it('turns a LAN host room into a list row', () => {
    expect(lanRoomFromInfo(info, 5)).toMatchObject({ kind: 'lan', code: 'WXYZ', hostName: 'Ana', open: true, pingMs: 5, mode: 'defence' });
  });

  it('skips a LAN host with no room open, and marks a running match closed', () => {
    expect(lanRoomFromInfo({ ...info, hasHost: false }, 5)).toBeNull();
    expect(lanRoomFromInfo({ ...info, phase: 'playing' }, 5)?.open).toBe(false);
  });
});
