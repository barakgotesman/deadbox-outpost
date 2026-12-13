import { canFullscreen, enterFullscreen } from '../../utils/fullscreen';

/**
 * Full-screen blocker shown while a touch device is held in portrait. The game is paused beneath it.
 * The fullscreen button only appears where the browser supports it; iPhone Safari does not, so it
 * gets an "Add to Home Screen" hint instead.
 */
export function RotatePrompt() {
  const supported = canFullscreen();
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
      {supported ? (
        <button
          onClick={() => void enterFullscreen()}
          className="rounded bg-amber-500 px-6 py-3 text-lg font-bold text-black active:bg-amber-400"
        >
          Go fullscreen
        </button>
      ) : (
        <p className="max-w-xs text-sm text-emerald-100/70">
          For fullscreen on iPhone: tap Share, then &quot;Add to Home Screen&quot;, and open the game from there.
        </p>
      )}
    </div>
  );
}
