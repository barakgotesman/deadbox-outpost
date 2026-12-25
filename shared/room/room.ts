import { DEFAULT_DIFFICULTY, type Difficulty } from '../config/difficulty';
import { COOP, type WeaponId } from '../config/game';
import { NET } from '../config/net';
import {
  parseClientMessage,
  type ClientMessage,
  type ErrorCode,
  type LobbyMessage,
  type RoomInfo,
  type RoomListing,
  type ServerMessage,
} from '../protocol/messages';
import { encodeSnapshot } from '../protocol/snapshot';
import { createState } from '../state/createState';
import { step } from '../state/step';
import { EMPTY_INPUT, type BuildCommand, type GameEvent, type GameMode, type GameState, type InputSnapshot, type PingCommand } from '../state/types';
import { TokenBucket } from './rateLimit';

/** What the room needs from a transport: send text and close. A WebSocket in production, a fake in tests. */
export interface Connection {
  /** Sends one text message. */
  send(text: string): void;
  /** Closes the connection. */
  close(code: number, reason: string): void;
}

/** Handle the transport uses to feed the room with what one client does. */
export interface ClientHandle {
  /** Delivers one raw text message from the client. */
  receive(raw: string): void;
  /** Tells the room the client is gone. */
  disconnect(): void;
}

/** Room construction options. */
export interface RoomOptions {
  /** URLs shown in the lobby so other players know where to join. */
  joinUrls?: readonly string[];
  /** Clock in milliseconds. Required so `shared/` never reaches for a browser or Node global; tests control rate limiting with it. */
  now: () => number;
  /** Random source in [0, 1) for the room code and match seed (never used inside the simulation). */
  random: () => number;
  /**
   * Called after the host left and everyone was sent home. The LAN host leaves it unset (its one room
   * reopens empty); the cloud registry uses it to delete the room so its code stops working at once.
   */
  onHostLeft?: () => void;
}

/** One player who has joined the room. */
interface Member {
  conn: Connection;
  /** Stable player slot (0..3); it is the player's id in the simulation. */
  slot: number;
  name: string;
  isHost: boolean;
  /** Latest input; held between messages (movement and fire stay on until changed). */
  input: InputSnapshot;
  /** Weapon request waiting for the next tick (a one-shot, never repeated). */
  pendingSelect: WeaponId | null;
  /** Defence command waiting for the next tick (a one-shot like `pendingSelect`; the simulation validates it). */
  pendingBuild: BuildCommand | null;
  /** Ping waiting for the next tick (a one-shot; the simulation clamps it and limits how often). */
  pendingPing: PingCommand | null;
  /** Secret the browser presents to reclaim this slot after a dropped connection. */
  token: string;
  /** Clock time (ms) of the last input message; a long silence means the tab is minimized or frozen. */
  lastInputAt: number;
  /** Clock time (ms) the connection dropped mid-match, or null while connected. The slot is held until the grace ends. */
  dropAt: number | null;
  /** Round-trip time (ms) this player last reported, clamped; null until their first report. Shown in the lobby only. */
  pingMs: number | null;
}

/** Stand-in connection for a member whose socket is gone: everything sent to it is discarded. */
const NO_CONNECTION: Connection = { send: () => undefined, close: () => undefined };

/** Per-connection bookkeeping, including connections that have not said hello yet. */
interface ConnState {
  conn: Connection;
  member: Member | null;
  inputBucket: TokenBucket;
  otherBucket: TokenBucket;
  strikes: number;
  closed: boolean;
}

/** Human-readable text for each error the room can send. */
const ERROR_TEXT: Readonly<Record<ErrorCode, string>> = {
  version_mismatch: 'This game version does not match the host. Reload the page.',
  room_full: 'The room is full.',
  game_started: 'The match has already started.',
  wrong_room: 'That room code does not match this host.',
  bad_message: 'Malformed message.',
  not_host: 'Only the host can do that.',
  not_joined: 'Join the room first.',
  rate_limited: 'Too many messages.',
  host_left: 'The host left the room.',
  session_expired: 'Your place in the match is gone. Go back to the menu and rejoin.',
};

