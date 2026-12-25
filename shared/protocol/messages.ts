import { z } from 'zod';
import { BUILD_ORDER, STRUCTURE_ORDER, type BuildKind, type StructureKind } from '../config/defence';
import { DIFFICULTY_ORDER, type Difficulty } from '../config/difficulty';
import { ENEMIES, WEAPON_ORDER, type EnemyKind, type WeaponId } from '../config/game';
import { NET } from '../config/net';
import { PING_KINDS } from '../config/ping';

const finite = z.number().finite();
const weaponId = z.enum(WEAPON_ORDER as [WeaponId, ...WeaponId[]]);
const enemyKindSchema = z.enum(Object.keys(ENEMIES) as [EnemyKind, ...EnemyKind[]]);
/** Enemy kinds in a fixed order, so snapshots can send a small index instead of a string. */
export const ENEMY_KIND_ORDER = Object.keys(ENEMIES) as EnemyKind[];

const difficultySchema = z.enum(DIFFICULTY_ORDER as [Difficulty, ...Difficulty[]]);
const modeSchema = z.enum(['classic', 'defence']);
const buildKindSchema = z.enum(BUILD_ORDER as [BuildKind, ...BuildKind[]]);
const structureKindSchema = z.enum(STRUCTURE_ORDER as [StructureKind, ...StructureKind[]]);

/** A one-shot Defence action; the simulation re-validates range, money, space and ownership. */
export const buildCommandSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('place'), structure: buildKindSchema, x: finite, z: finite }),
  z.object({ kind: z.literal('sell'), id: z.number().int() }),
  z.object({ kind: z.literal('repair'), id: z.number().int() }),
  z.object({ kind: z.literal('startWave') }),
]);

/** Names are text of bounded length; control characters are stripped and the length trimmed by the host. */
const nameSchema = z.string().min(1).max(NET.nameMaxLength * 4);

// ---------------------------------------------------------------------------------------------
// Client -> host
// ---------------------------------------------------------------------------------------------

/** First message of every connection: protocol version, display name and (optionally) the room code. */
export const helloSchema = z.object({
  t: z.literal('hello'),
  v: z.number().int(),
  name: nameSchema,
  roomCode: z.string().max(16).optional(),
  /** Session token from an earlier `welcome`: asks to take back a slot after a dropped connection. */
  resume: z.string().max(64).optional(),
});

/** Host-only: start the match from the lobby, optionally choosing mode and difficulty (kept from the last match if absent). */
export const startSchema = z.object({ t: z.literal('start'), mode: modeSchema.optional(), difficulty: difficultySchema.optional() });

/** A ping request inside an input message. */
const pingCommandSchema = z.object({ kind: z.enum(PING_KINDS), x: finite, z: finite });

/** One tick of player intent. Values are clamped by the host; a client never sends positions. */
export const inputSchema = z.object({
  t: z.literal('input'),
  /** Client sequence number (for latency estimation and, later, prediction). */
  seq: z.number().int().min(0).max(2 ** 31),
  moveX: finite,
  moveZ: finite,
  aimX: finite,
  aimZ: finite,
  fire: z.boolean(),
  weapon: weaponId.nullable(),
  /** Defence only: place, sell, repair or call the next wave (one-shot). */
  build: buildCommandSchema.nullable().optional(),
  /** Co-op: drop a marker for teammates (one-shot; the host limits how often). */
  ping: pingCommandSchema.nullable().optional(),
});

/**
 * Latency probe; the host echoes `ts` back. `rtt` is the round-trip time (ms) the client measured with
 * its earlier probes: the host shows it next to the player's name in the lobby. It is cosmetic (the host
 * clamps it and never uses it for anything but display).
 */
export const pingSchema = z.object({ t: z.literal('ping'), ts: finite, rtt: finite.optional() });

/** Leave the room politely. */
export const leaveSchema = z.object({ t: z.literal('leave') });

/** Every message a client may send. */
export const clientMessageSchema = z.discriminatedUnion('t', [helloSchema, startSchema, inputSchema, pingSchema, leaveSchema]);
export type ClientMessage = z.infer<typeof clientMessageSchema>;

