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
    <div role="dialog" aria-label="Paused" className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 bg-black/20 text-white backdrop-blur-md">
      {/* Text gets its own shadow: the overlay is only lightly tinted, so the blurred scene can be bright. */}
      <h2 className="text-5xl font-black text-amber-400 drop-shadow-[0_3px_6px_rgba(0,0,0,0.8)]">PAUSED</h2>
      <p className="text-emerald-100 drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">Your run is saved.</p>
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