/**
 * Strips control characters, collapses whitespace and trims a display name to the allowed length.
 * @param raw Name as sent by the client.
 * @returns A clean name, possibly empty.
 */
export function sanitizeName(raw: string): string {
  // eslint-disable-next-line no-control-regex -- removing control characters is the point
  const cleaned = raw.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned.slice(0, NET.nameMaxLength).trim();
}

/** Clamps a value to [min, max]; non-finite values become 0. */
function clamp(v: number, min: number, max: number): number {
  return Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : 0;
}

/**
 * One room: the lobby, the authoritative match and the snapshots sent to players. It knows nothing
 * about sockets, so it can be tested with fake connections. The first player to join is the host and
 * alone decides when the match starts. If the host leaves, everyone is sent home and the room reopens.
 */
export class Room {
  /** Short code that identifies the room (shown in the lobby). */
  readonly code: string;
  /** Lobby (waiting), playing, or over (match finished, waiting for the host to start again). */
  phase: 'lobby' | 'playing' | 'over' = 'lobby';
  /** The running match, or the last one after it ended; null before the first start. */
  state: GameState | null = null;
  /** Mode of the next (or current) match, chosen by the host when starting; kept for rematches. */
  mode: GameMode = 'classic';
  /** Difficulty of the next (or current) match, chosen by the host when starting. */
  difficulty: Difficulty = DEFAULT_DIFFICULTY;
  /** False for a private room: it is left out of public room lists but can still be joined by code. */
  listed = true;

  private members: Member[] = [];
  private pendingEvents: GameEvent[] = [];
  private ticksSinceSnapshot = 0;
  /** True when a player's reported ping changed since the last lobby message. */
  private pingsDirty = false;
  /** Clock time (ms) of the last lobby message, for throttling ping updates. */
  private lastLobbyAt = 0;
  private joinUrls: readonly string[];
  private readonly now: () => number;
  private readonly random: () => number;
  private readonly onHostLeft: (() => void) | undefined;

  /**
   * @param options Clock and random source, and optional join URLs and host-left callback.
   */
  constructor(options: RoomOptions) {
    this.joinUrls = options.joinUrls ?? [];
    this.now = options.now;
    this.random = options.random;
    this.onHostLeft = options.onHostLeft;
    this.code = this.makeCode();
  }

  /**
   * Sets the addresses shown in the lobby (known only once the port is bound).
   * @param urls Join URLs, best first.
   */
  setJoinUrls(urls: readonly string[]): void {
    this.joinUrls = [...urls];
  }

  /** Number of players currently in the room. */
  get size(): number {
    return this.members.length;
  }

  /**
   * Generates a short room code from an alphabet without look-alike characters.
   * @returns The code.
   */
  private makeCode(): string {
    let code = '';
    for (let i = 0; i < NET.roomCodeLength; i++) {
      code += NET.roomCodeAlphabet[Math.floor(this.random() * NET.roomCodeAlphabet.length)];
    }
    return code;
  }

  /**
   * Registers a new connection. It must send `hello` before anything else.
   * @param conn The transport to talk to the client.
   * @returns Handle the transport uses to deliver messages and report a disconnect.
   */
  connect(conn: Connection): ClientHandle {
    const t = this.now();
    const cs: ConnState = {
      conn,
      member: null,
      inputBucket: new TokenBucket(NET.inputRatePerSecond, NET.inputBurst, t),
      otherBucket: new TokenBucket(NET.otherRatePerSecond, NET.otherBurst, t),
      strikes: 0,
      closed: false,
    };
    return {
      receive: (raw) => this.receive(cs, raw),
      disconnect: () => this.drop(cs),
    };
  }