// ---------------------------------------------------------------------------------------------
// Host -> client
// ---------------------------------------------------------------------------------------------

/** Reasons the host refuses or ends something; clients show a readable message for each. */
export const ERROR_CODES = [
  'version_mismatch',
  'room_full',
  'game_started',
  'wrong_room',
  'bad_message',
  'not_host',
  'not_joined',
  'rate_limited',
  'host_left',
  'session_expired',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

/** Sent to a client right after it joins. */
export const welcomeSchema = z.object({
  t: z.literal('welcome'),
  v: z.number().int(),
  playerId: z.number().int().min(0),
  isHost: z.boolean(),
  roomCode: z.string(),
  /** Secret that lets this browser reclaim its slot after a dropped connection. */
  token: z.string().max(64),
});

/** Who is in the room and what phase it is in. Sent on every change. */
export const lobbySchema = z.object({
  t: z.literal('lobby'),
  phase: z.enum(['lobby', 'playing', 'over']),
  roomCode: z.string(),
  /** What the next (or current) match is, chosen by the host. */
  mode: modeSchema,
  difficulty: difficultySchema,
  maxPlayers: z.number().int(),
  /** URLs other players can open to join (LAN addresses of the host). */
  joinUrls: z.array(z.string().max(200)).max(8),
  players: z
    .array(
      z.object({
        id: z.number().int().min(0),
        name: z.string().max(NET.nameMaxLength * 4),
        isHost: z.boolean(),
        connected: z.boolean(),
        /** Round-trip time (ms) this player reports to the host; absent until their first measurement. */
        ping: z.number().int().min(0).max(NET.maxReportedPingMs).optional(),
      }),
    )
    .max(NET.maxPlayers),
});

/** Latency probe reply. */
export const pongSchema = z.object({ t: z.literal('pong'), ts: finite });

/** A refusal or an ended session. */
export const errorSchema = z.object({ t: z.literal('error'), code: z.enum(ERROR_CODES), message: z.string().max(200) });

/** A player as seen by clients (only what rendering and the HUD need). */
export const snapPlayerSchema = z.object({
  id: z.number().int().min(0),
  connected: z.boolean(),
  hp: finite,
  x: finite,
  z: finite,
  dirX: finite,
  dirZ: finite,
  weapon: weaponId,
  ammo: z.object({ pistol: finite, shotgun: finite, smg: finite, minigun: finite }),
  score: finite,
  kills: z.number().int().min(0),
  combo: z.object({ streak: z.number().int().min(0), timer: finite, multiplier: finite }),
  unlocked: z.array(weaponId).max(WEAPON_ORDER.length),
  /** Co-op second chance: revivable while down, with the bleed-out seconds and revive progress 0..1. */
  downed: z.boolean(),
  bleed: finite,
  revive: finite,
  revivesLeft: z.number().int().min(0),
  /** True while the player is not sending input (tab minimized) or is reconnecting; they stand still. */
  away: z.boolean(),
  /** Defence: money to spend, seconds until respawn at the base, and free placements won from loot. */
  money: finite,
  respawn: finite,
  buildStock: z.partialRecord(buildKindSchema, z.number().int().min(0)).optional(),
});

/**
 * Gameplay events since the last snapshot; clients build blood, explosions and popups from these
 * instead of the host streaming particles. Mirrors `GameEvent` in `shared/state/types.ts`.
 */
export const eventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('shot'), player: z.number().int(), weapon: weaponId, fromX: finite, fromZ: finite, toX: finite, toZ: finite, first: z.boolean() }),
  z.object({ type: z.literal('unlock'), player: z.number().int(), weapon: weaponId }),
  z.object({ type: z.literal('hit'), x: finite, z: finite, dirX: finite, dirZ: finite, zombie: z.number().int() }),
  z.object({ type: z.literal('kill'), player: z.number().int(), x: finite, z: finite, dirX: finite, dirZ: finite, points: finite, multiplier: finite, money: finite.optional(), zombie: z.number().int(), kind: enemyKindSchema }),
  z.object({ type: z.literal('blink'), fromX: finite, fromZ: finite, toX: finite, toZ: finite }),
  z.object({ type: z.literal('explosion'), x: finite, z: finite, radius: finite }),
  z.object({ type: z.literal('barrelHit'), x: finite, z: finite, dirX: finite, dirZ: finite }),
  z.object({ type: z.literal('heal'), player: z.number().int(), x: finite, z: finite, amount: finite }),
  z.object({ type: z.literal('loot'), player: z.number().int(), x: finite, z: finite, kind: z.enum(['ammo', 'cash', 'build']), item: z.string().max(16), amount: finite }),
  z.object({ type: z.literal('ping'), player: z.number().int(), kind: z.enum(PING_KINDS), x: finite, z: finite }),
  z.object({ type: z.literal('playerHurt'), player: z.number().int(), amount: finite, fromX: finite, fromZ: finite }),
  z.object({ type: z.literal('enemyHit'), zombie: z.number().int() }),
  z.object({ type: z.literal('revive'), player: z.number().int(), x: finite, z: finite }),
  z.object({ type: z.literal('built'), player: z.number().int(), structure: buildKindSchema, x: finite, z: finite }),
  z.object({ type: z.literal('sold'), player: z.number().int(), x: finite, z: finite, refund: finite }),
  z.object({ type: z.literal('repaired'), player: z.number().int(), x: finite, z: finite }),
  z.object({ type: z.literal('structureHit'), x: finite, z: finite, base: z.boolean() }),
  z.object({ type: z.literal('structureDestroyed'), structure: z.union([structureKindSchema, z.literal('base')]), x: finite, z: finite }),
  z.object({
    type: z.literal('turretShot'),
    structure: structureKindSchema,
    fromX: finite,
    fromZ: finite,
    toX: finite,
    toZ: finite,
    angle: finite,
  }),
  z.object({ type: z.literal('turretOverheat'), structure: structureKindSchema, x: finite, z: finite }),
  z.object({ type: z.literal('rocket'), fromX: finite, fromZ: finite, toX: finite, toZ: finite }),
  z.object({ type: z.literal('waveStart'), wave: z.number().int() }),
  z.object({ type: z.literal('waveClear'), wave: z.number().int(), bonus: finite }),
  z.object({ type: z.literal('respawn'), player: z.number().int(), x: finite, z: finite }),
  z.object({ type: z.literal('gameOver') }),
]);

