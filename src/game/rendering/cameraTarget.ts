import type { GameState, Player } from '../../../shared/state/types';

/**
 * Which player the camera follows. The local player stays in view while up and also while down (waiting for a
 * revive), so the camera never jumps away from your own body. Only a player who is out for good follows the first
 * teammate still standing.
 * @param state Game state.
 * @param localId Id of the player this screen controls.
 * @returns The player to centre the camera on.
 */
export function followTarget(state: GameState, localId: number): Player {
  const local = state.players.find((p) => p.id === localId) ?? state.players[0];
  if (local.hp > 0 || local.downed) return local;
  return state.players.find((p) => p.hp > 0) ?? local;
}
