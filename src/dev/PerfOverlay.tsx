import { useEffect, useState, type RefObject } from 'react';
import type { GameRenderer, RenderStats } from '../game/rendering/GameRenderer';
import type { LocalSession, SessionDebug } from '../game/session/LocalSession';

/** Props for {@link PerfOverlay}. */
interface PerfOverlayProps {
  sessionRef: RefObject<LocalSession | null>;
  rendererRef: RefObject<GameRenderer | null>;
}

/**
 * Dev-only readout of FPS, draw calls, triangles and entity counts. Rendered only when
 * `import.meta.env.DEV` is true (checked by the caller), and polled twice a second.
 * @param props Refs to the live session and renderer.
 */
export function PerfOverlay({ sessionRef, rendererRef }: PerfOverlayProps) {
  const [data, setData] = useState<{ s: SessionDebug; r: RenderStats } | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      const s = sessionRef.current?.getDebug();
      const r = rendererRef.current?.getStats();
      if (s && r) setData({ s, r });
    }, 500);
    return () => window.clearInterval(id);
  }, [sessionRef, rendererRef]);

  if (!data) return null;
  return (
    <pre className="pointer-events-none absolute bottom-2 left-2 rounded bg-black/60 p-2 font-mono text-xs text-lime-300">
      {`FPS        ${data.s.fps.toFixed(0)}
draw calls ${data.r.drawCalls}
triangles  ${data.r.triangles}
zombies    ${data.s.zombies}
decals     ${data.r.decals}
stress     T`}
    </pre>
  );
}