/** One structure or trap in a snapshot. */
const snapStructureSchema = z.object({
  id: z.number().int(),
  kind: structureKindSchema,
  x: finite,
  z: finite,
  radius: finite,
  hp: finite,
  owner: z.number().int(),
  angle: finite,
  heat: finite,
  overheated: z.boolean(),
});

/**
 * Full authoritative state of the world. Enemies and projectiles are positional tuples to keep the
 * message small (a 250-enemy horde is about 9 KB):
 * enemy = [id, kind index, x, z, hp, charge], projectile = [id, x, z, vx, vz, radius].
 */
export const snapshotSchema = z.object({
  t: z.literal('snap'),
  tick: z.number().int().min(0),
  time: finite,
  over: z.boolean(),
  mode: modeSchema,
  difficulty: difficultySchema,
  /** Defence: the base house, wave progress and the structures built so far (null / empty in Classic). */
  base: z.object({ x: finite, z: finite, radius: finite, hp: finite, maxHp: finite }).nullable(),
  wave: z.object({ number: z.number().int(), phase: z.enum(['build', 'combat']), timer: finite, toSpawn: z.number().int(), spawnTimer: finite }).nullable(),
  structures: z.array(snapStructureSchema).max(300),
  /** Defence: floor traps (spikes and mines); same shape as a structure. */
  traps: z.array(snapStructureSchema).max(150),
  players: z.array(snapPlayerSchema).max(NET.maxPlayers),
  zombies: z.array(z.tuple([z.number().int(), z.number().int().min(0), finite, finite, finite, finite])).max(400),
  projectiles: z.array(z.tuple([z.number().int(), finite, finite, finite, finite, finite])).max(200),
  barrels: z.array(z.object({ id: z.number().int(), x: finite, z: finite, hp: finite, fuse: finite })).max(64),
  pickups: z
    .array(
      z.object({
        id: z.number().int(),
        x: finite,
        z: finite,
        life: finite,
        kind: z.enum(['health', 'ammo', 'cash', 'build']).optional(),
        value: finite.optional(),
        item: z.string().max(16).optional(),
      }),
    )
    .max(40),
  events: z.array(eventSchema).max(500),
});
export type SnapshotMessage = z.infer<typeof snapshotSchema>;

