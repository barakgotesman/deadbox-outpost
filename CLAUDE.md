# Deadbox Outpost — Project Instructions

> This file is the working product and engineering brief for Claude. Treat confirmed requirements as constraints, assumptions as provisional, and open decisions as unresolved. Do not silently turn an assumption into a product decision.

## 1. Project vision

**Deadbox Outpost** is the working title for an original browser-based, top-down zombie-survival arena shooter. Its appeal comes from readable blocky characters, overwhelming enemy hordes, satisfying crowd-clearing weapons, persistent battlefield aftermath, and a rewarding kill-combo loop.

The game takes inspiration from the broad gameplay feel of *Boxhead: The Zombie Wars*, not its protected expression. All names, characters, models, textures, maps, UI, audio, writing, and other assets must be original. Never reproduce or trace assets from the reference.

### Product principles

1. **Fun before feature count.** Movement, aiming, shooting, enemy pressure, and kill feedback must feel good before adding content breadth.
2. **Readable chaos.** Even with 200+ enemies, players must understand threats, their own position, weapon state, and combat feedback.
3. **Immediate feedback.** Hits, kills, combos, unlocks, explosions, and damage should be visually and audibly legible.
4. **Performance is part of the design.** Large crowds and persistent effects are core requirements, not optional polish.
5. **Single-player first, multiplayer-compatible architecture.** Single-player must work without a server. Keep simulation logic reusable so LAN co-op can be added without duplicating game rules.
6. **Original identity.** Do not imitate the reference game's exact UI, level layouts, character designs, names, or presentation.

## 2. Current scope and gameplay brief

### Core game

- Top-down arena shooter with one player character and one life per run.
- The player moves around an arena, aims, fires, survives enemy waves, earns score, and builds a kill combo.
- The starting weapon is a pistol with unlimited ammunition.
- The game should support large simultaneous enemy crowds; the initial performance target is 200+ active enemies.

### Modes

- **Classic:** open arena focused on movement, survival, and offensive combat.
- **Defence:** protect a base using placeable structures and automated defences.
- Each map is intended to offer four difficulty levels: Beginner, Intermediate, Expert, and Nightmare.
- Whether both modes ship in the first playable release is an open product decision. Defence has been built single-player at Barak's request (rules in `docs/gameplay.md`); LAN co-op for Defence is the next step.

### Enemies

The intended enemy roster includes:

- Standard zombies: the baseline slow, numerous enemy.
- Runners: faster enemies that pressure the player's movement.
- Teleporting enemies: unpredictable repositioning and ambush pressure.
- Heavy enemies inspired by mummy/golem/devil archetypes.

These are gameplay archetypes only. Create original names, silhouettes, colors, animations, abilities, and visual language. Start with one standard enemy type; add variants only after the baseline enemy is fun and reliable.

### Weapons and deployables

Planned arsenal:

- Pistol — starting weapon, infinite ammunition.
- Shotgun.
- Grenades.
- Rockets.
- Minigun.
- Airstrikes.
- Explosive barrels.
- Barricades.
- Automatic machine-gun turrets.
- Mortar turrets.

Unlocks are earned through combo milestones and are not purchased with points. Implement weapons incrementally; do not create placeholder systems for the entire arsenal before the core loop works.

### Combo and scoring

- Consecutive kills within a configurable time window increase the combo multiplier.
- Multi-kills should provide an additional reward or combo contribution, according to tunable rules.
- Combo milestones unlock weapons and upgrades.
- Points are a score, not a spendable currency.
- Score, combo, and unlock thresholds must be data-driven and testable.

Exact timing windows, score values, damage, weapon stats, and unlock thresholds are design-tuning values. Keep them in configuration rather than scattering magic numbers through the code.

### Target combat feel

The intended feel, based on the reference screenshots, includes:

- Many enemies visible and approaching at once.
- Large, readable blood splats that remain on the ground during a run.
- Weighty explosions capable of eliminating groups of enemies.
- Floating score feedback for kills and multi-kills.
- Prominent score and combo display in the top-right area of the HUD.
- A clear weapon and ammunition indicator near the player.

