import { describe, expect, it } from 'vitest';
import { NET } from '../../shared/config/net';
import { PresenceTracker, pingQuality, readNetHud, type LinkReading } from '../../src/game/session/netStatus';

/** A healthy reading; tests override the parts they care about. */
const FINE: LinkReading = { latencyMs: 40, silentMs: 100, reconnecting: false, reconnectSecondsLeft: 0, browserOnline: true };

/**
 * Builds a lobby player entry.
 * @param id Slot.
 * @param name Display name.
 * @param extra Overrides.
 */
const player = (id: number, name: string, extra: { isHost?: boolean; connected?: boolean } = {}) => ({
  id,
  name,
  isHost: extra.isHost ?? id === 0,
  connected: extra.connected ?? true,
});

describe('pingQuality', () => {
  it('is unknown until a ping was measured, then good, fair, poor', () => {
    expect(pingQuality(0)).toBe('unknown');
    expect(pingQuality(30)).toBe('good');
    expect(pingQuality(120)).toBe('fair');
    expect(pingQuality(400)).toBe('poor');
  });
});

describe('readNetHud', () => {
  it('reports a healthy link with its quality', () => {
    expect(readNetHud(FINE)).toMatchObject({ state: 'ok', quality: 'good', pingMs: 40 });
  });

  it('reports silence from the host as stalled, with the seconds', () => {
    const hud = readNetHud({ ...FINE, silentMs: NET.stallAfterMs + 4500 });
    expect(hud).toMatchObject({ state: 'stalled', quality: 'poor', silentSeconds: 6 });
  });

  it('puts offline before reconnecting before stalled', () => {
    const broken = { ...FINE, silentMs: 9000, reconnecting: true, reconnectSecondsLeft: 17 };
    expect(readNetHud(broken)).toMatchObject({ state: 'reconnecting', giveUpSeconds: 17 });
    expect(readNetHud({ ...broken, browserOnline: false })).toMatchObject({ state: 'offline', giveUpSeconds: 17 });
  });
});

describe('PresenceTracker', () => {
  const initial = new Map([[0, 'Host'], [1, 'Ana'], [2, 'Ben']]);

  it('waits for the host first when several players are away', () => {
    const t = new PresenceTracker(1, initial);
    t.onLobby([player(0, 'Host'), player(1, 'Ana'), player(2, 'Ben')], 0);
    t.onAway(new Set([2, 0]), 1000);
    expect(t.waitingFor(13_400)).toMatchObject({ name: 'Host', isHost: true, dropped: false, seconds: 12 });
  });

  it('never waits for the local player', () => {
    const t = new PresenceTracker(1, initial);
    t.onLobby([player(0, 'Host'), player(1, 'Ana')], 0);
    t.onAway(new Set([1]), 0);
    expect(t.waitingFor(5000)).toBeNull();
  });

  it('counts down the seat grace of a dropped player and announces the drop once', () => {
    const t = new PresenceTracker(1, initial);
    t.onLobby([player(0, 'Host'), player(1, 'Ana'), player(2, 'Ben', { connected: false })], 0);
    t.onAway(new Set([2]), 0);
    t.onLobby([player(0, 'Host'), player(1, 'Ana'), player(2, 'Ben', { connected: false })], 500);
    const w = t.waitingFor(10_000);
    expect(w).toMatchObject({ name: 'Ben', dropped: true, seconds: 10, graceSeconds: Math.ceil((NET.reconnectGraceMs - 10_000) / 1000) });
    expect(t.presenceOf(2)).toBe('lost');
    expect(t.currentNotes(600).map((n) => n.text)).toEqual(['Ben lost connection']);
  });

  it('announces a return only after a real absence, and clears the wait', () => {
    const t = new PresenceTracker(1, initial);
    t.onLobby([player(0, 'Host'), player(1, 'Ana'), player(2, 'Ben')], 0);
    t.onAway(new Set([2]), 1000);
    t.onAway(new Set(), 1500); // a half-second blip: no note
    expect(t.currentNotes(1600)).toEqual([]);
    t.onAway(new Set([2]), 2000);
    t.onAway(new Set(), 9000);
    expect(t.currentNotes(9100).map((n) => n.text)).toEqual(['Ben is back']);
    expect(t.waitingFor(9100)).toBeNull();
    expect(t.presenceOf(2)).toBe('here');
  });

  it('announces joins and departures but never the local player', () => {
    const t = new PresenceTracker(1, new Map([[0, 'Host'], [1, 'Ana']]));
    t.onLobby([player(0, 'Host'), player(1, 'Ana'), player(2, 'Cy')], 0);
    t.onLobby([player(0, 'Host'), player(1, 'Ana')], 100);
    expect(t.currentNotes(200).map((n) => n.text)).toEqual(['Cy joined', 'Cy left']);
  });

  it('drops notes after their lifetime and keeps only the newest few', () => {
    const t = new PresenceTracker(0, new Map([[0, 'Host']]));
    for (let i = 1; i <= 5; i++) t.onLobby([player(0, 'Host'), ...Array.from({ length: i }, (_, k) => player(k + 1, `P${k + 1}`))], i);
    expect(t.currentNotes(10).map((n) => n.text)).toEqual(['P3 joined', 'P4 joined', 'P5 joined']);
    expect(t.currentNotes(60_000)).toEqual([]);
  });
});