  /**
   * Handles one raw message: size check, rate limit, validation, then dispatch.
   * @param cs Connection state.
   * @param raw Raw text from the client.
   */
  private receive(cs: ConnState, raw: string): void {
    if (cs.closed) return;
    if (raw.length > NET.clientMessageMaxBytes) {
      this.fail(cs, 'bad_message', true);
      return;
    }
    const msg = parseClientMessage(raw);
    // Input has its own generous bucket; everything else (including garbage) shares a tight one.
    const bucket = msg?.t === 'input' ? cs.inputBucket : cs.otherBucket;
    if (!bucket.take(this.now())) {
      cs.strikes++;
      if (cs.strikes > NET.maxRateStrikes) this.fail(cs, 'rate_limited', true);
      return;
    }
    if (!msg) {
      this.fail(cs, 'bad_message', false);
      return;
    }
    this.dispatch(cs, msg);
  }

  /**
   * Routes a validated message.
   * @param cs Connection state.
   * @param msg The message.
   */
  private dispatch(cs: ConnState, msg: ClientMessage): void {
    if (msg.t === 'ping') {
      this.send(cs.conn, { t: 'pong', ts: msg.ts });
      if (cs.member && msg.rtt !== undefined) this.recordPing(cs.member, msg.rtt);
      return;
    }
    if (msg.t === 'hello') {
      this.hello(cs, msg);
      return;
    }
    const member = cs.member;
    if (!member) {
      this.fail(cs, 'not_joined', false);
      return;
    }
    switch (msg.t) {
      case 'start':
        if (!member.isHost) this.fail(cs, 'not_host', false);
        else if (this.phase !== 'playing') {
          // Only the host reaches this point, so the choice is theirs; schema validation already
          // restricted both values to known ones.
          if (msg.mode) this.mode = msg.mode;
          if (msg.difficulty) this.difficulty = msg.difficulty;
          this.startMatch();
        }
        break;
      case 'input':
        member.lastInputAt = this.now();
        // Clamp everything: the host never trusts a client's numbers.
        member.input = {
          moveX: clamp(msg.moveX, -1, 1),
          moveZ: clamp(msg.moveZ, -1, 1),
          aimX: clamp(msg.aimX, -NET.maxAimCoordinate, NET.maxAimCoordinate),
          aimZ: clamp(msg.aimZ, -NET.maxAimCoordinate, NET.maxAimCoordinate),
          fire: msg.fire,
          selectWeapon: null,
        };
        if (msg.weapon) member.pendingSelect = msg.weapon;
        // Build commands only mean something in Defence; the simulation checks range, money and space.
        if (msg.build && this.state?.mode === 'defence') member.pendingBuild = msg.build;
        // A ping is only meaningful in a running match; the simulation clamps its point and limits how often.
        if (msg.ping && this.state) member.pendingPing = msg.ping;
        break;
      case 'leave':
        this.drop(cs, true);
        cs.conn.close(1000, 'left');
        break;
      default:
        break;
    }
  }

  /**
   * Admits a player to the room, or refuses with a clear reason.
   * @param cs Connection state.
   * @param msg The hello message.
   */
  private hello(cs: ConnState, msg: Extract<ClientMessage, { t: 'hello' }>): void {
    if (cs.member) {
      this.fail(cs, 'bad_message', false);
      return;
    }
    if (msg.v !== NET.protocolVersion) return this.fail(cs, 'version_mismatch', true);
    if (msg.resume) return this.resume(cs, msg.resume);
    if (msg.roomCode && msg.roomCode.toUpperCase() !== this.code) return this.fail(cs, 'wrong_room', true);
    if (this.phase === 'playing') return this.fail(cs, 'game_started', true);
    if (this.members.length >= NET.maxPlayers) return this.fail(cs, 'room_full', true);

    // Lowest free slot, so ids stay in 0..3 and are never reused while that player is here.
    let slot = 0;
    while (this.members.some((m) => m.slot === slot)) slot++;
    const member: Member = {
      conn: cs.conn,
      slot,
      name: this.uniqueName(sanitizeName(msg.name) || `Player ${slot + 1}`),
      isHost: this.members.length === 0,
      input: { ...EMPTY_INPUT },
      pendingSelect: null,
      pendingBuild: null,
      pendingPing: null,
      token: this.makeToken(),
      lastInputAt: this.now(),
      dropAt: null,
      pingMs: null,
    };
    cs.member = member;
    this.members.push(member);
    this.send(cs.conn, { t: 'welcome', v: NET.protocolVersion, playerId: slot, isHost: member.isHost, roomCode: this.code, token: member.token });
    this.broadcastLobby();
  }

