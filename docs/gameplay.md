# Gameplay rules

## LAN co-op (confirmed by Barak)

Up to **4 players** on one local network. One player hosts; the host decides when the match starts from the lobby.

| Rule | Decision |
|---|---|
| Score | **Individual.** Each player has their own score, kills, combo and multiplier. A team total may be shown as well. |
| Kill credit | Whoever last damaged the enemy. A barrel blast credits whoever shot the barrel. |
| Combo and unlocks | **Per player.** Combos, multipliers and weapon unlocks (and the ammo that goes with them) are not shared. |
| Friendly fire | **Off.** Bullets pass through teammates, and a barrel blast only hurts the player who shot the barrel (and enemies). |
| Dying | A downed player **spectates** until every player is down; then the match ends. |
| Disconnect | The match continues. The player is removed (downed, `connected = false`) and cannot rejoin that match. |
| Difficulty | The enemy population target grows by 60% per extra connected player, and the population cap by 20 per extra player. |
| Host | The host plays through the same client path as everyone else. |

Single-player is the same simulation with one player. Saving and Continue apply to single-player only.

## Co-op revive (confirmed by Barak)

- A connected player who reaches 0 HP while teammates are still up is **downed**: they stay on the field curled up, and zombies ignore them.
- A living teammate standing within the revive zone (`REVIVE.radius`) for `REVIVE.durationSec` (3 s) stands them back up with 70% HP. There is no button; walking into the zone is the action. Progress drains when the teammate leaves.
- Each player gets **one** revive per run (`REVIVE.perPlayer`). Going down again, or bleeding out, is final.
- A downed player bleeds out slowly (`REVIVE.bleedOutSec`, paused while being revived). Bleeding out forfeits the second chance.
- **Camera and tags (from playtest feedback):** while downed, the camera stays on your own body; it only follows a teammate once you are out for good. A slim "Down" tag shows the bleed-out seconds (or "Reviving" with a bar); the big banner is gone.
- **Edge markers:** a teammate who is out of view gets a round icon on the border of the screen, pointing at them, with the distance in metres. A downed teammate's icon is an orange pulsing "+", so you can see who needs a revive and how far away they are.
- **Revive zone marker (from playtest feedback):** a downed player lies on a dark pad with a thick ring the size of the real zone (`REVIVE.radius`), so it stands out on grass. The ring is amber while they wait, turns **red and pulses faster** when under a quarter of the bleed-out time is left, and turns **green** while a teammate is reviving them, with a bright disc that fills as the revive progresses.
- Single-player is unchanged: 0 HP ends the run. The run still ends as soon as nobody is standing.

## Quick pings (co-op, from playtest feedback)

A player can drop a short-lived marker for their teammates. Pings do nothing in single-player.

| Rule | Decision |
|---|---|
| Kinds | **Look here** (default), **Danger**, **Help** (the default for a downed player). |
| Life | 6 s, fading in the last second. One ping per player at a time: a new one replaces the old. |
| Limit | 0.8 s between a player's pings (`PING.cooldownSec`). The host clamps the point to the arena. A player who is down can ping; one who is out for good cannot. |
| Desktop | **Q** or the **middle mouse button**: a quick tap pings the spot under the cursor; hold it for a quarter of a second and a three-choice wheel opens at the cursor (move toward a choice and release; release near the centre to cancel). Firing is blocked while the wheel is open. |
| Touch | A **Ping** button above the aim label: press it, optionally pick a kind, then tap the map (it cancels itself after 4 s). |
| Display | A pulsing ring and icon at the spot, or the same icon on the screen border pointing at it when it is out of view. A teammate's ping also plays a short blip and buzzes a phone. |

It is carried by the `ping` field of the `input` message and the `ping` event (protocol v6); it changes no game state except the sender's cooldown. Rules are in `shared/engine/pings.ts`, tuning in `shared/config/ping.ts`.

## Away players and reconnecting (LAN)