/** Every message the host may send. */
export const serverMessageSchema = z.discriminatedUnion('t', [welcomeSchema, lobbySchema, pongSchema, errorSchema, snapshotSchema]);
export type ServerMessage = z.infer<typeof serverMessageSchema>;
export type LobbyMessage = z.infer<typeof lobbySchema>;

/**
 * What the browser can learn about the host's room before joining (`GET /api/room`), so the menu can
 * say "no room is open yet" or "the match already started" instead of failing silently.
 */
export const roomInfoSchema = z.object({
  /** True once somebody (the host player) is in the room. */
  hasHost: z.boolean(),
  phase: z.enum(['lobby', 'playing', 'over']),
  players: z.number().int().min(0).max(NET.maxPlayers),
  maxPlayers: z.number().int(),
  roomCode: z.string(),
  joinUrls: z.array(z.string().max(200)).max(8),
  /** Host's display name, when there is a host (absent from older hosts). */
  hostName: z.string().max(NET.nameMaxLength).optional(),
  mode: modeSchema.optional(),
  difficulty: difficultySchema.optional(),
});
export type RoomInfo = z.infer<typeof roomInfoSchema>;

/** One public room as the cloud room server lists it on `GET /api/rooms` (the Browse rooms page). */
export const roomListingSchema = z.object({
  code: z.string().min(1).max(NET.roomCodeLength),
  hostName: z.string().max(NET.nameMaxLength),
  players: z.number().int().min(0).max(NET.maxPlayers),
  maxPlayers: z.number().int().min(1).max(NET.maxPlayers),
  phase: z.enum(['lobby', 'playing', 'over']),
  mode: modeSchema,
  difficulty: difficultySchema,
  /** True when a new player can join right now: there is a host, no match is running and a seat is free. */
  open: z.boolean(),
});
export type RoomListing = z.infer<typeof roomListingSchema>;

/** Body of `GET /api/rooms`. */
export const roomListSchema = z.object({ rooms: z.array(roomListingSchema).max(64) });

/** Body of `POST /api/rooms` (optional: an empty body creates a listed room). */
export const createRoomRequestSchema = z.object({ listed: z.boolean().optional() });

/** Answer to `POST /api/rooms`. */
export const createRoomResponseSchema = z.object({ code: z.string().min(1).max(NET.roomCodeLength) });

/** Answer to `GET /healthz` on the cloud room server. */
export const serverHealthSchema = z.object({
  ok: z.boolean(),
  protocol: z.number().int(),
  rooms: z.number().int().min(0),
  maxRooms: z.number().int().min(0),
  /** Optional label such as "Europe", shown next to server rooms. */
  region: z.string().max(40).optional(),
});
export type ServerHealth = z.infer<typeof serverHealthSchema>;

/**
 * Parses an untrusted client message from raw socket text.
 * @param raw Text received from the socket.
 * @returns The validated message, or null if it is not valid JSON or does not match any schema.
 */
export function parseClientMessage(raw: string): ClientMessage | null {
  try {
    const result = clientMessageSchema.safeParse(JSON.parse(raw));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

/**
 * Parses a host message received by a client.
 * @param raw Text received from the socket.
 * @returns The validated message, or null if it is invalid.
 */
export function parseServerMessage(raw: string): ServerMessage | null {
  try {
    const result = serverMessageSchema.safeParse(JSON.parse(raw));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}
