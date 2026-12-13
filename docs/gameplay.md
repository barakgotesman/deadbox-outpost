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

## Status

The shared simulation supports multiple players (`GameState.players`, per-player inputs, scoring and difficulty scaling). The protocol (`shared/protocol`, documented in `docs/protocol.md`) and the Node host server (`server/`: room, lobby, authoritative loop, snapshots) are built and tested. The browser connection, the Open room and Join room screens, the lobby UI, the scoreboard and the spectator view are not built yet.