Treat these as experience goals, not instructions to copy the reference UI pixel-for-pixel.

### Play modes

- Single-player is required and must run entirely in the browser.
- LAN co-op is planned: one player hosts a local Node process and another player joins over the same local network.
- Internet matchmaking, accounts, cloud saves, and public servers are out of scope.

## 3. Visual direction

### Art direction

- Stylized, chunky, low-poly / block-built world.
- Characters have distinctive box-shaped heads and simple geometric bodies.
- Silhouettes must remain recognizable at normal gameplay zoom.
- Environment: vivid grass, rocky boundaries, trees and other readable obstacles.
- Combat feedback: saturated red blood, warm yellow/orange explosion flashes, and clear hit effects.
- Player character must have a strong color and silhouette contrast against enemies and the environment.
- Avoid realistic gore, noisy textures, excessive outlines, or visual clutter that harms gameplay readability.

### Originality and asset policy

- Prefer procedural geometry and textures created specifically for this project.
- Generated assets are acceptable if they are original and suitable for the art direction.
- Third-party assets must have a compatible license. Record each non-original asset, its source, license, and any required attribution in `docs/assets.md`.
- `imagesRefs/` is read-only visual reference material. Use it to understand broad composition, scale, and gameplay readability only. Never trace or recreate a screenshot.

## 4. Rendering and presentation

All game-world rendering belongs in `src/game/rendering/`. React must not create, mutate, or manage Three.js scene objects. React mounts the canvas and communicates with a renderer/controller through a defined interface.

### Renderer lifecycle

- Use one `WebGLRenderer` for the game view.
- Enable antialiasing where performance allows.
- Cap pixel ratio with `Math.min(window.devicePixelRatio, 2)`.
- Configure output color space correctly for the installed Three.js version.
- Observe the canvas container for size changes; do not rely only on window resize.
- Renderer lifecycle should expose clear operations such as `mount`, `render`, `resize`, and `dispose`.
- Dispose geometries, materials, textures, render targets, observers, and event listeners on teardown.
- Handle React StrictMode mount/unmount cycles without duplicated render loops, listeners, canvases, or GPU resources.

### Game and render loops

- Simulation uses a fixed timestep, initially targeting 60 ticks per second for local play. The exact host/network tick rate may be lower and must be configured separately if needed.
- Rendering uses `requestAnimationFrame` and may run at a different rate from simulation.
- Interpolate between simulation states for smooth rendering.
- Avoid unbounded catch-up loops after a long frame. Define a maximum frame delta / maximum number of catch-up steps and document the chosen behavior.
- Do not run the game simulation inside React rendering or React state updates.
- React receives throttled UI snapshots for HUD changes; it must not receive every entity update every frame.

### Camera — open decision

Two candidate approaches remain:

1. **Straight-down orthographic:** strongest readability and closest to the broad reference perspective; simplest for aiming, visibility, and performance.
2. **Tilted orthographic / perspective:** adds depth and more visible height, but increases the risk of tree/cliff occlusion and complicates aiming.

Do not treat this as decided. Before committing to a camera, create a small representative scene with player, enemies, trees, cliffs, and aiming. Compare both options for readability, aiming accuracy, visual identity, and performance. Present the trade-offs and recommendation before locking the choice.

The camera should follow the player smoothly and may use a subtle look-ahead toward the aim direction. Avoid excessive camera movement that makes aiming uncomfortable.

### Input-to-world mapping

- Mouse aim is converted to a world-space aim point by raycasting from the pointer onto the ground plane (`y = 0`).
- This Three.js-specific conversion belongs in `rendering/`.
- The engine receives plain world-space values only; never pass Three.js vectors, rays, meshes, or other rendering types into shared simulation code.
- Keep input mapping separate from gameplay rules.

### World coordinates and geometry

