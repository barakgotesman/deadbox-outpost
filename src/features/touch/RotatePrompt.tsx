import { Button } from '../../components/Button';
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
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-ink-950 px-8 text-center text-bone"
    >
      <svg viewBox="0 0 64 64" className="h-24 w-24 animate-[spin_3s_ease-in-out_infinite] text-hazard motion-reduce:animate-none" aria-hidden="true">
        <rect x="20" y="6" width="24" height="52" fill="none" stroke="currentColor" strokeWidth="4" />
        <circle cx="32" cy="51" r="2.5" fill="currentColor" />
      </svg>
      <h2 className="font-display text-3xl uppercase text-hazard">Rotate your phone</h2>
      <p className="max-w-xs font-stat text-xl text-bone">Deadbox Outpost is played in landscape. Turn your phone sideways to continue.</p>
      {supported ? (
        <Button variant="primary" onClick={() => void enterFullscreen()}>
          Go fullscreen
        </Button>
      ) : (
        <p className="max-w-xs font-stat text-lg text-bone-dim">
          For fullscreen on iPhone: tap Share, then &quot;Add to Home Screen&quot;, and open the game from there.
        </p>
      )}
    </div>
  );
}