- A player who sends no input for `NET.awayAfterMs` (1.5 s, e.g. the window is minimized) is **away**: their held keys are released, they stand still, and everyone else sees "<name / The host> is not here... please wait". The match keeps running; it is not paused (pause vs. continue is still an open product decision).
- If a connection drops mid-match, the host keeps that player's slot for `NET.reconnectGraceMs` (30 s). The browser retries automatically with a session token (backoff 0.5 s up to 3 s, for 25 s) and shows "Connection lost... trying to reconnect". If it succeeds the player is back in the same slot.

### Connection feedback (online matches)

All of this is client-side, built from the lobby and snapshot messages already in the protocol (logic in `src/game/session/netStatus.ts`, UI in `src/features/hud/ConnectionStatus.tsx`).

- **Signal badge** next to the pause button (and in the lobby): three bars and the round-trip time. Good under 80 ms, fair under 180 ms, poor above. When the link breaks it pulses and says Offline, Reconnecting or No signal in words.
- **Own link problem** blocks the view with a popup and a countdown: browser offline (`navigator.onLine`), reconnecting ("giving up in N s"), or connected but hearing nothing from the host for `NET.stallAfterMs` ("nothing heard for N s").
- **Host away** (tab hidden, or dropped): blocking "Waiting for the host (N s)" popup. The match keeps running and their character stands still.
- **Another teammate away**: a slim banner with the seconds, so the rest can keep playing. A dropped teammate also shows how long their seat is held.
- **Scoreboard** tags a teammate `away` or `lost`.
- **Notes** at the top centre: "X joined", "X lost connection", "X is back" (only after 3 s away), "X left".
- **Host closing the tab**: a browser-hosted room ends for everyone, so the host's tab asks for confirmation before closing or reloading.
- **Disconnected screen** says why: the host left, the room closed, your seat was given away, or the connection was lost (guests get "Try to rejoin" for a plain drop).
- When the grace ends, a guest is downed for good; if the host's grace ends, the room closes for everyone. A polite leave still removes the player immediately.
- A client that hears nothing from the host for 2 s shows "The host is not responding... please wait".

## Status

The shared simulation supports multiple players (`GameState.players`, per-player inputs, scoring and difficulty scaling). The protocol (`shared/protocol`, documented in `docs/protocol.md`) and the Node host server (`server/`: room, lobby, authoritative loop, snapshots) are built and tested. The browser side is built too: the connection (`src/net`), a remote session that renders host snapshots (about one snapshot behind, interpolated), the Open room and Join room screens, the lobby, the scoreboard, the spectator view and per-player results. Reconnecting after a drop is built too (see "Away players and reconnecting" above). Not done yet: client-side prediction (not needed on a LAN so far) and a test on two physical devices over Wi-Fi.

## The map border (built at Barak's request)

The playable area is still the same square (`ARENA_HALF_SIZE`, 40 m from the centre), but its edge is now a natural rock face instead of four straight walls.

- **Rock outcrops** (`MAP.outcrops`, `ARENA.outcrops`): a row of rock masses along each edge, each with its own size and a different reach into the arena (0.4 to 4.6 m), plus a large one in each corner (reach 5.5 m) so the corners are rounded. They are **collision circles**, part of `OBSTACLES`: they block players, enemies, shots and enemy projectiles, structures cannot be placed on them, and barrels and health boxes never appear on them. They are generated from a separate seeded stream, so the scattered trees and rocks keep their layout apart from avoiding the outcrops.
- **Spawns** skip any point within `SPAWN.obstacleClearance` (1 m) of an obstacle, so nobody appears inside the rock.
- Behind the outcrops is a visual-only ridge (three rows of boulders with a rising and falling skyline), then a forest that stretches `MAP.forestDepth` (40 m) beyond the edge. None of that has collision; the clamp at the edge keeps everyone inside the square.
- Terrain visuals (all in `src/game/rendering/world*.ts`): colour patches on the grass, pebbly dirt and gravel, soft shade under trees and rocks, drifting cloud shadows, mossy rocks, pine, broadleaf and autumn trees, tufts of grass, plants that sway in the wind, and a few pollen and leaf motes in the air.