- Use XZ for the ground plane and Y for height.
- One world unit represents approximately one meter; use this consistently for movement, collision, and rendering scale.
- Shared simulation types use plain numeric coordinates (for example `{ x, z }`), not Three.js classes.
- Ground can use a tiled texture, vertex colors, or a lightweight procedural shader. Add subtle variation without making the floor visually noisy.
- Dirt, blood, scorch marks, and similar ground details should avoid z-fighting (use controlled height offsets or an appropriate decal approach).
- Obstacles use low-poly primitives or merged geometry. Their collision shapes are defined explicitly in gameplay configuration / world data, never inferred from rendered meshes.

### Characters

- Build the initial character models from simple box geometry grouped into a lightweight procedural rig.
- Use procedural walk cycles, attack poses, and shooting recoil where useful; skeletal animation and external character rigs are not required for the first version.
- Use strong color separation and distinct proportions for enemy classes.
- Start with inexpensive blob shadows. Add real shadow maps only if the selected camera and measured performance justify them.

### Materials and lighting

- Prefer flat, stylized materials such as `MeshLambertMaterial` or `MeshToonMaterial`; avoid a PBR-heavy look.
- Start with one directional light and one hemisphere/ambient light. Add lights only for a clear visual reason.
- If using shadow maps, keep the shadow camera focused on the visible play area and update it efficiently as the player moves.
- Post-processing such as vignette or color grading is optional polish, not part of the initial rendering foundation. Any effect must be lightweight and have a settings option if it materially affects visibility or performance.

### Performance targets and techniques

Target: stable 60 FPS on a representative mid-range laptop with the HUD visible and a large horde active. Treat this as a goal to measure, not a guarantee.

- Use `InstancedMesh` or another measured batching approach for repeated enemies, body parts, decals, and particles.
- Pool frequently created objects such as projectiles, particles, decals, floating text, and temporary effects.
- Avoid avoidable allocations in hot per-frame paths. Reuse temporary math objects where practical.
- Use frustum culling and sensible caps for particles, decals, and other transient effects.
- Recycle the oldest decals/effects when capacity is reached; do not allow unbounded growth.
- Avoid premature optimization that makes the code difficult to understand. Profile first, then optimize the actual bottleneck.
- Add a development-only performance readout for FPS, active entities, draw calls, and relevant pool counts.

### Combat effects

- Blood: pooled ground decals with varied scale/rotation and a small hit burst. Decals persist during the run and are recycled only when the configured cap is reached.
- Explosions: short-lived flash, expanding warm-colored effect, ground scorch mark, and optional distance-scaled camera shake. Avoid creating a point light for every explosion if that becomes expensive; use a shared or pooled approach.
- Weapons: muzzle flashes, tracers, shell casings, hit sparks, and impact effects as appropriate to each weapon.
- Score: floating kill numbers and combo callouts. Keep text crisp and readable; choose DOM overlays or sprite text based on measured performance and implementation simplicity.
- Turrets: readable barrel rotation, firing feedback, and a clear mortar trajectory / landing indicator.

## 5. Technology stack

- TypeScript with strict compiler settings; avoid `any`.
- React + Vite for application shell, menus, lobby, settings, and HUD only.
- Tailwind CSS for React UI styling.
- Three.js for the game world and rendering.
- Vitest for unit and integration tests.
- Playwright may be added later when end-to-end browser tests provide enough value.
- LAN host: Node.js + `ws` WebSocket server.
- Zod for validating network messages and untrusted persisted data.
- One package / one repository; no workspaces unless a concrete technical need is documented and approved.
- No database, accounts, or external service dependency.

The Node host exists to accept incoming LAN connections, which a browser client cannot do itself. Single-player must not require the Node host. See `docs/decisions/0001-lan-host-server.md`.

Do not add dependencies without a concrete need. Before adding one, explain the problem it solves, why existing tools are insufficient, and its impact on bundle size / maintenance where relevant.

## 6. Architecture and folder ownership

Maintain strict one-way boundaries:

**UI → session → shared simulation**

**rendering reads simulation state and translates device input**

