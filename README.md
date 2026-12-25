# Deadbox Outpost (POC)

Original browser top-down zombie-survival shooter. Read `CLAUDE.md` for the full brief.

**Scope:** Classic mode (open arena, combo score, unlockable guns, five enemy types, LAN co-op) and Defence mode (single player for now: hold a survival outpost against waves, earn money, build barricades and turrets). See the field guide in the game (`/guide`) and `docs/gameplay.md`.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server (add `?debug` to the address for the perf overlay) |
| `npm run build` | Typecheck + production build |
| `npm run typecheck` | `tsc -b` (app, node and shared configs; `shared/` is compiled with no DOM or Node types) |
| `npm run lint` | ESLint, including the folder boundary rules and the "every function has JSDoc" rule |
| `npm run check` | Lint, typecheck and tests in one go |
| `npm test` | Vitest (engine, state, protocol, server) |
| `npm run host` | Builds, then runs the LAN host (room, lobby, authoritative match) on your network. Alias: `npm run play` |
| `npm run host:local` | Same, but only this computer can connect |
| `npm run server` | Builds and runs the cloud room server (many rooms, for Railway / Fly.io / Docker). Settings in `.env.example` |

### LAN co-op (up to 4 players)

1. **One player is the host.** On that computer, **double-click `Host LAN game.bat`** in the project folder (Windows), or run `npm run host` in a terminal. It builds the game, starts the host on your network, prints the addresses to share (the real Wi-Fi address first, virtual adapters last) and a room code, and the launcher opens your browser straight on the OPEN ROOM screen. Keep its window open while you play; closing it stops the room. (A web page cannot start a server by itself, which is why something has to run on the host computer.)
2. **Everyone else opens that address** in a browser (phones too) and presses **JOIN ROOM**. (The host presses OPEN ROOM, or already landed on it.) Names are remembered per browser.
3. **The lobby** shows the room code, the players and the address. Only the host sees **START GAME**. Nobody can join once the match has started.
4. **In the match** every player has their own score, kills, combo and weapon unlocks (shown on the scoreboard). Friendly fire is off. A downed player spectates a teammate until everyone is down, then the host can **Play again**. Enemy numbers grow with the party size. The Esc menu does not pause a LAN match.

The host listens on every network interface, which exposes its port to your local network and may trigger a firewall prompt: allow Node.js on private networks, and only host on a network you trust (or use `npm run host:local`). `npm run dev` hosts the room too (a Vite plugin), so you can try LAN play from the dev server's network address (for example `http://192.168.1.20:5173`) with hot reload. The protocol is documented in [docs/protocol.md](docs/protocol.md) and the rules in [docs/gameplay.md](docs/gameplay.md).

## Controls

WASD / arrows move, mouse aims, hold left button to fire, `1`-`4` switch weapons, `T` (dev only) adds 50 enemies.

`Esc` (or the `II` button) pauses and opens a pause menu. A fullscreen button sits next to it where the browser supports fullscreen.

### Saving and continuing

The run autosaves to `localStorage` every 5 s, on pause, when the tab is hidden and when the page closes (`src/storage/runSave.ts`, validated with Zod and versioned). The start screen then offers **CONTINUE** with your score and time; **NEW GAME** replaces the save. A finished run is not saved. Blood decals are visual only and are not restored on continue.

### Phones and tablets

iPhone Safari cannot enter fullscreen from a web page. Use Share, then "Add to Home Screen", and open the game from the new icon (the start screen shows this tip on iPhone).

Touch devices are forced into landscape (a rotate prompt pauses the game in portrait). Left thumb moves with a floating stick. The game **auto-aims and auto-fires at the nearest enemy** in range; dragging the right-hand stick overrides it with manual aim (and fires while held). Weapon buttons at the bottom are tappable. For desktop testing in dev, open the page with `?touch=1`.

## Playing with friends

Press **Play** and choose **Play alone**, **Host a game**, **Join a game** or **Browse rooms**. Hosting and playing alone then ask for the mode (Classic or Defence) and the difficulty; joining asks for the 4-letter code a friend gives you.

- **On the deployed site with the game server (preferred):** when the site was built with `VITE_ROOM_SERVER_URL` and that server answers, rooms run on the server (Railway now; see below). The host opens a room and shares the code; nobody's tab has to stay open for the others, and nobody needs a big upload. Rooms are public in **Browse rooms** unless the host ticks **Private room**; private rooms can still be joined by code.
- **On the deployed site without a game server (fallback):** the host's browser runs the game, nobody installs anything. The host opens a room and shares the 4-letter code (the lobby has **Copy code** and **Share link**; the link opens Join with the code filled in). Friends open the site, choose Join and enter the code. The host must keep the tab open. Rough internet needs: the host about 3 Mbit/s of upload for each friend (5 to be comfortable; a full horde of 300 zombies measured about 1.7 Mbit/s per friend), each friend about 3 Mbit/s of download and 1 Mbit/s of upload, and a ping below about 80 ms to feel smooth. Strict networks (some mobile data, school or work Wi-Fi) can block the direct connection.
- **On your own network:** `npm run host` serves the game from one computer for everyone on the same Wi-Fi (see above).

