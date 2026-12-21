import { NET } from '../../../shared/config/net';
import type { LobbyMessage } from '../../../shared/protocol/messages';
import type { LinkQuality, NetHud, PresenceNote, WaitingFor } from './types';

/** Round-trip times (ms) below which a link counts as good / fair; anything slower is poor. */
const GOOD_PING_MS = 80;
const FAIR_PING_MS = 180;
/** A teammate must be away this long (ms) before their return is announced (short blips are noise). */
const BACK_NOTE_AFTER_MS = 3000;
/** How long (ms) a presence note stays on screen, and how many show at once. */
const NOTE_LIFETIME_MS = 4500;
const MAX_NOTES = 3;

/** The link as seen by a local game: nothing to report. */
export const LOCAL_NET: NetHud = { pingMs: 0, quality: 'unknown', state: 'ok', giveUpSeconds: 0, silentSeconds: 0 };

/**
 * Classifies a round-trip time.
 * @param ms Round-trip time in milliseconds (0 or less means not measured yet).
 * @returns `unknown` until measured, then `good`, `fair` or `poor`.
 */
export function pingQuality(ms: number): LinkQuality {
  if (!(ms > 0)) return 'unknown';
  if (ms < GOOD_PING_MS) return 'good';
  return ms < FAIR_PING_MS ? 'fair' : 'poor';
}

/**
 * A healthy link with the given ping, for screens that only know the round-trip time (the lobby).
 * @param ms Round-trip time in milliseconds (0 while unmeasured).
 * @returns The link state for the signal badge.
 */
export function netHudFromPing(ms: number): NetHud {
  return { pingMs: ms, quality: pingQuality(ms), state: 'ok', giveUpSeconds: 0, silentSeconds: 0 };
}

/** What the connection can tell us about itself (a subset of `HostClient`, so tests need no sockets). */
export interface LinkReading {
  latencyMs: number;
  /** Milliseconds since the last host message. */
  silentMs: number;
  reconnecting: boolean;
  /** Whole seconds before reconnecting gives up (0 when not reconnecting). */
  reconnectSecondsLeft: number;
  /** `navigator.onLine`: false when the browser knows it has no network. */
  browserOnline: boolean;
}

/**
 * Turns a raw connection reading into the HUD's link state. An offline browser is reported before a
 * reconnect (it explains the reconnect); a reconnect before silence (silence is the milder symptom).
 * @param r Raw reading.
 * @returns State for the badge and notice.
 */
export function readNetHud(r: LinkReading): NetHud {
  let state: NetHud['state'] = 'ok';
  if (!r.browserOnline) state = 'offline';
  else if (r.reconnecting) state = 'reconnecting';
  else if (r.silentMs > NET.stallAfterMs) state = 'stalled';
  return {
    pingMs: r.latencyMs,
    // A silent or broken link is poor whatever the last ping said.
    quality: state === 'ok' ? pingQuality(r.latencyMs) : 'poor',
    state,
    giveUpSeconds: state === 'offline' || state === 'reconnecting' ? r.reconnectSecondsLeft : 0,
    silentSeconds: state === 'stalled' ? Math.floor(r.silentMs / 1000) : 0,
  };
}

/** What the tracker remembers about one teammate. */
interface Known {
  name: string;
  connected: boolean;
}

/**
 * Follows who is in the match, who is idle and who dropped, from the lobby and snapshot messages. It
 * produces the "waiting for the host, 12 s" data and the short join / leave notes. It keeps no clock of
 * its own: every call is given `now` (ms), which keeps it deterministic under test.
 */
export class PresenceTracker {
  private readonly known = new Map<number, Known>();
  /** When each currently away player went away (ms). */
  private readonly awaySince = new Map<number, number>();
  private notes: (PresenceNote & { until: number })[] = [];
  private nextNote = 1;
  private hostId = 0;

