import { useNavigate } from 'react-router';
import { OnlineFlow, type OnlineMode } from '../features/online/OnlineFlow';

/** Props for {@link OnlineRoute}. */
interface OnlineRouteProps {
  /** Open a room (host) or join one. */
  mode: OnlineMode;
  /** True while a touch device is held in portrait: the match view is covered by the rotate prompt. */
  blocked: boolean;
}

/**
 * The LAN route (`/room/host` or `/room/join`): the form, lobby and match flow.
 * @param props Mode and rotate-prompt flag.
 */
export function OnlineRoute({ mode, blocked }: OnlineRouteProps) {
  const navigate = useNavigate();
  return <OnlineFlow mode={mode} onExit={() => navigate('/')} paused={blocked} />;
}
