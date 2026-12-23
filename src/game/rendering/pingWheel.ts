import { PING_KINDS, PING_LABEL, type PingKind } from '../../../shared/config/ping';
import { wheelChoice } from './pingGeometry';

/** Distance (px) of each choice from the wheel's centre. */
const RADIUS = 66;
/** Angle (degrees clockwise from the top) at which each kind sits: top, lower right, lower left. */
const ANGLES: Readonly<Record<PingKind, number>> = { here: 0, danger: 120, help: 240 };

/**
 * The three-choice wheel shown while the ping key is held: it opens at the pointer, the pointer moving toward a
 * choice highlights it, and releasing the key sends it (releasing near the centre cancels).
 */
export class PingWheel {
  private readonly root: HTMLDivElement;
  private readonly items = new Map<PingKind, HTMLDivElement>();
  private centerX = 0;
  private centerY = 0;
  private chosen: PingKind | null = null;
  private open = false;

  /**
   * @param layer Overlay element the wheel is added to.
   */
  constructor(layer: HTMLElement) {
    this.root = document.createElement('div');
    this.root.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;pointer-events:none;display:none;';
    const dot = document.createElement('div');
    dot.style.cssText = 'position:absolute;left:-5px;top:-5px;width:10px;height:10px;border-radius:50%;background:rgba(255,255,255,.7);';
    this.root.appendChild(dot);
    for (const kind of PING_KINDS) {
      const rad = (ANGLES[kind] * Math.PI) / 180;
      const item = document.createElement('div');
      item.textContent = PING_LABEL[kind];
      item.style.cssText =
        'position:absolute;width:74px;height:40px;margin:-20px 0 0 -37px;box-sizing:border-box;border:3px solid #000;background:#161a14;color:#fff;' +
        'font:800 12px/34px ui-monospace,monospace;text-align:center;text-transform:uppercase;box-shadow:0 3px 0 rgba(0,0,0,.6);' +
        `left:${Math.round(Math.sin(rad) * RADIUS)}px;top:${Math.round(-Math.cos(rad) * RADIUS)}px;`;
      this.root.appendChild(item);
      this.items.set(kind, item);
    }
    layer.appendChild(this.root);
  }

  /** Whether the wheel is showing. */
  get isOpen(): boolean {
    return this.open;
  }

  /**
   * Opens the wheel.
   * @param x Centre x, CSS px inside the view.
   * @param y Centre y, CSS px inside the view.
   * @param clientX The same point in client px (pointer coordinates).
   * @param clientY The same point in client px.
   */
  show(x: number, y: number, clientX: number, clientY: number): void {
    this.open = true;
    this.chosen = null;
    this.centerX = clientX;
    this.centerY = clientY;
    this.root.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    this.root.style.display = 'block';
    this.highlight(null);
  }

  /**
   * Updates the highlighted choice from the pointer.
   * @param clientX Pointer x in client px.
   * @param clientY Pointer y in client px.
   */
  aim(clientX: number, clientY: number): void {
    const choice = wheelChoice(clientX - this.centerX, clientY - this.centerY);
    if (choice !== this.chosen) this.highlight(choice);
  }

  /**
   * Closes the wheel.
   * @returns The highlighted choice, or null when the pointer was left near the centre (cancel).
   */
  close(): PingKind | null {
    const result = this.chosen;
    this.open = false;
    this.chosen = null;
    this.root.style.display = 'none';
    return result;
  }

  /**
   * Marks one choice as selected.
   * @param kind The choice, or null for none.
   */
  private highlight(kind: PingKind | null): void {
    this.chosen = kind;
    for (const [k, item] of this.items) {
      const on = k === kind;
      item.style.borderColor = on ? '#ffd23d' : '#000';
      item.style.color = on ? '#ffd23d' : '#fff';
      item.style.transform = on ? 'scale(1.12)' : 'none';
    }
  }

  /** Removes the element. */
  dispose(): void {
    this.root.remove();
    this.items.clear();
  }
}
