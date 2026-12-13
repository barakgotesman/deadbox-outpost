/** Screen orientation lock is missing from some TypeScript DOM typings, so describe it here. */
type LockableOrientation = ScreenOrientation & { lock?: (orientation: 'landscape') => Promise<void> };

/**
 * Asks the browser for fullscreen and a landscape lock. Both are best-effort: they need a user
 * gesture and are unsupported on some browsers (notably iOS Safari), so failures are ignored.
 */
async function requestLandscape(): Promise<void> {
  try {
    await document.documentElement.requestFullscreen();
    await (screen.orientation as LockableOrientation).lock?.('landscape');
  } catch {
    // Unsupported or denied: the player can still rotate the phone by hand.
  }
}

/**
 * Full-screen blocker shown while a touch device is held in portrait. The game is paused beneath it.
 */
export function RotatePrompt() {
  return (
    <div
      role="alert"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-black px-8 text-center text-white"
    >
      <svg viewBox="0 0 64 64" className="h-24 w-24 animate-[spin_3s_ease-in-out_infinite] text-amber-400" aria-hidden="true">
        <rect x="20" y="6" width="24" height="52" rx="5" fill="none" stroke="currentColor" strokeWidth="4" />
        <circle cx="32" cy="51" r="2.5" fill="currentColor" />
      </svg>
      <h2 className="text-3xl font-black text-amber-400">Rotate your phone</h2>
      <p className="max-w-xs text-emerald-100">Deadbox Outpost is played in landscape. Turn your phone sideways to continue.</p>
      <button
        onClick={() => void requestLandscape()}
        className="rounded bg-amber-500 px-6 py-3 text-lg font-bold text-black active:bg-amber-400"
      >
        Go fullscreen
      </button>
    </div>
  );
}
