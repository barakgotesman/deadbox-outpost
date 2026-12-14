import { useMemo } from 'react';
import { projectBoxes, type FigureView, type PosedBox } from './figure3d';

/** Props for {@link Figure}. */
interface FigureProps {
  boxes: readonly PosedBox[];
  view: FigureView;
  /** Accessible description of what the picture shows. */
  label: string;
  className?: string;
  /** Draw a soft shadow under the figure (characters, not guns). */
  groundShadow?: boolean;
}

/**
 * A little picture of a block-built model, drawn as SVG from the game's own part lists.
 * @param props Boxes, camera, label and styling.
 */
export function Figure({ boxes, view, label, className, groundShadow = false }: FigureProps) {
  const fig = useMemo(() => projectBoxes(boxes, view), [boxes, view]);
  const pad = 0.12;
  const { minX, minY, maxX, maxY } = fig.bounds;
  const w = maxX - minX + pad * 2;
  const h = maxY - minY + pad * 2;
  return (
    <svg viewBox={`${minX - pad} ${minY - pad} ${w} ${h}`} className={className} role="img" aria-label={label} preserveAspectRatio="xMidYMid meet">
      {groundShadow && <ellipse cx={(minX + maxX) / 2} cy={maxY - 0.02} rx={(maxX - minX) * 0.5} ry={(maxX - minX) * 0.12} fill="rgba(0,0,0,0.35)" />}
      {fig.faces.map((f, i) => (
        <polygon
          key={i}
          points={f.points.map((p) => `${p[0].toFixed(3)},${p[1].toFixed(3)}`).join(' ')}
          fill={f.fill}
          stroke="rgba(0,0,0,0.6)"
          strokeWidth={0.014}
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}
