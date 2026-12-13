import { useEffect, useRef, useState } from 'react';
import { GameRenderer } from '../../game/rendering/GameRenderer';
import { AttractSession } from '../../game/session/AttractSession';
import { TitleScene } from './TitleScene';

/**
 * Title-screen backdrop: the real game, played by a bot, rendered by the real renderer. If WebGL is not
 * available it falls back to the drawn {@link TitleScene}, so the menu always has a background.
 */
export function MenuBackdrop() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const renderer = new GameRenderer();
    try {
      renderer.mount(container);
    } catch {
      // No WebGL (blocked or unsupported): show the drawn scene instead of a blank page.
      renderer.dispose();
      queueMicrotask(() => setFailed(true));
      return;
    }
    // The backdrop is atmosphere, not a fight: the camera never shakes.
    renderer.setShakeEnabled(false);
    const session = new AttractSession(renderer);
    session.start();
    // Cleanup runs on unmount and on the StrictMode double-invoke, so no loop or GL context leaks.
    return () => {
      session.stop();
      renderer.dispose();
    };
  }, []);

  if (failed) return <TitleScene />;
  // The canvas is taller than the screen and shifted up, so the bot (the canvas centre) fights in the lower
  // part of the screen, below the menu instead of behind it.
  // The outer box clips the oversized canvas so it can never add scrollable overflow to the menu.
  return (
    <div className="absolute inset-0 overflow-hidden" aria-hidden="true">
      <div ref={containerRef} className="absolute inset-x-0 -top-[14%] h-[165%]" />
    </div>
  );
}