**Browse rooms** (`/rooms`) lists every room the page can reach, refreshed every 3 seconds: the game server's public rooms (marked **Server**) and, when the page was opened from a LAN host's address, that host's room (marked **LAN**). Each row shows the host, mode and difficulty, players, whether it is **Open**, **Full** or **In match**, and the ping. A browser cannot scan your network, and the https site cannot reach `http://` LAN addresses, so LAN rooms only appear on a page served by the LAN host itself.

### Game server on Railway (and later Fly.io)

The cloud room server (`server/cloud.ts`, `server/roomServer.ts`) is provider-neutral: one Docker image configured only by environment variables, with a `/healthz` health check. The decision is recorded in [docs/decisions/0003-cloud-room-server.md](docs/decisions/0003-cloud-room-server.md).

1. In Railway, create a service and deploy this folder with `railway up` (or connect the GitHub repo). Railway builds the `Dockerfile`; in the service settings set the healthcheck path to `/healthz`.
2. **Pick the region:** service **Settings → Scale → Regions → EU West (Amsterdam)**. A US region adds roughly 100+ ms of ping from Israel or Europe.
3. Set the variables: `ALLOWED_ORIGINS=https://deadbox-outpost.vercel.app`, `TRUST_PROXY=1`, optionally `REGION_LABEL=Europe` and `MAX_ROOMS`. Railway sets `PORT` itself.
4. **Settings → Networking → Generate Domain**, then check that `https://<domain>/healthz` answers `{"ok":true,...}`.
5. In Vercel, set `VITE_ROOM_SERVER_URL=https://<domain>` for Production and redeploy (it is read at build time).

To move to Fly.io later: run `fly launch` in the project folder (it finds the `Dockerfile`), choose `ams` or `fra` as the primary region, `fly secrets set ALLOWED_ORIGINS=... TRUST_PROXY=1`, `fly deploy`, then point `VITE_ROOM_SERVER_URL` at the new address. No code changes are needed. To try it locally: `npm run server` (port 3000), then build with `VITE_ROOM_SERVER_URL=http://localhost:3000`, run `npx vite preview` and open `http://localhost:4173` (`npm run dev` always uses its own built-in LAN room instead).

## Defence mode

Pick **Defence** from the mode dialog when starting a new game. Waves of zombies march on the outpost in the middle of the map; if it falls, the run is over. Kills pay money (yours alone), and you spend it on barricades, machine-gun turrets, rocket turrets, explosive barrels and floor traps (spikes and mines), anywhere on the map within reach of your character (desktop: `X` enters build mode and `Z` returns to guns, `1`-`6` pick a building, `V` sells; phone: the Build button and a drag-to-place tray). Turrets overheat and need to cool, buildings show damage as cracks and smoke (no health bars), and the base cannot be repaired. All numbers live in `shared/config/defence.ts`. Defence is single-player for now; LAN co-op for it is the next step (design in `docs/protocol.md`).

## Developer URL flags

Only in `npm run dev`: add `?debug` to the address (for example `http://localhost:5173/?debug`) to show the performance overlay (FPS, draw calls, entity and pool counts) while playing; without it the game screen is clean. Add `?money` to the address (for example `http://localhost:5173/?money`) and every player always has plenty of money, so Defence building can be tested freely. `?hurt` starts a new Defence run with the base and structures damaged, to check the cracks and smoke. `?arsenal` unlocks every weapon (open `/play?arsenal` directly) and `?touch` forces the phone controls on a desktop.

## Pages and routes

