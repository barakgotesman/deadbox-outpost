import type { HudSnapshot } from '../../game/session/LocalSession';

/** Props for {@link GameOver}. */
interface GameOverProps {
  snap: HudSnapshot;
  onRestart: () => void;
  onExit: () => void;
}

/**
 * Game-over overlay with final stats.
 * @param props Snapshot and handlers.
 */
export function GameOver({ snap, onRestart, onExit }: GameOverProps) {
  return (
    <div role="dialog" aria-label="Game over" className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 bg-black/70 text-white">
      <h2 className="text-6xl font-black text-red-500">YOU DIED</h2>
      <p className="font-mono text-2xl">Score {snap.score}</p>
      <p className="text-emerald-100">
        {snap.kills} kills - survived {Math.floor(snap.seconds)}s
      </p>
      <div className="mt-2 flex gap-3">
        <button
          autoFocus
          onClick={onRestart}
          className="rounded bg-amber-500 px-8 py-2 text-lg font-bold text-black hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-white"
        >
          Restart
        </button>
        <button
          onClick={onExit}
          className="rounded bg-white/20 px-8 py-2 text-lg font-bold hover:bg-white/30 focus-visible:outline-2 focus-visible:outline-white"
        >
          Menu
        </button>
      </div>
    </div>
  );
}
