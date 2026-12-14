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
- Single-player is unchanged: 0 HP ends the run. The run still ends as soon as nobody is standing.

## Away players and reconnecting (LAN)

- A player who sends no input for `NET.awayAfterMs` (1.5 s, e.g. the window is minimized) is **away**: their held keys are released, they stand still, and everyone else sees "<name / The host> is not here... please wait". The match keeps running; it is not paused (pause vs. continue is still an open product decision).
- If a connection drops mid-match, the host keeps that player's slot for `NET.reconnectGraceMs` (30 s). The browser retries automatically with a session token (backoff 0.5 s up to 3 s, for 25 s) and shows "Connection lost... trying to reconnect". If it succeeds the player is back in the same slot.
- When the grace ends, a guest is downed for good; if the host's grace ends, the room closes for everyone. A polite leave still removes the player immediately.
- A client that hears nothing from the host for 2 s shows "The host is not responding... please wait".

## Status

The shared simulation supports multiple players (`GameState.players`, per-player inputs, scoring and difficulty scaling). The protocol (`shared/protocol`, documented in `docs/protocol.md`) and the Node host server (`server/`: room, lobby, authoritative loop, snapshots) are built and tested. The browser side is built too: the connection (`src/net`), a remote session that renders host snapshots (about one snapshot behind, interpolated), the Open room and Join room screens, the lobby, the scoreboard, the spectator view and per-player results. Not done yet: client-side prediction (not needed on a LAN so far), reconnecting after a drop, and a test on two physical devices over Wi-Fi.

## Defence mode (confirmed by Barak, single-player built)

A second mode: hold a fortified survival outpost (the base) in the middle of the map against numbered waves. All numbers are in `shared/config/defence.ts`.

| Rule | Decision |
|---|---|
| Losing | The base is destroyed. Players dying does **not** end the run. |
| Waves | Numbered waves with a build break between them (30 s before wave 1, 25 s after), skippable with "Start now". Each wave is bigger, and tougher kinds phase in by wave number. Clearing a wave pays every player a bonus and heals structures a little (and the base 10%). |
| Dying | A dead player respawns at the base after 8 s with full health and keeps their money. Co-op revive is not used. |
| Money | **Per player**, from kills (bounty per enemy kind) and wave bonuses. Separate from score. |
| Buildings | Barricade (low, blocks enemies, not shots), machine-gun turret, rocket turret. Placed on a grid within 16 m of the base and 12 m of the builder. Sell refunds 60% (owner only). Repair costs money per hit point (anyone, structures only). **The base cannot be repaired.** |
| Shooting over barricades | Friendly structures never block bullets or the aim line: the player and turrets shoot over barricades. Enemies cannot pass them and chew through them. |
| Turrets | Target the nearest enemy in range. They **overheat**: a machine gun fires about 25 shots, a rocket turret 3 rockets, then each locks up and steams until cooled. |
| Turret kills | Pay the owner the bounty and count as a kill, but give **no score, combo, multiplier, unlock or ammo**: those stay rewards for the player's own shooting. |
| Enemies | March on the base, or chase a player within 8 m; they attack whatever solid thing touches them (barricade, turret, base, player). |
| Damage | Shown on the buildings (soot, cracks, smoke, flames), never as health bars. The base alone also has a gauge in the HUD. |

### Co-op rules planned for Defence (not built yet)

Structures are shared; money is per player; anyone can repair anyone's structure, only the owner can sell; the wave size scales per extra player (as in Classic); the host chooses the mode in the lobby. Protocol sketch in `docs/protocol.md`.