  /**
   * Gives a player their slot back after a dropped connection, if the grace period has not ended.
   * @param cs The new connection.
   * @param token Session token from the player's earlier `welcome`.
   */
  private resume(cs: ConnState, token: string): void {
    const member = this.members.find((m) => m.token === token);
    if (!member || cs.member) return this.fail(cs, 'session_expired', true);
    // A half-open old socket may still be around: retire it so its late close cannot drop the player again.
    if (member.dropAt === null) member.conn.close(1000, 'replaced');
    member.conn = cs.conn;
    member.dropAt = null;
    member.lastInputAt = this.now();
    member.input = { ...EMPTY_INPUT };
    member.pendingSelect = null;
    member.pendingBuild = null;
    member.pendingPing = null;
    cs.member = member;
    this.send(cs.conn, { t: 'welcome', v: NET.protocolVersion, playerId: member.slot, isHost: member.isHost, roomCode: this.code, token: member.token });
    this.broadcastLobby();
    if (this.state) this.send(cs.conn, encodeSnapshot(this.state, [], this.awayIds()));
  }

  /** Random session token (not used by the simulation, so `random` is fine). */
  private makeToken(): string {
    let token = '';
    for (let i = 0; i < 24; i++) token += NET.roomCodeAlphabet[Math.floor(this.random() * NET.roomCodeAlphabet.length)];
    return token;
  }

  /** Ids of players who are reconnecting or have sent no input for `NET.awayAfterMs`. */
  private awayIds(): Set<number> {
    const t = this.now();
    return new Set(this.members.filter((m) => m.dropAt !== null || t - m.lastInputAt > NET.awayAfterMs).map((m) => m.slot));
  }

  /**
   * Makes a name unique among current players by adding a number if needed.
   * @param name Clean name.
   */
  private uniqueName(name: string): string {
    const taken = new Set(this.members.map((m) => m.name.toLowerCase()));
    if (!taken.has(name.toLowerCase())) return name;
    for (let n = 2; n < 10; n++) {
      const suffix = ` ${n}`;
      const candidate = name.slice(0, NET.nameMaxLength - suffix.length) + suffix;
      if (!taken.has(candidate.toLowerCase())) return candidate;
    }
    return name;
  }

  /** Starts (or restarts) the match with everyone in the room. Empty slots start downed and disconnected. */
  private startMatch(): void {
    const slots = this.members.map((m) => m.slot);
    const count = Math.min(COOP.maxPlayers, Math.max(...slots) + 1);
    // The seed is host-chosen; clients never see it, they only see snapshots.
    const seed = Math.floor(this.random() * 2 ** 32) >>> 0;
    const state = createState(seed, count, this.mode, this.difficulty);
    for (const p of state.players) {
      p.connected = slots.includes(p.id);
      if (!p.connected) p.hp = 0;
    }
    this.state = state;
    this.phase = 'playing';
    this.pendingEvents = [];
    this.ticksSinceSnapshot = 0;
    for (const m of this.members) {
      m.input = { ...EMPTY_INPUT };
      m.pendingSelect = null;
      m.pendingBuild = null;
      m.pendingPing = null;
      m.lastInputAt = this.now();
    }
    this.broadcastLobby();
    this.broadcastSnapshot();
  }