**networking transports validated messages; it does not implement game rules**

Suggested structure (adapt to the existing repository rather than moving files solely to match this diagram):

```text
deadbox-outpost/
├── CLAUDE.md
├── README.md
├── .env.example
├── imagesRefs/                 # Read-only inspiration references
├── docs/                       # Gameplay rules, protocol, ADRs, asset licenses
│   └── decisions/
├── public/                     # Static assets
├── shared/                     # Browser + Node compatible; no DOM / Three.js / Node APIs
│   ├── engine/                 # Rules: movement, collisions, spawning, combat, combos
│   ├── config/                 # Tunable game data and constants
│   ├── state/                  # State model and deterministic simulation step
│   ├── protocol/               # Network message types and Zod schemas
│   └── room/                   # Authoritative room: slots, lobby, rate limits, snapshot scheduling; transport-agnostic
├── server/                     # Node-only LAN host, lobby, authoritative simulation loop
├── src/
│   ├── app/                    # App shell, routing, providers
│   ├── components/             # Reusable presentational UI
│   ├── features/               # Screens: a thin component + use* hooks + plain .ts rules per feature (menu, online, game, lobby, HUD...)
│   ├── hooks/                  # Hooks shared by more than one feature (device mode, room backend)
│   ├── game/
│   │   ├── rendering/          # Three.js scene, camera, meshes, effects, input mapping
│   │   ├── session/            # Common session interface, local and remote adapters, HUD snapshot, net status
│   │   ├── touch/              # Touch stick input (plain data, no React)
│   │   └── prediction/         # Remote interpolation / prediction, when needed
│   ├── net/                    # Browser transports (WebSocket, WebRTC), HostClient, connectRoom; only web code using sockets
│   ├── storage/                # Browser persistence and versioned migrations
│   ├── services/               # Audio and other integrations
│   ├── dev/                    # Development-only diagnostics
│   ├── styles/
│   ├── types/
│   ├── utils/
│   └── main.tsx
└── tests/                      # Tests grouped by domain
```

### Ownership rules

- `shared/engine` and `shared/state` contain the simulation and game rules. They must not import React, DOM APIs, Three.js, browser storage, WebSocket code, or Node-only APIs. The same holds for all of `shared/`, including `shared/room` (the `Room` receives its clock and random source as required options, so it never reaches for `performance` or `Math.random`).
- Shared simulation must be deterministic for a given initial seed, configuration, and sequence of inputs. Use an explicit seeded random-number generator; do not call `Math.random()` inside deterministic simulation logic.
- Prefer clear state transitions and predictable data flow. Internal mutation may be used where it materially improves simulation performance, provided it does not introduce hidden side effects or nondeterminism. Do not require expensive deep immutability in the hot game loop.
- `shared/config` is the source of truth for gameplay tuning values such as speed, health, damage, fire rate, spawn limits, tick rates, and unlock thresholds. Avoid unexplained magic numbers in gameplay code.
- `shared/protocol` defines the single client/host message contract. Validate all messages received from the network at the boundary.
- `server/` owns the LAN host, lobby, connection lifecycle, authoritative simulation scheduling, and static client serving. It must not duplicate gameplay rules.
- `src/net/` owns browser transports (WebSocket and WebRTC), reconnect behavior, ping/latency tracking, typed send/receive, and building a connection to a room (`connectRoom`). Features and rendering must not open sockets or construct connections directly; a feature's hook calls `src/net`.
- `src/game/session/` provides a common session API (for example `start`, `sendInput`, `onState`, `stop`) with local and remote implementations. Keep the API as small as actual requirements allow.
- `src/game/rendering/` owns the Three.js scene and visual representation. It reads state and translates pointer/keyboard input into plain input data; it does not own authoritative game rules.
- `src/features/` owns screen composition and HUD presentation, not simulation rules.
- `src/storage/` is the only application area that accesses `localStorage` / IndexedDB. Validate loaded data and support versioned migrations.
- `src/dev/` must be excluded from production behavior and imports where practical; development tools must be gated by `import.meta.env.DEV`.
- Colocate components, hooks, and helpers with the feature that uses them. Promote them to shared folders only when there is a real second use case.
- Keep `App` / the application composition root focused on wiring providers and top-level screens, not business logic.

