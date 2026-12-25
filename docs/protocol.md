# LAN protocol

One connection per player, JSON text only: a WebSocket at `/ws` on the LAN host's port, or a WebRTC data channel to a browser-hosted room (see below). Schemas and limits live in `shared/protocol/messages.ts` and `shared/config/net.ts`; both host and browser import them. Current version: **7** (v7 added `traps` (spikes and mines) to the snapshot and the new structure kinds in the `built` / `structureDestroyed` events; v6 added quick pings: `ping` on the `input` message and the `ping` event; v5 added the data behind the combat-feel effects: the `enemyHit` event, `zombie` on `hit`, `zombie` and `kind` on `kill`, and the attacker position `fromX` / `fromZ` on `playerHurt`; v4 added Defence: `start.mode` / `start.difficulty`, `input.build`, `mode` and `difficulty` on lobby and snapshot, and `base`, `wave`, `structures` plus per-player `money`, `respawn`, `buildStock` on the snapshot; v2 added the revive fields to snapshot players and the `revive` event; v3 added `welcome.token`, `hello.resume`, the `session_expired` error and `away` on snapshot players) (`NET.protocolVersion`).

## Rules

- The host is authoritative. A client sends **intent only** (move axes, aim point, fire, weapon request). It can never send a position, health, score, ammo or a kill.
- Every message from a client is validated with Zod on the host. Unknown fields are stripped; anything that fails validation gets an `error` and is dropped.
- Limits: messages over 1 KB are rejected by the socket (close 1009); binary frames close 1003; inputs are limited to 90/s (burst 30) and everything else to 5/s (burst 10); a client that keeps exceeding that is disconnected (`rate_limited`). Movement and aim values are clamped by the host.
- A wrong protocol version gets `version_mismatch` and is disconnected.

## Client to host

| `t` | Fields | Notes |
|---|---|---|
| `hello` | `v`, `name`, `roomCode?`, `resume?` | First message. Name is cleaned and made unique by the host. `resume` is the `token` from an earlier `welcome`: it asks for the old slot back after a dropped connection. |
| `start` | `mode?`, `difficulty?` | Host only, from the lobby or after a finished match. Absent fields keep the room's last choice. |
| `input` | `seq`, `moveX`, `moveZ`, `aimX`, `aimZ`, `fire`, `weapon`, `build?` | Held state: the host keeps the latest. `weapon` is a one-shot request, ignored if locked. `build` is a one-shot Defence command (`place`, `sell`, `repair` or `startWave`), ignored in Classic. |
| `ping` | `ts`, `rtt?` | Echoed back as `pong`. `rtt` is the round trip (ms) the client measured with earlier probes; the room clamps it to `NET.maxReportedPingMs` and shows it next to the player's name in the lobby (cosmetic only). Optional, so the protocol version is unchanged. |
| `leave` | none | Polite disconnect. |

## Host to client

| `t` | Meaning |
|---|---|
| `welcome` | Your `playerId` (0..3, also your id in the simulation), whether you are the host, the room code, and the session `token` that lets this browser reclaim its slot after a drop. |
| `lobby` | Phase (`lobby`, `playing`, `over`), players (each with an optional `ping` in ms, once they have reported one), join URLs. Sent on every change; changed pings are batched to at most one lobby message per `NET.lobbyPingBroadcastMs` while waiting in the lobby, none during a match. |
| `snap` | Full authoritative snapshot, 20 per second: players, enemies, projectiles, barrels, pickups (health boxes and loot drops, with `kind`, `value`, `item`), in Defence also the `base`, `wave` and `structures`, each player's `away` flag (idle, minimized or reconnecting), plus the gameplay events since the last snapshot. |
| `pong` | Latency probe reply. |
| `error` | `code` is one of `version_mismatch`, `room_full`, `game_started`, `wrong_room`, `bad_message`, `not_host`, `not_joined`, `rate_limited`, `host_left`, `session_expired` (a resume token that is unknown or past the grace period). |

Enemies and projectiles in a snapshot are positional tuples to keep the message small:
`enemy = [id, kind index, x, z, hp, charge]` (kind index into `ENEMY_KIND_ORDER`; `charge` is the blink or throw wind-up left), `projectile = [id, x, z, vx, vz, radius]`. Positions are rounded to centimetres. A 300-enemy horde is under 16 KB per snapshot, about 2.5 Mbit/s per player at 20 Hz; delta compression is deliberately not built until measurement shows a need.

Effects (blood, explosions, popups, muzzle flashes) are built by each client from the `events` list, not streamed.

## Lifecycle

1. The first player to join is the host. Up to 4 players. Joining is refused once a match is running (`game_started`).
2. Only the host can `start`. Slots keep their ids; an empty slot starts downed and disconnected.
3. A player who leaves mid-match is downed and the match continues. If the **host** leaves, everyone gets `host_left`, is disconnected, and the room reopens empty.
4. When every player is down the host sends a final snapshot with `over: true` and a `lobby` with phase `over`; the host can start again.