  /**
   * @param localId This screen's player id (never announced: the badge covers our own link).
   * @param initial Players known when the match began, treated as connected.
   */
  constructor(
    private readonly localId: number,
    initial: ReadonlyMap<number, string>,
  ) {
    for (const [id, name] of initial) this.known.set(id, { name, connected: true });
  }

  /**
   * Applies a lobby message: announces players who joined, dropped or left.
   * @param players Players listed by the host.
   * @param now Current time (ms).
   */
  onLobby(players: LobbyMessage['players'], now: number): void {
    const listed = new Set<number>();
    for (const p of players) {
      listed.add(p.id);
      if (p.isHost) this.hostId = p.id;
      const before = this.known.get(p.id);
      if (p.id !== this.localId) {
        if (!before) this.note(`${p.name} joined`, 'good', now);
        else if (before.connected && !p.connected) this.note(`${p.name} lost connection`, 'bad', now);
        // A return is announced by `onAway`, which knows how long they were gone.
      }
      this.known.set(p.id, { name: p.name, connected: p.connected });
    }
    for (const [id, k] of [...this.known]) {
      if (listed.has(id)) continue;
      this.known.delete(id);
      this.awaySince.delete(id);
      if (id !== this.localId) this.note(`${k.name} left`, 'bad', now);
    }
  }

  /**
   * Applies the set of away players from the latest snapshot.
   * @param away Ids the host reports as away (idle, minimized or dropped).
   * @param now Current time (ms).
   */
  onAway(away: ReadonlySet<number>, now: number): void {
    for (const id of away) if (!this.awaySince.has(id)) this.awaySince.set(id, now);
    for (const [id, since] of [...this.awaySince]) {
      if (away.has(id)) continue;
      this.awaySince.delete(id);
      const k = this.known.get(id);
      if (k && id !== this.localId && now - since >= BACK_NOTE_AFTER_MS) this.note(`${k.name} is back`, 'good', now);
    }
  }

  /**
   * The teammate to wait for, if any is away: the host first, because nobody can do without them.
   * @param now Current time (ms).
   * @returns Details for the notice, or null when everyone else is here.
   */
  waitingFor(now: number): WaitingFor | null {
    const away = [...this.awaySince.keys()].filter((id) => id !== this.localId);
    if (away.length === 0) return null;
    const id = away.includes(this.hostId) ? this.hostId : away[0];
    const k = this.known.get(id);
    const since = this.awaySince.get(id) ?? now;
    const dropped = k ? !k.connected : false;
    return {
      name: k?.name ?? `Player ${id + 1}`,
      isHost: id === this.hostId,
      dropped,
      seconds: Math.max(0, Math.floor((now - since) / 1000)),
      graceSeconds: dropped ? Math.max(0, Math.ceil((NET.reconnectGraceMs - (now - since)) / 1000)) : 0,
    };
  }

  /**
   * Per-player status for the scoreboard.
   * @param id Player id.
   * @returns `lost` while their connection is down, `away` while idle, otherwise `here`.
   */
  presenceOf(id: number): 'here' | 'away' | 'lost' {
    if (id === this.localId) return 'here';
    if (this.known.get(id)?.connected === false) return 'lost';
    return this.awaySince.has(id) ? 'away' : 'here';
  }

  /**
   * Notes that should still be on screen.
   * @param now Current time (ms).
   * @returns The newest few, oldest first.
   */
  currentNotes(now: number): PresenceNote[] {
    this.notes = this.notes.filter((n) => n.until > now);
    return this.notes.slice(-MAX_NOTES).map(({ id, text, tone }) => ({ id, text, tone }));
  }

  /**
   * Adds a note.
   * @param text Line to show.
   * @param tone Colour family.
   * @param now Current time (ms).
   */
  private note(text: string, tone: PresenceNote['tone'], now: number): void {
    this.notes.push({ id: this.nextNote++, text, tone, until: now + NOTE_LIFETIME_MS });
  }
}
