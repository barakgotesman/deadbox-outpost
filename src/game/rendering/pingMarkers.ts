import { PING_LABEL, type PingKind } from '../../../shared/config/ping';
import { PLAYER_COLORS } from '../../../shared/config/render';
import { edgePosition } from './edgePosition';
import { pingAlpha, ringPulse } from './pingGeometry';

/** Fill colour and glyph of each ping kind's badge. */
const LOOK: Readonly<Record<PingKind, { color: string; glyph: string; text: string }>> = {
  here: { color: '#38bdf8', glyph: '◆', text: '#0b1220' },
  danger: { color: '#ef4444', glyph: '!', text: '#ffffff' },
  help: { color: '#fbbf24', glyph: 'SOS', text: '#1a1206' },
};

/** One marker on screen: its DOM parts and the ping it shows. */
interface ActivePing {
  kind: PingKind;
  x: number;
  z: number;
  /** Render time it was placed; NaN until the next frame stamps it. */
  born: number;
  root: HTMLDivElement;
  ring: HTMLDivElement;
  badge: HTMLDivElement;
  arrow: HTMLDivElement;
}

/**
 * Teammates' pings: a pulsing ring and an icon at the marked spot, or the same icon on the border of the screen
 * (pointing toward the spot) when it is out of view. Each player has at most one; a new ping replaces their old one,
 * and every ping fades out by itself.
 */
export class PingMarkers {
  private readonly pings = new Map<number, ActivePing>();

  /**
   * @param layer Overlay element the markers are added to.
   */
  constructor(private readonly layer: HTMLElement) {}

  /**
   * Shows a ping, replacing that player's previous one.
   * @param player Sender's player id (picks the border colour).
   * @param kind Kind of ping.
   * @param x World x of the marked spot.
   * @param z World z of the marked spot.
   */
  add(player: number, kind: PingKind, x: number, z: number): void {
    this.pings.get(player)?.root.remove();
    const look = LOOK[kind];
    const color = PLAYER_COLORS[player % PLAYER_COLORS.length].css;
    const root = document.createElement('div');
    root.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;pointer-events:none;';
    root.setAttribute('aria-label', PING_LABEL[kind]);
    const ring = document.createElement('div');
    ring.style.cssText = `position:absolute;left:-22px;top:-22px;width:44px;height:44px;box-sizing:border-box;border:3px solid ${color};border-radius:50%;`;
    const badge = document.createElement('div');
    badge.style.cssText =
      `position:absolute;left:-15px;top:-15px;width:30px;height:30px;box-sizing:border-box;border:3px solid ${color};border-radius:50%;` +
      `background:${look.color};color:${look.text};font:900 ${look.glyph.length > 1 ? 9 : 14}px/24px ui-monospace,monospace;text-align:center;` +
      'box-shadow:0 2px 0 rgba(0,0,0,.6);';
    badge.textContent = look.glyph;
    const arrow = document.createElement('div');
    arrow.style.cssText =
      'position:absolute;left:0;top:0;width:0;height:0;margin:-6px 0 0 23px;display:none;' +
      `border-top:6px solid transparent;border-bottom:6px solid transparent;border-left:9px solid ${color};transform-origin:-23px 6px;`;
    root.append(ring, badge, arrow);
    this.layer.appendChild(root);
    this.pings.set(player, { kind, x, z, born: Number.NaN, root, ring, badge, arrow });
  }

  /**
   * Moves, pulses and fades every ping, and removes the ones that have expired.
   * @param time Render time in seconds.
   * @param project Projects a world point to CSS px inside the view.
   * @param width View width (px).
   * @param height View height (px).
   */
  update(time: number, project: (x: number, y: number, z: number) => { sx: number; sy: number }, width: number, height: number): void {
    for (const [id, p] of this.pings) {
      if (Number.isNaN(p.born)) p.born = time;
      const age = time - p.born;
      const alpha = pingAlpha(age);
      if (alpha <= 0) {
        p.root.remove();
        this.pings.delete(id);
        continue;
      }
      const { sx, sy } = project(p.x, 0.3, p.z);
      const edge = edgePosition(sx, sy, width, height);
      p.root.style.opacity = String(alpha);
      if (edge) {
        p.root.style.transform = `translate(${Math.round(edge.x)}px, ${Math.round(edge.y)}px)`;
        p.ring.style.display = 'none';
        p.arrow.style.display = 'block';
        p.arrow.style.transform = `rotate(${edge.angle}rad)`;
      } else {
        const pulse = ringPulse(age);
        p.root.style.transform = `translate(${Math.round(sx)}px, ${Math.round(sy)}px)`;
        p.arrow.style.display = 'none';
        p.ring.style.display = 'block';
        p.ring.style.transform = `scale(${pulse.scale})`;
        p.ring.style.opacity = String(pulse.opacity);
      }
    }
  }

  /** Removes every ping (a new run starts). */
  clear(): void {
    for (const p of this.pings.values()) p.root.remove();
    this.pings.clear();
  }

  /** Removes the elements. */
  dispose(): void {
    this.clear();
  }
}
