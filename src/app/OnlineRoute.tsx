import { useLocation, useNavigate } from 'react-router';
import { parseDifficulty } from '../../shared/config/difficulty';
import type { GameMode } from '../../shared/state/types';
import { OnlineFlow } from '../features/online/OnlineFlow';
import type { OnlineMode, RoomSetup } from '../features/online/types';

/** Props for {@link OnlineRoute}. */
interface OnlineRouteProps {
  /** Open a room (host) or join one. */
  mode: OnlineMode;
  /** True while a touch device is held in portrait: the match view is covered by the rotate prompt. */
  blocked: boolean;
}

/**
 * Reads the mode and difficulty the setup dialog passed along in the navigation state. The state is
 * untrusted (it can be missing or edited), so every field is checked and falls back to a default.
 * @param state The router's `location.state`.
 * @returns The setup, or undefined when the player came here directly.
 */
function readSetup(state: unknown): RoomSetup | undefined {
  if (typeof state !== 'object' || state === null) return undefined;
  const { mode, difficulty, roomKind } = state as { mode?: unknown; difficulty?: unknown; roomKind?: unknown };
  const gameMode: GameMode = mode === 'defence' ? 'defence' : 'classic';
  const kind = roomKind === 'lan' || roomKind === 'cloud' || roomKind === 'p2p' ? roomKind : undefined;
  return { mode: gameMode, difficulty: parseDifficulty(difficulty), ...(kind ? { roomKind: kind } : {}) };
}

/**
 * The room route (`/room/host` or `/room/join`): the form, lobby and match flow.
 * @param props Mode and rotate-prompt flag.
 */
export function OnlineRoute({ mode, blocked }: OnlineRouteProps) {
  const navigate = useNavigate();
  const location = useLocation();
  return <OnlineFlow mode={mode} onExit={() => navigate('/')} paused={blocked} setup={readSetup(location.state)} />;
}
