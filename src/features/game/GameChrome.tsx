import type { NetHud } from '../../game/session/types';
import { canFullscreen } from '../../utils/fullscreen';
import { MuteButton } from '../audio/SoundControls';
import { ConnectionBadge } from '../hud/ConnectionStatus';

/** Look shared by the small square buttons over the game. */
const CHROME_BUTTON =
  'cursor-pointer border-[3px] border-black bg-ink-900/85 px-3 py-0.5 font-display text-sm text-bone shadow-crate hover:border-hazard hover:text-hazard active:translate-y-0.5';

/** Props for {@link GameChrome}. */
interface GameChromeProps {
  /** The player's link to the host in an online match, or null (local game, or no snapshot yet). */
  net: NetHud | null;
  onPause: () => void;
  onToggleFullscreen: () => void;
}

/**
 * The top-left button cluster over the game: menu, sound, signal badge (online) and fullscreen.
 * @param props Link state and the button handlers.
 */
export function GameChrome({ net, onPause, onToggleFullscreen }: GameChromeProps) {
  return (
    <div className="absolute left-3 top-3 z-20 flex gap-2">
      <button aria-label="Menu" onClick={onPause} className={CHROME_BUTTON}>
        II
      </button>
      <MuteButton />
      {net && <ConnectionBadge net={net} />}
      {canFullscreen() && (
        <button aria-label="Toggle fullscreen" onClick={onToggleFullscreen} className={CHROME_BUTTON}>
          [ ]
        </button>
      )}
    </div>
  );
}

/**
 * The "B Build" button that enters Defence build mode with the mouse.
 * @param props Click handler.
 */
export function BuildButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="absolute bottom-4 left-4 z-20 cursor-pointer border-[3px] border-black bg-ink-900/90 px-3 py-2 font-display text-sm uppercase tracking-wide text-bone shadow-crate hover:border-hazard hover:text-hazard active:translate-y-0.5"
    >
      <span className="mr-2 border-2 border-black bg-ink-700 px-1 text-xs text-hazard">B</span>Build
    </button>
  );
}
