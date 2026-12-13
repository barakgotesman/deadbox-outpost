import type { WeaponId } from '../../../shared/config/game';
import { WEAPON_PARTS } from '../../game/rendering/weaponParts';

/** Visible area of every icon, in gun-local meters (z along the barrel, y up). Shared so guns keep their relative size. */
const VIEW = { x: -0.28, y: -0.46, w: 1.6, h: 0.72 } as const;

/**
 * Converts a hex colour number to a CSS colour.
 * @param c Colour as 0xRRGGBB.
 */
function css(c: number): string {
  return `#${c.toString(16).padStart(6, '0')}`;
}

/** Props for {@link GunIcon}. */
interface GunIconProps {
  weapon: WeaponId;
  /** Draw as a dark silhouette (locked weapons). */
  silhouette?: boolean;
  className?: string;
}

/**
 * Side-view 2D image of a gun, drawn from the same part list as the 3D held model so the card
 * always matches the weapon in the player's hands. Barrel points right.
 * @param props Weapon and styling.
 */
export function GunIcon({ weapon, silhouette = false, className }: GunIconProps) {
  // Looking from the character's left side, parts nearer the viewer have smaller x: draw far (large x) first.
  const parts = [...WEAPON_PARTS[weapon]].sort((a, b) => b.pos[0] - a.pos[0]);
  return (
    <svg
      viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`}
      className={className}
      aria-hidden="true"
      preserveAspectRatio="xMidYMid meet"
    >
      {parts.map((p, i) => (
        <rect
          key={i}
          // Side view: model +Z (barrel) maps to screen right, model +Y (up) maps to screen up.
          x={p.pos[2] - p.size[2] / 2}
          y={-(p.pos[1] + p.size[1] / 2)}
          width={p.size[2]}
          height={p.size[1]}
          fill={silhouette ? '#0b0b0e' : css(p.color)}
          stroke={silhouette ? 'none' : 'rgba(0,0,0,0.55)'}
          strokeWidth={0.018}
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}
