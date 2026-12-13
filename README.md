# Deadbox Outpost (POC)

Original browser top-down zombie-survival shooter. Read `CLAUDE.md` for the full brief.

**POC scope:** Classic mode, single player, pistol, one zombie type, endless horde, combo score, game over. No server, no Defence mode, no extra weapons yet.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server (shows the dev perf overlay) |
| `npm run build` | Typecheck + production build |
| `npm run typecheck` | `tsc -b` (app + node configs) |
| `npm run lint` | ESLint |
| `npm test` | Vitest (engine + state) |

## Controls

WASD / arrows move, mouse aims, hold left button to fire, `T` (dev only) adds 50 zombies.

## Layout

- `shared/` pure, deterministic simulation (config, engine, state). No DOM / Three.js.
- `src/game/rendering/` Three.js only. `src/game/session/` fixed-timestep loop (`LocalSession`).
- `src/features/` React screens and HUD. `src/dev/` dev-only overlay.

All art is procedural (primitives and canvas textures), so no third-party assets are used.