  /**
   * Advances the match by one fixed tick and sends snapshots at the configured rate.
   * Call this at the host tick rate; it does nothing outside a match.
   * @param dt Tick length in seconds.
   */
  tick(dt: number): void {
    // Pings change all the time, so the lobby only hears about them about once a second, and only
    // while it is on screen (nobody looks at them during a match).
    if (this.pingsDirty && this.phase !== 'playing' && this.now() - this.lastLobbyAt >= NET.lobbyPingBroadcastMs) this.broadcastLobby();
    const state = this.state;
    if (this.phase !== 'playing' || !state) return;

    this.expireDropped();
    const away = this.awayIds();
    const inputs: InputSnapshot[] = state.players.map((p) => {
      const m = this.members.find((mm) => mm.slot === p.id);
      if (!m) return EMPTY_INPUT;
      // An away player (tab minimized, reconnecting) stands still and stops firing instead of repeating
      // their last held keys; they keep facing the same way.
      if (away.has(p.id)) {
        m.pendingSelect = null;
        m.pendingBuild = null;
        m.pendingPing = null;
        return { ...EMPTY_INPUT, aimX: p.x + p.dirX, aimZ: p.z + p.dirZ };
      }
      const input = { ...m.input, selectWeapon: m.pendingSelect, build: m.pendingBuild, ping: m.pendingPing };
      m.pendingSelect = null;
      m.pendingBuild = null;
      m.pendingPing = null;
      return input;
    });
    step(state, inputs, dt);
    // Events from several ticks are batched into the next snapshot so clients build every effect once.
    for (const e of state.events) this.pendingEvents.push(e);
    state.events.length = 0;

    this.ticksSinceSnapshot++;
    if (state.gameOver) {
      this.phase = 'over';
      this.broadcastSnapshot();
      this.broadcastLobby();
    } else if (this.ticksSinceSnapshot >= Math.max(1, Math.round(NET.hostTickRate / NET.snapshotRate))) {
      this.broadcastSnapshot();
    }
  }

  /**
   * Handles a connection ending. In a running match a dropped player keeps their slot for
   * `NET.reconnectGraceMs` so their browser can reconnect (the match continues, they stand still);
   * everywhere else, and on a polite leave or a rule violation, they are removed at once.
   * @param cs Connection state.
   * @param immediate True to remove the player now instead of holding the slot.
   */
  private drop(cs: ConnState, immediate = false): void {
    if (cs.closed) return;
    cs.closed = true;
    const member = cs.member;
    if (!member) return;
    // A connection that was already replaced by a reconnect must not affect the player any more.
    if (member.conn !== cs.conn) return;
    if (!immediate && this.phase === 'playing' && this.state) {
      member.conn = NO_CONNECTION;
      member.dropAt = this.now();
      member.input = { ...EMPTY_INPUT };
      this.broadcastLobby();
      return;
    }
    this.removeMember(member);
  }

  /** Removes players whose reconnect grace period has run out. */
  private expireDropped(): void {
    const t = this.now();
    for (const m of [...this.members]) {
      if (m.dropAt !== null && t - m.dropAt >= NET.reconnectGraceMs) this.removeMember(m);
    }
  }

  /**
   * Takes a player out of the room for good.
   * @param member The player.
   */
  private removeMember(member: Member): void {
    this.members = this.members.filter((m) => m !== member);
    if (member.isHost) {
      this.closeRoom();
      return;
    }
    // A leaver is downed and stays gone; the match carries on for everyone else.
    const p = this.state?.players.find((pl) => pl.id === member.slot);
    if (this.phase === 'playing' && p) {
      p.connected = false;
      p.hp = 0;
    }
    this.broadcastLobby();
  }

