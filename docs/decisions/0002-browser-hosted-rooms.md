# 0002: Browser-hosted rooms for the deployed site (implemented, pending confirmation)

## Status

Implemented and live, at Barak's request to host the game on Vercel and play with friends by code (`src/net/browserHost.ts`, `src/net/peerGuest.ts`, `src/net/transport.ts`, `shared/room/`). It extends [0001](0001-lan-host-server.md): the LAN host stays; internet play through the deployed site is added. CLAUDE.md still lists internet matchmaking and external services as out of scope and has not been changed; this ADR records the exception until Barak confirms it and the scope text is updated.

## Context

Vercel serves static files and short functions. It cannot hold WebSocket connections or run a 60 Hz loop, so the Node host of 0001 cannot run there.

## Decision

The host's browser runs the authoritative `Room` and friends join by room code over WebRTC data channels. PeerJS's free public broker is the only external service, used to introduce the browsers; game data does not pass through it. `Room` moved from `server/` to `shared/room/` because it has no Node dependencies. The client talks through a small `Transport` interface, so the same `HostClient` and protocol work over WebSocket and WebRTC.

## Consequences

- No server to run or pay for, and nothing for friends to install.
- The host's tab must stay open; closing it ends the room. Host upload bandwidth limits the number of guests.
- Some networks block direct WebRTC; a TURN relay would be needed for those and is not included.
- The public broker has no uptime guarantee. A self-hosted PeerJS server or a Node room server (Fly, Render) are the fallbacks.
