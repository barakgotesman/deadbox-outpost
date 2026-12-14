# Product

<!-- impeccable:product-schema 1 -->

> Derived from `CLAUDE.md` (the owner's confirmed product brief) rather than from a separate interview. Anything not stated there is left undecided.

## Platform

web

## Users

Barak and friends playing a browser-based, top-down zombie-survival arena shooter, alone or in LAN co-op (2-4 players on the same Wi-Fi). Desktop browser is the primary target (WASD + mouse). Phones and tablets in landscape are supported with a floating move stick and auto-aim. Sessions are short, fast and replayable; the player's eyes are on the action, not the interface.

## Product Purpose

Deadbox Outpost is an original game inspired by the broad gameplay feel of a classic Flash zombie shooter: overwhelming hordes (200+ enemies), crowd-clearing weapons, persistent blood and scorch marks, and a kill-combo loop that unlocks weapons (unlocks are earned, never bought; points are only a score). Success is a combat loop that feels good and stays readable under chaos, with the UI supporting it without competing.

## Positioning

A small, polished, browser-native zombie shooter that runs with no install and no account, and turns a living room into a LAN co-op session with one command (`npm run host`). Original characters, art and UI; nothing is copied from the reference game.

## Operating Context

- Runs entirely in the browser; single-player needs no server.
- LAN co-op: one player runs a Node host and others join via a browser link on the same network; the host is authoritative.
- The HUD receives throttled snapshots; the game loop runs outside React.
- Modes: Classic (planned first release). Defence mode and four difficulty levels are built for single-player; whether they ship in v1 is undecided.

## Capabilities and Constraints

- HUD must show score and combo (top-right area), weapon and ammo (near the player), health, and co-op state (scoreboard, downed/revive, away/reconnecting notices).
- Unlock progression, score values, combo windows and weapon stats are data-driven in `shared/config`; the UI must not hardcode them.
- Screens today: title, online form, lobby, in-game HUD, pause, game over, rotate-to-landscape prompt, touch controls.
- Undecided: camera, first-release modes, final project name, co-op disconnect rules beyond the current continue-and-reconnect behaviour.

## Brand Commitments

- Working title "Deadbox Outpost" (not final). Art direction in `CLAUDE.md`: stylized, chunky, low-poly block-built world; saturated red blood and warm orange explosions; strong player contrast.
- No reproduction or tracing of the reference game's names, UI, art, layout or typography. `imagesRefs/` is read-only inspiration for scale and readability.
- Third-party assets (fonts, icons) require a compatible licence and an entry in `docs/assets.md`.

## Evidence on Hand

- Seven reference screenshots in `imagesRefs/` (inspiration only).
- `DESIGN.md`: the UI design system direction for this redesign.
- No testimonials, metrics or external claims exist; none may be invented.

## Product Principles

1. Fun before feature count; the interface serves the combat loop.
2. Readable chaos: with 200+ enemies on screen the player must still read threats, position, weapon state and feedback.
3. Immediate feedback: hits, kills, combos, unlocks and damage are legible at a glance.
4. Performance is part of the design: UI effects must not cost frames or push per-frame data through React.
5. Original identity: nothing borrowed from the reference game's expression.

## Accessibility & Inclusion

Menus and settings are keyboard navigable with visible focus; text has sufficient contrast; important states (paused, disconnected, game over, loading, errors) are stated clearly; state is never conveyed by colour alone; reduced-motion is respected.