  /** The host left: tell everyone, disconnect them and reopen an empty room (or let the owner delete it). */
  private closeRoom(): void {
    for (const m of this.members) {
      this.send(m.conn, { t: 'error', code: 'host_left', message: ERROR_TEXT.host_left });
      m.conn.close(1000, 'host_left');
    }
    this.members = [];
    this.state = null;
    this.phase = 'lobby';
    this.pendingEvents = [];
    this.onHostLeft?.();
  }

  /**
   * Sends an error to a client, optionally closing the connection.
   * @param cs Connection state.
   * @param code Error code.
   * @param close True to close the connection afterwards.
   */
  private fail(cs: ConnState, code: ErrorCode, close: boolean): void {
    this.send(cs.conn, { t: 'error', code, message: ERROR_TEXT[code] });
    if (close) {
      cs.conn.close(1008, code);
      this.drop(cs, true);
    }
  }

  /**
   * Sends a message to one connection.
   * @param conn Target.
   * @param msg Message.
   */
  private send(conn: Connection, msg: ServerMessage): void {
    conn.send(JSON.stringify(msg));
  }

  /** Summary of the room for the pre-join status endpoint. */
  info(): RoomInfo {
    const host = this.members.find((m) => m.isHost);
    return {
      hasHost: this.members.length > 0,
      phase: this.phase,
      players: this.members.length,
      maxPlayers: NET.maxPlayers,
      roomCode: this.code,
      joinUrls: [...this.joinUrls],
      ...(host ? { hostName: host.name } : {}),
      mode: this.mode,
      difficulty: this.difficulty,
    };
  }

  /**
   * Describes the room for a public room list.
   * @returns The listing, or null when the room has no host yet (nobody to join).
   */
  listing(): RoomListing | null {
    const host = this.members.find((m) => m.isHost);
    if (!host) return null;
    return {
      code: this.code,
      hostName: host.name,
      players: this.members.length,
      maxPlayers: NET.maxPlayers,
      phase: this.phase,
      mode: this.mode,
      difficulty: this.difficulty,
      open: this.phase !== 'playing' && this.members.length < NET.maxPlayers,
    };
  }

  /**
   * Builds the lobby message from the current members.
   * @returns The message.
   */
  lobbyMessage(): LobbyMessage {
    return {
      t: 'lobby',
      phase: this.phase,
      roomCode: this.code,
      mode: this.mode,
      difficulty: this.difficulty,
      maxPlayers: NET.maxPlayers,
      joinUrls: [...this.joinUrls],
      players: this.members.map((m) => ({
        id: m.slot,
        name: m.name,
        isHost: m.isHost,
        connected: m.dropAt === null,
        ...(m.pingMs !== null ? { ping: m.pingMs } : {}),
      })),
    };
  }

  /**
   * Remembers the round-trip time a player reported about themselves. The value is only shown, so it is
   * clamped and rounded rather than trusted; a change marks the lobby for the next throttled update.
   * @param member The player.
   * @param rtt Reported round-trip time in ms.
   */
  private recordPing(member: Member, rtt: number): void {
    const ms = Math.round(clamp(rtt, 0, NET.maxReportedPingMs));
    if (ms === member.pingMs) return;
    member.pingMs = ms;
    this.pingsDirty = true;
  }

  /** Sends the lobby message to everyone. */
  private broadcastLobby(): void {
    this.pingsDirty = false;
    this.lastLobbyAt = this.now();
    const text = JSON.stringify(this.lobbyMessage());
    for (const m of this.members) m.conn.send(text);
  }

  /** Sends a full snapshot (with the batched events) to everyone, serialising it only once. */
  private broadcastSnapshot(): void {
    if (!this.state) return;
    const text = JSON.stringify(encodeSnapshot(this.state, this.pendingEvents, this.awayIds()));
    this.pendingEvents = [];
    this.ticksSinceSnapshot = 0;
    for (const m of this.members) m.conn.send(text);
  }
}