## Running it

`npm run host` serves the built client and the room, listening on every network interface so other devices on the Wi-Fi can join (it may trigger a firewall prompt; allow Node.js on private networks). `npm run host:local` (or `--local`) keeps it on this computer only. Use `--port=NNNN` or `PORT` to change the port (default 3000), and `--open` to open this computer's browser on the Open room screen. `npm run dev` hosts the same room through a Vite plugin (`server/vitePlugin.ts`). `GET /api/room` returns the room status and the join addresses, with real network adapters listed before virtual ones.

## Defence over the network

The host's `start` message may carry `mode` (`classic` | `defence`) and `difficulty`; if absent the room keeps its last choice (so "play again" repeats the match). The lobby message and every snapshot carry both. In Defence a player sends a build command with the normal `input` message (`build`: `place {structure, x, z}`, `sell {id}`, `repair {id}` or `startWave`); the room stores it as a one-shot per member and applies it on the next tick, and the simulation validates range, money, space and ownership. Build commands are ignored in Classic. Snapshots add `base`, `wave`, `structures` (id, kind, position, hp, owner, turret angle and heat) and per-player `money`, `respawn` and `buildStock`. `RemoteWorld` mirrors them and `RemoteSession.build` sends the commands. Defence events were already part of the event schema.

## Cloud room server (many rooms, hosted)

`server/roomServer.ts` (entry `server/cloud.ts`, Docker image in `Dockerfile`) runs many rooms in one Node process with a `RoomRegistry` (`shared/room/registry.ts`). Each room is the same `Room` as on the LAN host, with the same validation, limits and messages, so the message protocol is unchanged. All rooms are stepped from one fixed-rate loop. It is configured only by environment variables (`PORT`, `HOST`, `ALLOWED_ORIGINS`, `MAX_ROOMS`, `TRUST_PROXY`, `REGION_LABEL`), so it runs the same on Railway, Fly.io or any container host.

| Endpoint | Meaning |
|---|---|
| `GET /healthz` | `{ ok, protocol, rooms, maxRooms, region? }`. Platform health check and the browser's "is the server up" probe; any origin. |
| `GET /api/rooms` | `{ rooms: RoomListing[] }`: public rooms that have a host (`code`, `hostName`, `players`, `maxPlayers`, `phase`, `mode`, `difficulty`, `open`). Any origin, read only. |
| `POST /api/rooms` | Body `{ listed?: boolean }` (false = private, hidden from the list). `201 { code }`; `403` origin not allowed, `429` more than `NET.cloudCreatePerMinute` per address, `503` server full, `400` bad body. CORS for `ALLOWED_ORIGINS`. |
| `WS /ws/<CODE>` | The game socket for that room. An unknown code is accepted and closed with `4404` (`NET.roomNotFoundCloseCode`). Upgrades from origins not in `ALLOWED_ORIGINS` are refused (403). |

Origins are also accepted from the local network (localhost, `10.x`, `172.16-31.x`, `192.168.x`, `.local`) unless `ALLOW_LAN_ORIGINS=0`, because a LAN host's page has an address that cannot be listed in advance; this lets a page served by a LAN host open a cloud room. Origin checks are a browser safeguard, not authentication.

An empty room (never joined, or everyone gone including the reconnect grace) is deleted after `NET.cloudRoomIdleMs`. Because the socket address names the room, a dropped player reconnects to the same room with their `resume` token, as on the LAN host.

The page picks its backend once: a same-origin `GET /api/room` answer means a LAN host; otherwise, if `VITE_ROOM_SERVER_URL` is set and `/healthz` answers with the same protocol version, the game server; otherwise browser-hosted WebRTC rooms. A Browse rooms link with `&via=server` always uses the game server. `GET /api/room` on the LAN host also reports `hostName`, `mode` and `difficulty` (optional, for the room list).

## Browser-hosted rooms (no server process)

On a static site (for example Vercel) there is no Node host. The host's browser tab runs the same `Room` (`shared/room/room.ts`, which has no Node dependencies) with a fixed-step loop driven by a worker timer, so a background tab is not throttled. Friends connect with the 4-letter room code over WebRTC data channels; PeerJS's public broker only introduces the browsers (peer id `deadbox-<CODE>`), the game data is peer to peer. `HostClient` talks to a `Transport` (`src/net/transport.ts`): a WebSocket for the LAN host, a loopback for the host's own player, a PeerJS data channel for guests (`src/net/peerGuest.ts`). The page decides which backend to use as described above; this path is the fallback when no game server is configured or reachable. Limits: the host's tab must stay open (closing it ends the room), the host needs upload bandwidth for every guest, and some strict networks block direct WebRTC without a relay (TURN) server.

Measured with the real `Room` and 4 players: 100 zombies about 0.7 Mbit/s per guest, 200 about 1.2, 300 about 1.65; the simulation costs about 1 ms per tick at 300 zombies. Defence adds structures and has not been measured yet.
