import { PLAYER_COLORS } from '../../../shared/config/render';

/** What a name tag needs to know about one player this frame. */
export interface TagTarget {
  id: number;
  /** Screen x in CSS pixels (centre of the tag). */
  sx: number;
  /** Screen y in CSS pixels (bottom of the tag). */
  sy: number;
  /** Health fraction 0..1. */
  hp: number;
  /** False while the player is down (the tag is hidden). */
  alive: boolean;
  /** True while down and waiting for a revive: `hp` then holds the bleed-out time left. */
  downed?: boolean;
}

/** One tag's DOM elements. */
interface Tag {
  root: HTMLDivElement;
  name: HTMLDivElement;
  bar: HTMLDivElement;
}

/**
 * Floating name and health bar above each other player, as plain DOM positioned every frame (so
 * React never re-renders at frame rate). The local player has their own label and gets no tag.
 */
export class NameTags {
  private readonly tags = new Map<number, Tag>();

  /**
   * @param layer Overlay element the tags are added to.
   */
  constructor(private readonly layer: HTMLElement) {}

  /**
   * Updates, creates or hides tags.
   * @param targets Players to tag (everyone except the local player).
   * @param names Display name per player id.
   */
  update(targets: readonly TagTarget[], names: ReadonlyMap<number, string>): void {
    const seen = new Set<number>();
    for (const t of targets) {
      seen.add(t.id);
      const tag = this.tags.get(t.id) ?? this.create(t.id);
      tag.root.style.display = t.alive ? 'block' : 'none';
      if (!t.alive) continue;
      const label = names.get(t.id) ?? `Player ${t.id + 1}`;
      if (tag.name.textContent !== label) tag.name.textContent = label;
      tag.root.style.transform = `translate(${t.sx}px, ${t.sy}px) translate(-50%, -100%)`;
      tag.bar.style.width = `${Math.max(0, Math.min(100, Math.round(t.hp * 100)))}%`;
      tag.bar.style.background = t.downed ? '#fb923c' : t.hp > 0.35 ? '#a3e635' : '#ef4444';
    }
    // Hide tags of players no longer listed (they left).
    for (const [id, tag] of this.tags) if (!seen.has(id)) tag.root.style.display = 'none';
  }

  /**
   * Builds the DOM for one tag, coloured like the player's character.
   * @param id Player id.
   */
  private create(id: number): Tag {
    const color = PLAYER_COLORS[id % PLAYER_COLORS.length].css;
    const root = document.createElement('div');
    root.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;text-align:center;font:700 12px ui-monospace,monospace;color:#fff;text-shadow:0 1px 0 #000;white-space:nowrap;';
    const name = document.createElement('div');
    name.style.cssText = `color:${color};`;
    const track = document.createElement('div');
    track.style.cssText = 'margin:2px auto 0;width:48px;height:5px;border-radius:2px;background:rgba(0,0,0,0.6);overflow:hidden;';
    const bar = document.createElement('div');
    bar.style.cssText = 'height:100%;';
    track.appendChild(bar);
    root.append(name, track);
    this.layer.appendChild(root);
    const tag = { root, name, bar };
    this.tags.set(id, tag);
    return tag;
  }

  /** Removes every tag from the DOM. */
  dispose(): void {
    for (const tag of this.tags.values()) tag.root.remove();
    this.tags.clear();
  }
}