### UI and logic stay in separate files

- A React component renders. State, effects, timers, listeners, network and storage calls live in a `use*` hook beside it (for example `features/online/useOnlineConnection.ts`, `features/game/usePauseControls.ts`), and decisions that need no React live in plain `.ts` modules that tests can import (for example `features/online/roomRules.ts`, `game/session/netStatus.ts`). Components receive plain props and callbacks.
- Split a screen into a view component per visible state (`JoinForm`, `EndedScreen`) and keep the top-level component a switch over the state the hook returns.
- Review any file over about 250 lines for mixed responsibilities. This is a prompt to look, not a lint rule.
- Logic that touches Three.js or the DOM is kept testable by depending on a small interface (for example `GhostSink` in `game/rendering/ghostTypes.ts`), so tests need no WebGL.
- Known deviations, deferred on purpose: `GameScreen`, `MenuBackdrop` and `DemoClip` create the `GameRenderer` themselves, and `game/rendering` still validates placement (`canPlace`) and assembles `InputSnapshot`. Moving these behind the session is an architecture decision to make separately.

### Boundaries are enforced by tooling

- `eslint.config.js` restricts imports and globals per folder: `shared/` imports nothing from `src/`, `server/`, React, Three.js, audio, network packages or `node:*`, and uses no browser globals, `Math.random` or `Date.now`; `server/` imports only `shared/` and Node packages; UI folders (`features`, `components`, `app`, `hooks`) import no Three.js or socket packages and use no `WebSocket` or storage globals; only `src/storage` touches `localStorage` / IndexedDB.
- `tsconfig.shared.json` compiles `shared/` with no DOM and no Node types, so a leaked browser or Node API fails `tsc -b`.
- `jsdoc/require-jsdoc` is a lint error (see section 8). Do not weaken a rule to make a change pass; fix the code or ask.

### React / Three.js boundary

The game loop runs outside React's render cycle. React may subscribe to a throttled, presentation-friendly snapshot for HUD updates. Never push per-frame positions for every enemy through React state. The renderer owns its canvas and GPU resources and exposes a small typed interface to the React layer.

## 7. LAN co-op architecture

### Goal

Two to four players (initial assumption: two) cooperate against the same enemy horde over the same local Wi-Fi / LAN. One player runs the host process; other players join using a browser link. No accounts, matchmaking, or internet service are required.

### Intended connection flow

1. The host runs `npm run host` after building the client.
2. A Node process serves the built frontend and WebSocket endpoint from one port.
3. The host process prints a usable LAN URL, such as `http://192.168.x.x:3000`, and the lobby displays a join link and short room code if room codes are implemented.
4. A joining player opens the LAN URL, enters a display name, and joins the lobby.
5. The host starts the match when the lobby is ready.
6. The host runs the authoritative simulation using the same `shared` game logic.
7. Clients send input commands; the host validates them and broadcasts authoritative state snapshots.
8. Clients render between snapshots. Add local prediction and reconciliation only where needed to make controls responsive.
9. The host player should use the same client/session pathway as a joining player where practical; avoid separate gameplay implementations for host and guest.

### Authority and validation

- The host is authoritative. Clients may send inputs such as movement, aim, fire, weapon selection, and build actions; they may not submit authoritative position, health, score, ammunition, enemy state, or kill results.
- Validate every incoming message with the shared Zod schema.
- Clamp numeric values and validate enums, array sizes, string lengths, message sizes, player identity, and allowed action rates.
- Rate-limit input and reject malformed or out-of-session messages safely.
- Version the protocol. Incompatible clients should receive a clear version-mismatch message.
- Start with full snapshots at a sensible configured rate. Add delta compression only after measurement demonstrates a real bandwidth problem.
- Use compact IDs and numeric representations where useful, but do not sacrifice correctness or debuggability prematurely.
- Cosmetic effects (blood, particles, explosion visuals) should be created locally from authoritative gameplay events rather than streamed as per-frame objects.