The app uses React Router. `/` is the main menu, `/play` a local run (it resumes the autosave; the menu's Play button starts fresh), `/room/host` and `/room/join` the online flow (LAN, game server or peer-to-peer), `/rooms` the room list, and `/guide/...` the field guide: `how-to-play` (written for keyboard and mouse or touch, with a switch), `modes`, `weapons` and `enemies`. The guide pictures are drawn as SVG from the same part lists as the 3D models, and the stat bars read the game config, so they stay accurate when tuning changes. The old `/?room=host` address still works and redirects to `/room/host`.

The aim line (desktop only) shows how far the equipped weapon reaches and stops at trees, rocks and barrels. The system cursor is hidden while playing on desktop.

## Layout

- `shared/` pure, deterministic simulation (config, engine, state). No DOM / Three.js.
- `src/game/rendering/` Three.js only. `src/game/session/` fixed-timestep loop (`LocalSession`).
- `src/features/` React screens and HUD. A screen is a thin component plus `use*` hooks and plain `.ts` rule modules beside it (for example `features/online/`: `OnlineFlow.tsx` switches screens, `useOnlineConnection.ts` holds the state and effects, `roomRules.ts` the pure rules). `src/hooks/` shared hooks. `src/net/` sockets, WebRTC and the game server client (`cloudRooms.ts`, `roomBrowser.ts`). `src/storage/` browser storage. `src/dev/` dev-only overlay.
- ESLint enforces the boundaries: `shared/` may import neither `src/`, `server/`, React, Three.js nor Node, and uses no browser globals; `server/` imports only `shared/`; UI code opens no sockets and no storage; Three.js stays in `src/game/rendering/`.

All art is procedural (primitives and canvas textures), so no third-party assets are used.

## Enemies

- **Shambler** (walker): slow baseline horde, 3 HP, 100 points.
- **Sprinter** (runner): fast, 2 HP, 200 points. Phases in 15 s into a run and ramps up to 40% of spawns over the next 2 minutes. Red head and torso so it reads apart from walkers. Stats in `ENEMIES` in `shared/config/game.ts`.
- **Flicker** (teleporter): thin, pale violet, 2 HP, 300 points. Every 4-6 s, if you are more than 8 m away, it freezes and strobes for 0.6 s (the warning), then vanishes and reappears 3.5-6 m from you. Tuning in `ENEMIES.flicker.blink`. Phases in 60 s into a run, up to 10% of spawns over the next 2.5 minutes.
- **Lobber** (ranged): olive body with a glowing green sac, 3 HP, 400 points, weak in melee. Closes to 12 m, backs off if you get within 6 m, then winds up for 0.5 s (arms overhead) and throws a slow green projectile (9 m/s, 14 damage) aimed where you stand at release, so sidestepping dodges it. Tuning in `ENEMIES.lobber.ranged`. Phases in 90 s into a run, up to 8% of spawns.
- **Crateback** (heavy): huge, slow, 16 HP, hits for 30, shrugs off knockback (`knockbackFactor`), 600 points. Dark head over a crate-brown torso, 1.7x size and wider. Phases in 40 s into a run and ramps up to 8% of spawns over the next 3 minutes (`SPAWN.heavy*`). `T` (dev) mixes some into the stress spawns.

## Explosive barrels

Ten red drums with a yellow band stand around the arena (never within 9 m of your start). They are solid (you and enemies walk around them) and they stop bullets. Each takes 3 hits, strobes white/orange once lit, then explodes: enemies within 6 m take up to 12 damage and are thrown back, and **you** take up to 35 damage and get shoved, both falling off with distance. Other barrels in range are set off a moment later, staggered by distance, so a cluster goes off as a chain. Enemies killed by a blast score normally. A new barrel appears every 18 s while the map is below ten. The blast leaves a fireball, a shockwave, embers, a lasting scorch mark (24 kept) and camera shake that fades with distance. Tuning: `BARRELS` in `shared/config/game.ts`; visuals: `EXPLOSION` and `SHAKE` in `shared/config/render.ts`.

## Loot drops

Dead zombies sometimes drop loot (`LOOT` in `shared/config/game.ts`): health, ammo for an unlocked gun, and in Defence cash and **free placements** (barricades, barrels, turrets) that are spent before money. Drops drift to you and are collected automatically, with a floating text such as `+12 SHOTGUN AMMO`. Tougher enemies drop more; harder difficulties drop less often but are worth more (`dropRate`, `lootValue` in `shared/config/difficulty.ts`).

## Health boxes

White crates with a red cross spawn at random reachable spots (not inside obstacles) while you are below 85% HP, so they are never wasted. Walk over one to heal 25 HP; a box only gets picked up when you are hurt. Each box vanishes after 15 s (it blinks for the last 4 s), at most 3 exist at once, and the gap between spawn checks shrinks from about 22 s to 10 s over the first 5 minutes as the horde gets harder. All tuning is in `PICKUPS` in `shared/config/game.ts`; the timing rule is `pickupInterval` in `shared/engine/pickups.ts`.

## Weapons

| Slot | Weapon | Unlock | Weight | Recoil push | Notes |
|---|---|---|---|---|---|
| 1 | Pistol | start | 0.8 kg | 0.04 m | infinite ammo |
| 2 | Shotgun | combo x2 | 3.6 kg | 0.50 m | 8 pellets, heavy knockback |
| 3 | SMG | combo x3 | 2.6 kg | 0.05 m | fast, slight spread (not in the original arsenal list; added at Barak's request) |
| 4 | Minigun | combo x4 | 11 kg | 0.07 m | very fast, spinning barrels, noticeably slows you |

**Weight** slows walking while the gun is held (3% of speed per kg, never below 50%). **Recoil push** is the distance you are shoved backward by each trigger pull; fast guns add it up, so the minigun slowly shoves you back while firing. Both live on each weapon in `shared/config/game.ts` (`weight`, `recoilPush`), with the shared tuning in `PLAYER`.

Each weapon has its own held model. Bullets leave the barrel: the simulation spawns every shot at the weapon's muzzle (`WEAPONS[id].muzzle` in `shared/config/game.ts`) and aims from there at the target, and the renderer builds each gun model so its tip sits on that point.

## Weapon bar

**Desktop:** a row of display-only gun cards, each with a 2D side-view image of the gun (drawn from the same part list as the held 3D model, `src/game/rendering/weaponParts.ts`), its slot key and ammo. Locked guns show as a dark silhouette. Keys `1`-`4` switch.

**Touch:** to save screen space the bar is a single small chip showing only the gun in your hand, with dots for the unlocked slots. **Swipe it left or right** to change guns, or **tap it** to go to the next one. Its invisible touch area is larger than the chip, so swipes are easy to land.
