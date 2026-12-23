import type { ReactNode } from 'react';
import type { Difficulty } from '../../../shared/config/difficulty';
import type { GameMode } from '../../../shared/state/types';
import { Panel } from '../../components/Panel';
import { GameOptionsStep } from './GameOptions';
import { optionsTitle } from './setupCopy';
import { useSetupFlow } from './useSetupFlow';
import { WayToPlayStep } from './WayToPlay';

/** Props for {@link SetupDialog}. */
interface SetupDialogProps {
  /** True when starting a new run will replace a saved one (shown as a warning for solo play). */
  replacesSave: boolean;
  /**
   * Whether this page is served by a LAN host process: true (friends join on the same network),
   * false (a static site: rooms run in the host's browser and are joined by code), null while unknown.
   */
  lan: boolean | null;
  onPlaySolo: (mode: GameMode, difficulty: Difficulty) => void;
  onOpenRoom: (mode: GameMode, difficulty: Difficulty) => void;
  onJoinRoom: () => void;
  onClose: () => void;
}

/**
 * A centred dialog over the menu. Escape closes it; tall content scrolls inside instead of the page.
 * @param props Accessible label, close handler and content.
 */
function MenuDialog({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  return (
    <div
      role="dialog"
      aria-label={label}
      className="absolute inset-0 z-20 flex items-center justify-center bg-black/55 p-3"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
    >
      <Panel title={label} className="slam-in max-h-full w-[min(94vw,40rem)] overflow-y-auto">
        {children}
      </Panel>
    </div>
  );
}

/**
 * The one place a new game is set up, in two steps. First, how to play: alone, host a game, or join one (joining
 * leaves for the code screen at once). Then, for alone and host, the mode and difficulty and one start button.
 * @param props Handlers for each way to start, and what the page can do.
 */
export function SetupDialog({ replacesSave, lan, onPlaySolo, onOpenRoom, onJoinRoom, onClose }: SetupDialogProps) {
  const flow = useSetupFlow({ onPlaySolo, onOpenRoom, onJoinRoom });
  if (flow.kind === null || flow.kind === 'join') {
    return (
      <MenuDialog label="New game" onClose={onClose}>
        <WayToPlayStep onChoose={flow.choose} onClose={onClose} />
      </MenuDialog>
    );
  }
  return (
    <MenuDialog label={optionsTitle(flow.kind)} onClose={onClose}>
      <GameOptionsStep
        kind={flow.kind}
        mode={flow.mode}
        difficulty={flow.difficulty}
        replacesSave={replacesSave}
        lan={lan}
        onMode={flow.setMode}
        onDifficulty={flow.setDifficulty}
        onStart={flow.start}
        onBack={flow.back}
      />
    </MenuDialog>
  );
}
