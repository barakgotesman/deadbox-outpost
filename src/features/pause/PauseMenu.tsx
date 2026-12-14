import { Button } from '../../components/Button';
import { Panel } from '../../components/Panel';
import { SoundControls } from '../audio/SoundControls';

/** Props for {@link PauseMenu}. */
interface PauseMenuProps {
  /** True in a LAN match: the game keeps running behind the menu and nothing is saved. */
  online?: boolean;
  onResume: () => void;
  onQuit: () => void;
}

/**
 * Pause overlay. A local run has already been saved when this opens, so quitting keeps it resumable.
 * In a LAN match it is just a menu: the host cannot be paused, so say so.
 * @param props Resume and quit handlers.
 */
export function PauseMenu({ online = false, onResume, onQuit }: PauseMenuProps) {
  return (
    <div role="dialog" aria-label={online ? 'Menu' : 'Paused'} className="absolute inset-0 z-30 flex items-center justify-center bg-black/45 backdrop-blur-sm">
      <Panel striped title={online ? 'Menu' : 'Paused'} className="slam-in w-[min(92vw,24rem)]">
        <div className="flex flex-col items-center gap-5 px-6 py-6 short:gap-3 short:py-3">
          <p className="text-center font-stat text-lg text-bone">{online ? 'The match keeps running while this is open.' : 'Your run is saved.'}</p>
          <SoundControls />
          <div className="flex flex-wrap justify-center gap-3">
            <Button autoFocus variant="primary" onClick={onResume}>
              Resume
            </Button>
            <Button onClick={onQuit}>{online ? 'Leave match' : 'Save & quit'}</Button>
          </div>
        </div>
      </Panel>
    </div>
  );
}
