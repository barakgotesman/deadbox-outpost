import { useEffect, useRef, useState } from 'react';
import { GameRenderer } from '../../game/rendering/GameRenderer';
import type { DemoId } from '../../game/session/demoScenarios';
import { DemoSession } from '../../game/session/DemoSession';

/** Props for {@link DemoClip}. */
interface DemoClipProps {
  /** Which staged scene to play. */
  id: DemoId;
  /** What the clip shows, in words (read by screen readers, and shown under the clip). */
  caption: string;
}

/**
 * Whether the visitor asked their system for less motion.
 * @returns True if animations should not start by themselves.
 */
function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/**
 * A short looping demo of an enemy or a building, played by the real game rules and the real renderer.
 * It runs only while it is on screen (and not paused), so a page full of clips costs one or two WebGL
 * scenes at a time, and with reduced motion it waits for the Play button. Without WebGL it explains itself.
 * @param props Clip id and caption.
 */
export function DemoClip({ id, caption }: DemoClipProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(prefersReducedMotion);
  const [failed, setFailed] = useState(false);

  // Track whether the clip is on screen.
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.25 });
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  // Run the scene only while it is visible and not paused. Cleanup disposes the GL scene on scroll-away,
  // on pause and on unmount (and on the StrictMode double-invoke), so nothing leaks.
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host || !visible || paused || failed) return;
    const renderer = new GameRenderer();
    try {
      renderer.mount(host);
    } catch {
      // No WebGL (blocked or unsupported): say so instead of showing an empty box.
      renderer.dispose();
      queueMicrotask(() => setFailed(true));
      return;
    }
    renderer.setShakeEnabled(false);
    renderer.setAimGuide(false);
    const session = new DemoSession(renderer, id);
    renderer.setZoomScale(session.zoom);
    session.start();
    return () => {
      session.stop();
      renderer.dispose();
    };
  }, [visible, paused, failed, id]);

  const playing = visible && !paused && !failed;
  return (
    <figure className="m-0">
      <div ref={frameRef} className="relative aspect-[16/7] w-full overflow-hidden border-[3px] border-black bg-ink-800">
        <div ref={canvasHostRef} className="absolute inset-0" aria-hidden="true" />
        {!playing && (
          <div className="absolute inset-0 flex items-center justify-center bg-ink-900/90 px-4 text-center font-stat text-base text-bone-dim">
            {failed ? 'This demo needs WebGL, which is not available in your browser.' : paused ? 'Demo paused' : 'Loading demo...'}
          </div>
        )}
        <span className="pointer-events-none absolute left-2 top-2 border-2 border-black bg-hazard px-2 font-display text-xs uppercase tracking-wide text-ink-950">Live demo</span>
        {!failed && (
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-pressed={paused}
            className="absolute bottom-2 right-2 border-2 border-black bg-ink-900/90 px-3 py-1 font-display text-xs uppercase tracking-wide text-bone hover:text-hazard focus-visible:outline-bone"
          >
            {paused ? 'Play' : 'Pause'}
          </button>
        )}
      </div>
      <figcaption className="mt-1.5 font-stat text-base text-bone-dim">{caption}</figcaption>
    </figure>
  );
}
