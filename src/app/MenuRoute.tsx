import { useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { StartScreen } from '../features/menu/StartScreen';
import { clearRun, loadRun, type SavedRun } from '../storage/runSave';

/**
 * The main menu route. Reads the saved run each time the menu opens, so Continue appears right after
 * quitting a game. The host launcher still opens `/?room=host`; that is sent on to the Open room screen.
 */
export function MenuRoute() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [save, setSave] = useState<SavedRun | null>(() => loadRun());
  if (params.get('room') === 'host') return <Navigate to="/room/host" replace />;
  return (
    <StartScreen
      save={save}
      onPlay={(mode, difficulty) => {
        // Starting over replaces the saved run.
        clearRun();
        setSave(null);
        navigate('/play', { state: { fresh: true, mode, difficulty } });
      }}
      onContinue={() => navigate('/play')}
      onOpenRoom={(mode, difficulty, roomKind) => navigate('/room/host', { state: { mode, difficulty, roomKind } })}
      onJoinRoom={() => navigate('/room/join')}
      onBrowseRooms={() => navigate('/rooms')}
      onGuide={() => navigate('/guide/how-to-play')}
    />
  );
}