### Disconnects and co-op rules

The following are provisional and must be confirmed before implementing their detailed behavior:

- Maximum players: target 2 initially; keep the design extensible to 4 if it does not add disproportionate complexity.
- Disconnect behavior: decide whether the game pauses, continues, or uses a short reconnect grace period.
- Combo and unlocks: shared combo / shared unlocks are the current assumption.
- Score: shared team score with individual kill counts is the current assumption.
- Friendly fire: assumed off.
- Defence mode: shared base is the current assumption.

Document confirmed rules in `docs/gameplay.md` and protocol decisions in `docs/protocol.md`.

### LAN security and scope

- The host command (`npm run host`, the launcher, and `npm run dev`) exists to run a LAN game, so it listens on the local network by default (Barak's decision, matching the IT Wars project). `--local` (or `HOST=127.0.0.1`) keeps it private to this computer. Document the binding and its implications (open port, firewall prompt), and list the machine's real adapters before virtual ones (WSL, Hyper-V, Docker) when printing join addresses.
- The host may trigger an operating-system firewall prompt and exposes a port to the local network; explain this clearly in the README.
- Do not store other players' personal data. Display names are session data unless a later requirement says otherwise.
- Do not include secrets in the client bundle or repository.
- Internet multiplayer, matchmaking, accounts, voice chat, and relay infrastructure are out of scope.
- Single-player must work when no host server is running.

### Multiplayer tests

- Test message schemas with valid, invalid, oversized, and unexpected payloads.
- Test input clamping, rate limits, session membership, and invalid state-change attempts.
- Integration-test the server with multiple fake clients and verify that they receive consistent authoritative snapshots.
- Test deterministic simulation: same seed + same configuration + same inputs = same resulting state.
- Manually test two browsers on separate devices over Wi-Fi, including a throttled / unstable connection.

## 8. Code quality and implementation rules

- Use strict TypeScript. Do not introduce `any`; if an external boundary makes it unavoidable, isolate it, narrow it immediately, and explain why.
- **Every function gets a JSDoc comment**: exported or not, including methods, React components, hooks, event handlers, callbacks assigned to named constants, and test helpers. One line of purpose, plus `@param`, `@returns` and `@throws` where they apply. Classes and exported types get a short doc comment on their role. Keep them concise and meaningful; do not just repeat the function name. `eslint-plugin-jsdoc` enforces the presence of the comment as a lint error.
- Add inline comments for non-obvious reasoning, especially collision math, spawn selection, combat resolution, combo timing, state transitions, and networking decisions.
- Exported types should communicate their purpose through names and short documentation where the role is not self-evident.
- Treat browser storage and network input as untrusted. Parse with Zod (or equivalent existing validation) and use safe defaults / recoverable errors.
- Keep gameplay logic independent of rendering and UI.
- Write tests alongside deterministic logic. Prioritize behavior and edge cases over tests that merely mirror implementation details.
- Reuse existing project conventions and dependencies. Do not refactor unrelated areas while implementing a feature.
- Avoid speculative abstractions and premature generalization. Build the smallest clean implementation that supports the current phase and known architecture.
- Handle errors explicitly. Do not silently swallow exceptions or leave rejected promises unhandled.
- Clean up event listeners, timers, animation loops, sockets, and GPU resources when their owner is disposed.

## 9. Accessibility and usability

- The primary target is desktop browser play. **Touch (phone/tablet) play is supported as of the POC, at Barak's request**: landscape only (a rotate prompt pauses the game in portrait), floating move stick, and auto-aim/auto-fire at the nearest enemy with a drag-to-override aim stick (touch only; mouse and keyboard are never auto-aimed). Do not compromise desktop controls or performance for it.
- Menus and settings should be keyboard navigable and have visible focus states.
- UI text must have sufficient contrast and clear hierarchy.
- Important game states (paused, disconnected, game over, loading, errors) must be communicated clearly.
- Keep gameplay HUD readable without obscuring the action.
- Controls and key bindings should be visible in the menu/help area once finalized.

## 10. Testing, diagnostics, and quality gates

For each meaningful implementation phase, run the checks that exist in the repository:

1. Typecheck.
2. Lint.
3. Relevant unit / integration tests.
4. Production build.

`npm run check` runs lint, typecheck and the tests together; run `npm run build` as well before calling a phase done.

Do not claim a check passed unless it was actually run. If a check could not be run, state why. If a failure is unrelated to the current change, report it rather than hiding it.

Keep simulation helpers testable without WebGL. Examples include movement, collision, spawn selection, damage, combo calculation, unlock progression, state interpolation, and pool-cap behavior.

Development diagnostics should include, when useful:

- FPS / frame time.
- Draw calls and triangle count.
- Active enemy, projectile, particle, and decal counts.
- Pool utilization / dropped effect counts.
- Simulation tick duration and network latency for multiplayer.

Debug tools must be development-only. Useful toggles may include wireframe, shadows, camera mode, slow motion, and collision visualization. Do not build a large debug UI before it is needed.

## 11. Repository and Git rules

- **Do not commit and do not push until Barak explicitly asks.** This includes staging (`git add`), committing, pushing, tagging and opening PRs. Finished work stays uncommitted in the working tree until he says so. A request for one commit does not authorize later commits or any push.
- Never force-push, rewrite history, or skip hooks unless explicitly requested.
- Never commit secrets, `.env` files, credentials, or generated build output.
- Do not add AI attribution, `Co-Authored-By` lines, "Generated with" lines, tool URLs, or session URLs to commits or pull requests.
- When asked to create a commit, use a concise summary line and a body describing what changed, why, affected areas, and dependency / behavior impact.
- Do not perform destructive actions or publish / send anything externally without explicit approval.

## 12. Working agreement for Claude

1. Read this file and inspect the existing repository before making changes. Do not assume the repository is empty or that the suggested structure already exists.
2. Identify the current phase and the smallest useful next step. Do not implement multiple future phases in one pass unless explicitly asked.
3. Before editing, briefly state the intended approach when the task is substantial or affects architecture.
4. Make focused changes. Preserve working behavior and avoid unrelated refactors.
5. If a requirement conflicts with the existing implementation, explain the conflict and recommend a minimal resolution instead of silently rewriting the architecture.
6. Ask before changing product behavior, resolving an open product decision, adding a significant dependency, or taking a destructive / outward-facing action.
7. Do not ask for approval for routine implementation details that are already covered by this brief.
8. After implementation, summarize changed files, behavior, tests/checks run, and any remaining risks or follow-up work.
9. Update README / docs when commands, architecture, protocol, gameplay rules, or asset licensing change.
10. Never claim that something is implemented, tested, optimized, or complete unless the repository confirms it.

### Definition of done

A feature is complete when:

- It meets the agreed behavior and does not introduce unrelated regressions.
- Loading, pause, game-over, error, and disconnect states are handled where relevant.
- Keyboard and mouse input behave consistently.
- Types and appropriate tests are included.
- Listeners, timers, sockets, animation loops, and GPU resources are cleaned up.
- Relevant documentation is updated.
- The browser console and server output contain no new unexplained errors.
- Typecheck, lint, relevant tests, and build have been run, or any unrun check is explicitly reported.

## 13. Suggested development roadmap

Work in vertical slices. Each phase should result in something playable or verifiable before moving on.

### Phase 1 — Foundation

- Inspect / scaffold Vite + React + TypeScript + Tailwind + Three.js.
- Configure linting, typechecking, Vitest, and separate TypeScript environments for browser and Node code if required by the actual setup.
- Create the application shell and a canvas that mounts and disposes correctly.
- Establish the initial folder boundaries without creating empty abstractions for future features.

### Phase 2 — Movement and arena

- Implement deterministic player movement and input snapshots in shared simulation code.
- Add the initial arena, ground, obstacles, collision, and camera prototype.
- Compare camera options before choosing the final camera.
- Verify keyboard movement and mouse aiming.

### Phase 3 — First combat loop

- Add the pistol, projectile / hit logic, one standard zombie type, basic chase behavior, health, damage, and death.
- Add spawning and tune enemy pressure.
- Make the loop playable from start to game over.

### Phase 4 — Score and progression

- Add score, combo timing, multi-kill behavior, and the first unlock milestone.
- Add the HUD for score, combo, weapon, and ammunition.
- Add the shotgun as the first unlockable weapon.

### Phase 5 — Combat feel and optimization

- Add blood decals, hit effects, explosions, floating score feedback, and audio foundations.
- Profile with increasing enemy counts and optimize measured bottlenecks.
- Validate the target crowd size and frame rate on a representative machine.

### Phase 6 — Content expansion

- Add enemy variants and remaining weapons incrementally.
- Add barrels and other deployables where they fit the current mode.
- Keep each new enemy / weapon configurable and covered by focused tests.

### Phase 7 — Defence mode

- Confirm the scope and rules of Defence mode.
- Add base health, building placement, barricades, machine-gun turrets, and mortar turrets in small playable steps.

### Phase 8 — Game shell and release basics

- Complete menus, map selection, difficulty selection, settings, high scores, audio, pause, and game-over flows.
- Confirm the first-release feature scope before polishing content that may not ship.

### Phase 9 — LAN co-op

- First stabilize the session interface while still using local play.
- Add shared protocol types and validation.
- Implement the host server, lobby, and connection lifecycle.
- Add remote session snapshots and interpolation.
- Add prediction / reconciliation only where testing shows it is needed.
- Tune multiplayer behavior and test on two physical devices over LAN.

Keep all simulation rules in `shared/` from the beginning so LAN support does not require a later rewrite. However, do not implement the server or multiplayer UI during early single-player phases unless explicitly requested.

## 14. Open decisions

These items are intentionally unresolved. Do not silently decide them in code or documentation.

| Decision | Current status / assumption | Suggested next step |
|---|---|---|
| Camera | Straight-down orthographic vs tilted view | Prototype both in a representative scene and compare readability / aiming / performance. |
| First release modes | Classic and Defence both exist (Defence single-player only; LAN co-op for Defence not built yet); whether both ship in v1 is undecided | Play-test Defence balance, build its LAN co-op, then confirm v1 scope. |
| Controls | WASD + mouse aim / fire is assumed | Use as the prototype default; confirm before finalizing settings and help UI. |
| Project name | Deadbox Outpost is a working title | Confirm before public release or branding work. |
| Folder conventions | Suggested structure above | Follow existing repository conventions unless there is a concrete reason to change them. |
| LAN player count | Two initially; possibly extensible to four | Build for two first unless four adds negligible complexity. |
| Disconnect behavior | Pause / continue / reconnect grace period undecided | Decide before implementing multiplayer match lifecycle. |
| Co-op scoring | Shared combo and unlocks; shared score with per-player kill counts assumed | Confirm and document in `docs/gameplay.md`. |
| Host workflow | Whoever runs `npm run host` hosts the game | Confirm whether this is acceptable; packaged one-click host is later scope. |

## 15. Reference material

- `imagesRefs/`: seven gameplay and title-screen screenshots. Use for broad inspiration only; do not copy.
- Reference wiki: https://kongregate.fandom.com/wiki/Boxhead:_The_Zombie_Wars. This is supplementary and may be incomplete or outdated. Do not treat it as the authority for this project's design.
- `docs/decisions/0001-lan-host-server.md`: rationale for the LAN host process. Read before changing the hosting architecture.

---

**Guiding rule:** Build a small, polished, playable single-player combat loop first. Preserve clean simulation boundaries for future LAN co-op, but do not let future features delay the fun that must exist in the first playable version.
