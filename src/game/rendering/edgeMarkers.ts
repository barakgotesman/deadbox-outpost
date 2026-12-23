import { PLAYER_COLORS } from '../../../shared/config/render';
import { edgePosition } from './edgePosition';

/** A teammate to point at. */
export interface MarkerTarget {
  id: number;
  /** Screen position of the teammate (px). */
  sx: number;
  sy: number;
  /** True while they are down and waiting to be revived. */
  downed: boolean;
  /** Distance from the player (m). */
  distance: number;
}

/** DOM parts of one marker. */
interface Marker {
  root: HTMLDivElement;
  badge: HTMLDivElement;
  arrow: HTMLDivElement;
  label: HTMLDivElement;
}

/**
 * Icons on the border of the screen that point at teammates who are out of view, so nobody gets lost in a co-op
 * match. A teammate who is down gets an orange pulsing cross instead of their initial, so you can see who needs
 * a revive and how far away they are.
 */
export class EdgeMarkers {
  private readonly markers = new Map<number, Marker>();

  /**
   * @param layer Overlay element the markers are added to.
   */
  constructor(private readonly layer: HTMLElement) {}

  /**
   * Shows, moves or hides the markers.
   * @param targets Teammates (everyone except the local player) who are up or down.
   * @param width View width (px).
   * @param height View height (px).
   * @param names Display name per player id.
   */
  update(targets: readonly MarkerTarget[], width: number, height: number, names: ReadonlyMap<number, string>): void {
    const seen = new Set<number>();
    for (const t of targets) {
      seen.add(t.id);
      const pos = edgePosition(t.sx, t.sy, width, height);
      const marker = this.markers.get(t.id) ?? this.create(t.id);
      marker.root.style.display = pos ? 'block' : 'none';
      if (!pos) continue;
      marker.root.style.transform = `translate(${Math.round(pos.x)}px, ${Math.round(pos.y)}px)`;
      marker.arrow.style.transform = `rotate(${pos.angle}rad)`;
      const initial = (names.get(t.id) ?? `P${t.id + 1}`).slice(0, 1).toUpperCase();
      const text = t.downed ? '+' : initial;
      if (marker.badge.textContent !== text) marker.badge.textContent = text;
      this.styleBadge(marker, t.id, t.downed);
      marker.label.textContent = `${Math.round(t.distance)}m`;
    }
    // Hide markers of players who left or are gone for good.
    for (const [id, marker] of this.markers) if (!seen.has(id)) marker.root.style.display = 'none';
  }

  /**
   * Applies the look of an up or a downed teammate.
   * @param marker Marker to style.
   * @param id Player id (picks the colour).
   * @param downed True for the downed look.
   */
  private styleBadge(marker: Marker, id: number, downed: boolean): void {
    const color = PLAYER_COLORS[id % PLAYER_COLORS.length].css;
    marker.badge.className = downed ? 'edge-marker-downed' : '';
    marker.badge.style.background = downed ? '#fb923c' : '#161a14';
    marker.badge.style.color = downed ? '#161a14' : color;
    marker.badge.style.borderColor = downed ? '#000' : color;
    marker.arrow.style.borderLeftColor = downed ? '#fb923c' : color;
  }

  /**
   * Builds the DOM for one marker: a round badge, an arrow around it toward the target, and the distance.
   * @param id Player id.
   */
  private create(id: number): Marker {
    const root = document.createElement('div');
    root.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;pointer-events:none;display:none;';
    const badge = document.createElement('div');
    badge.style.cssText =
      'position:absolute;left:-14px;top:-14px;width:28px;height:28px;box-sizing:border-box;border:3px solid;border-radius:50%;' +
      'font:900 14px/22px ui-monospace,monospace;text-align:center;box-shadow:0 2px 0 rgba(0,0,0,.6);';
    // The arrow is a triangle on a wrapper that turns about the badge's centre.
    const arrow = document.createElement('div');
    arrow.style.cssText =
      'position:absolute;left:0;top:0;width:0;height:0;margin:-6px 0 0 21px;' +
      'border-top:6px solid transparent;border-bottom:6px solid transparent;border-left:9px solid;transform-origin:-21px 6px;';
    const label = document.createElement('div');
    label.style.cssText =
      'position:absolute;left:-30px;top:16px;width:60px;text-align:center;font:700 11px ui-monospace,monospace;color:#fff;text-shadow:0 1px 0 #000;';
    root.append(badge, arrow, label);
    this.layer.appendChild(root);
    const marker = { root, badge, arrow, label };
    this.markers.set(id, marker);
    return marker;
  }

  /** Removes every marker from the DOM. */
  dispose(): void {
    for (const marker of this.markers.values()) marker.root.remove();
    this.markers.clear();
  }
}
