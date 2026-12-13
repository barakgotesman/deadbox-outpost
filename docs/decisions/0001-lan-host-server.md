# 0001: LAN co-op through a Node host process

## Context

Single-player runs entirely in the browser. A browser page cannot accept incoming connections, so a second player cannot connect to the first player's browser. LAN co-op needs something that listens.

## Decision

A small Node process (`npm run host`) serves the built client and a WebSocket endpoint from one port, and runs the **authoritative simulation** using the same `shared/` code as single-player. Clients send validated input; the host sends state snapshots. Single-player never needs the host.

- Library: `ws`. Message validation: Zod schemas in `shared/protocol`, with a protocol version.
- Binding to the LAN (`HOST=0.0.0.0`) is opt-in and documented, because it exposes a port to the local network and may trigger a firewall prompt.
- One room per host process. Players join by opening the host's LAN URL; a short room code confirms the room.
- The host machine's own browser joins as an ordinary client.
- Out of scope: internet play, accounts, matchmaking.

## Plan

1. Multi-player simulation in `shared/` (done: `players[]`, per-player input, scoring, scaling).
2. Protocol schemas and versioning. Done.
3. Server: lobby, rooms, authoritative loop (60 Hz sim, about 20 Hz snapshots), input validation and rate limits. Done.
4. Browser client (`src/net`) and a `RemoteSession` with snapshot interpolation. Done.
5. UI: host and join screens, lobby with host-only Start, scoreboard, spectator view, per-player results. Done.
6. Tests: schemas, rate limits, fake-client integration (done), then two real devices over Wi-Fi (still to do).

Rules for scoring, friendly fire, spectating, disconnects and difficulty are in `docs/gameplay.md`.