## Defence mode (confirmed by Barak; built for single-player and online)

A second mode: hold a fortified survival outpost (the base) in the middle of the map against numbered waves. All numbers are in `shared/config/defence.ts`.

| Rule | Decision |
|---|---|
| Losing | The base is destroyed. Players dying does **not** end the run. |
| Waves | Numbered waves with a build break between them (30 s before wave 1, 25 s after), skippable with "Start now". Each wave is bigger, and tougher kinds phase in by wave number. Clearing a wave pays every player a bonus and heals structures a little (and the base 10%). |
| Dying | A dead player respawns at the base after 8 s with full health and keeps their money. Co-op revive is not used. |
| Money | **Per player**, from kills (bounty per enemy kind) and wave bonuses. Separate from score. |
| Buildings | Barricade (low, blocks enemies, not shots), machine-gun turret, rocket turret, and an explosive barrel (an ordinary shootable barrel, max 20 bought). Placed on a grid **anywhere on the map** within 12 m of the builder. Free placements from loot are spent before money. Keys: `X` build mode, `Z` guns, `1`-`6` choose, `V` sell, `R` repair. Sell refunds 60% (owner only). Repair costs money per hit point (anyone, structures only). **The base cannot be repaired.** |
| Floor traps | **Spikes** and **mines**, kept in `state.traps` (not solid, never attacked by enemies, walked over by everyone). Placed on the same grid, in lines. **Spikes** ($20) hurt every enemy on the plate for 7 damage per second and slow it to 55% speed; the plate wears out as it works (90 durability, repairable, sold for 60%). A **mine** ($45) arms after 1.2 s, then goes off when an enemy comes within 1.2 m: a 3.4 m blast for up to 10 damage that falls off with distance; it is used up. Players are never hurt. Trap kills pay the owner the bounty but give **no score, combo, unlock or ammo** (like turret kills). Up to 60 traps. Values: `TRAPS` in `shared/config/defence.ts`. |
| Shooting over barricades | Friendly structures never block bullets or the aim line: the player and turrets shoot over barricades. Enemies cannot pass them and chew through them. |
| Turrets | Target the nearest enemy in range. They **overheat**: a machine gun fires about 25 shots, a rocket turret 3 rockets, then each locks up and steams until cooled. |
| Turret kills | Pay the owner the bounty and count as a kill, but give **no score, combo, multiplier, unlock or ammo**: those stay rewards for the player's own shooting. |
| Enemies | March on the base, or chase a player within 8 m; they attack whatever solid thing touches them (barricade, turret, base, player). |
| Damage | Shown on the buildings (soot, cracks, smoke, flames), never as health bars. The base alone also has a gauge in the HUD. |

## High scores (built at Barak's request; single-player only)

A finished single-player run goes on a local board and the game-over screen shows its place with the board beside it.

| Rule | Decision |
|---|---|
| Boards | One per **mode and difficulty** (8 in all), so scores of different levels never compete. This sidesteps the open question of a score bonus for harder levels. |
| Ranking | Classic: score. Defence: wave reached, then score. An exact tie keeps the older run ahead. |
| Size | Top 10 per board (`RECORDS.maxEntries`). A run below place 10 is dropped and the screen says "Not in the top 10". |
| What counts | A run that ends (death, or the base falls). Quitting to the menu is not recorded. A run scoring 0 is not recorded. A saved run that is continued counts once, when it ends. |
| Online | **Not recorded.** Difficulty scales with the player count, so a co-op score is not comparable to a solo one. Co-op keeps its per-player results table. |
| Name | The saved profile name (`Player` if none). |
| Storage | `localStorage` key `deadbox-outpost.records`, validated with Zod and versioned. Corrupt, tampered or outdated data reads as empty. It is a local, editable file, not a competitive leaderboard. |

