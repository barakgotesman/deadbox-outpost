/** Props for {@link PauseMenu}. */
interface PauseMenuProps {
  onResume: () => void;
  onQuit: () => void;
}

/**
 * Pause overlay. The run has already been saved when this opens, so quitting keeps it resumable.
 * @param props Resume and quit handlers.
 */
export function PauseMenu({ onResume, onQuit }: PauseMenuProps) {
  return (
    <div role="dialog" aria-label="Paused" className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 bg-black/70 text-white">
      <h2 className="text-5xl font-black text-amber-400">PAUSED</h2>
      <p className="text-emerald-100">Your run is saved.</p>
      <div className="mt-2 flex gap-3">
        <button
          autoFocus
          onClick={onResume}
          className="rounded bg-amber-500 px-8 py-2 text-lg font-bold text-black hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-white"
        >
          Resume
        </button>
        <button
          onClick={onQuit}
          className="rounded bg-white/20 px-8 py-2 text-lg font-bold hover:bg-white/30 focus-visible:outline-2 focus-visible:outline-white"
        >
          Save &amp; quit
        </button>
      </div>
    </div>
  );
}
