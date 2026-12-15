# LAN protocol

One WebSocket per player at `/ws` on the host's port, JSON text only. Schemas and limits live in `shared/protocol/messages.ts` and `shared/config/net.ts`; both host and browser import them. Current version: **3** (v2 added the revive fields to snapshot players and the `revive` event; v3 added `welcome.token`, `hello.resume`, the `session_expired` error and `away` on snapshot players) (`NET.protocolVersion`).

## Rules

- The host is authoritative. A client sends **intent only** (move axes, aim point, fire, weapon request). It can never send a position, health, score, ammo or a kill.
- Every message from a client is validated with Zod on the host. Unknown fields are stripped; anything that fails validation gets an `error` and is dropped.
- Limits: messages over 1 KB are rejected by the socket (close 1009); binary frames close 1003; inputs are limited to 90/s (burst 30) and everything else to 5/s (burst 10); a client that keeps exceeding that is disconnected (`rate_limited`). Movement and aim values are clamped by the host.
- A wrong protocol version gets `version_mismatch` and is disconnected.

## Client to host

| `t` | Fields | Notes |
|---|---|---|
| `hello` | `v`, `name`, `roomCode?` | First message. Name is cleaned and made unique by the host. |
| `start` | none | Host only, from the lobby or after a finished match. |
| `input` | `seq`, `moveX`, `moveZ`, `aimX`, `aimZ`, `fire`, `weapon` | Held state: the host keeps the latest. `weapon` is a one-shot request, ignored if locked. |
| `ping` | `ts` | Echoed back as `pong`. |
| `leave` | none | Polite disconnect. |

## Host to client

| `t` | Meaning |
|---|---|
| `welcome` | Your `playerId` (0..3, also your id in the simulation), whether you are the host, the room code. |
| `lobby` | Phase (`lobby`, `playing`, `over`), players, join URLs. Sent on every change. |
| `snap` | Full authoritative snapshot, 20 per second: players, enemies, projectiles, barrels, pickups (health boxes and loot drops, with `kind`, `value`, `item`), plus the gameplay events since the last snapshot. |
| `pong` | Latency probe reply. |
| `error` | `code` is one of `version_mismatch`, `room_full`, `game_started`, `wrong_room`, `bad_message`, `not_host`, `not_joined`, `rate_limited`, `host_left`. |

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

## Planned: Defence over LAN (not built)

The Defence simulation already lives in `shared/` and is per-player (money) and command-based, so the host only has to feed it. Planned changes for protocol version 4:

- **Lobby / start:** a `mode` (`classic` | `defence`) chosen by the host in the lobby; carried in the lobby message and in `GET /api/room`; `{t:'start'}` unchanged.
- **Client to host:** `place {structure, x, z}`, `sell {id}`, `repair {id}`, `startWave`. Validated with Zod and queued per member, applied on the next tick (not part of the held `input`, which repeats between messages). They share the 5/s non-input rate bucket; painting a row of barricades may need its own bucket.
- **Snapshot:** `base {x, z, hp, maxHp}`, `structures` as tuples `[id, kindIndex, x, z, hp, owner, angle, heat]`, `wave {number, phase, timer, toSpawn}`, and `money` / `respawnTimer` per player. The Defence events (`built`, `sold`, `repaired`, `structureHit`, `structureDestroyed`, `turretShot`, `turretOverheat`, `rocket`, `waveStart`, `waveClear`, `respawn`) are already in the event schema, so clients can draw them from events as they do today.
- **Client world:** `RemoteWorld` mirrors the new state; `RemoteSession.build` sends the messages.