The menu's New game dialog shows the best run for the chosen mode and difficulty. Ranking is in `shared/engine/records.ts`, storage in `src/storage/highScores.ts`. Not built yet: a Records screen in the menu, and richer run statistics (best combo, kills by enemy kind, accuracy), which need new fields in the simulation state and, online, a protocol change.

## Loot (both modes; cash and building stock are Defence only)

Every dead zombie (including turret kills) rolls `LOOT.chance[kind] * difficulty.dropRate` from the seeded RNG; heavies drop most. A drop is health, ammo (for an unlocked gun, `ammoFraction` of its max), cash, or free building placements, picked by `LOOT.weights`. Value scales with `difficulty.lootValue`. Drops last 20 s, at most 24 lie around (oldest recycled), they drift towards a player who can use them (health is ignored at full HP) and are collected on touch, emitting a `loot` event that shows floating text. Difficulty: Beginner drops 1.3x as often but worth 0.8x; Nightmare 0.55x as often but worth 1.7x. All values are first guesses.

## Difficulty levels (built at Barak's request, values are first guesses)

Four levels, **Beginner, Intermediate, Expert, Nightmare**, chosen in the menu after the mode. They are a table of multipliers in `shared/config/difficulty.ts` applied on top of the base tuning; **Intermediate is exactly the base tuning**, so it is the default and plays as the game did before levels existed. The level is stored in `GameState.difficulty`, fixed for the run, and saved with it (older saves load as Intermediate).

| Factor | Beginner | Intermediate | Expert | Nightmare | Applies to |
|---|---|---|---|---|---|
| Enemy hit points | x0.67 | x1 | x1.34 | x1.67 | both modes (rounded, at least 1) |
| Enemy speed | x0.85 | x1 | x1.1 | x1.2 | both modes |
| Enemy damage | x0.6 | x1 | x1.3 | x1.6 | both modes: players, structures, the base, projectiles |
| Crowd size | x0.7 | x1 | x1.3 | x1.7 | Classic population target; Defence wave size |
| Special kinds start | x1.6 | x1 | x0.7 | x0.4 | Classic: time before runners, heavies, flickers and lobbers appear |
| Special kinds first wave | +2 | 0 | -1 | -2 | Defence: wave shift (never before wave 1) |
| Money | x1.3 | x1 | x0.85 | x0.7 | Defence: starting money, kill bounties, wave bonuses |
| Build break | x1.3 | x1 | x0.85 | x0.6 | Defence: break before each wave |
| House hit points | x1.5 | x1 | x0.8 | x0.65 | Defence |

- Score values, combo rules, weapon stats and unlock thresholds are **not** changed by the level, so scores from different levels are not directly comparable. Whether harder levels should pay a score bonus is an open question.
- The population cap (250 in Classic, 90 alive in Defence) is not scaled, because it protects the renderer's crowd capacity. On Nightmare the cap is reached sooner.
- **Online, the host picks the level.** Since protocol v4 `start.difficulty` (and `start.mode`) travel with the host's start request and are sent back in the lobby and every snapshot; if the host sends none, the room keeps its last choice, so "play again" repeats the match.
- **Nightmare is played at night** (`DifficultyDef.night`): moonlight instead of sun, a dark blue background, no cloud shadows, and a warm torch light that follows the player (`LIGHTING` and `TORCH` in `shared/config/render.ts`). It is only lighting; it changes no rules. Night is dim but not black, so the horde stays readable.
- Each map is meant to offer all four levels; there is one map today.

### Co-op rules for Defence (built, protocol v4)

Structures are shared; money is per player; anyone can repair anyone's structure, only the owner can sell; the wave size scales per extra player (as in Classic); the host chooses the mode in the lobby. The messages are described under "Defence over the network" in `docs/protocol.md`.
