import { useNavigate } from 'react-router';
import { BrowseRooms } from '../features/browse/BrowseRooms';

/**
 * The `/rooms` route: the room list. Joining goes to the join screen with the code filled in; hosting
 * goes to the Open room screen (the host picks mode and difficulty in the lobby).
 */
export function BrowseRoute() {
  const navigate = useNavigate();
  return <BrowseRooms onJoin={(path) => navigate(path)} onHost={() => navigate('/room/host')} onBack={() => navigate('/')} />;
}
