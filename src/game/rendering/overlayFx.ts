import { FLOAT_TEXT, HURT_FLASH_SECONDS } from '../../../shared/config/render';

/** One pooled floating-text element and its animation state. */
interface FloatItem {
  el: HTMLDivElement;
  age: number;
  x: number;
  y: number;
}

/**
 * Pooled DOM floating numbers (kill points, combo callouts). DOM text stays crisp and is cheap at
 * this volume; elements are reused, never created per kill.
 */
export class FloatingTexts {
  private readonly items: FloatItem[] = [];
  private next = 0;

  /**
   * @param layer Overlay element the texts live in (owned by the React screen).
   */
  constructor(layer: HTMLElement) {
    for (let i = 0; i < FLOAT_TEXT.pool; i++) {
      const el = document.createElement('div');
      el.style.cssText =
        'position:absolute;left:0;top:0;display:none;font:900 18px ui-monospace,monospace;white-space:nowrap;' +
        'text-shadow:0 2px 0 rgba(0,0,0,.85);pointer-events:none;will-change:transform,opacity';
      layer.appendChild(el);
      this.items.push({ el, age: FLOAT_TEXT.life, x: 0, y: 0 });
    }
  }

  /**
   * Starts a floating text at a screen position, recycling the oldest when the pool is full.
   * @param x Screen x in px.
   * @param y Screen y in px.
   * @param text Content.
   * @param color CSS colour.
   * @param size Font size in px.
   */
  spawn(x: number, y: number, text: string, color: string, size: number): void {
    const item = this.items[this.next];
    this.next = (this.next + 1) % this.items.length;
    item.age = 0;
    item.x = x;
    item.y = y;
    item.el.textContent = text;
    item.el.style.color = color;
    item.el.style.fontSize = `${size}px`;
    item.el.style.display = 'block';
  }

  /**
   * Floats texts upward and fades them out.
   * @param dt Real frame delta seconds.
   */
  update(dt: number): void {
    for (const it of this.items) {
      if (it.age >= FLOAT_TEXT.life) continue;
      it.age += dt;
      if (it.age >= FLOAT_TEXT.life) {
        it.el.style.display = 'none';
        continue;
      }
      const t = it.age / FLOAT_TEXT.life;
      // Pop in quickly, then rise and fade.
      const pop = t < 0.15 ? 0.6 + (t / 0.15) * 0.6 : 1.2 - (t - 0.15) * 0.25;
      it.el.style.opacity = String(1 - t * t);
      it.el.style.transform = `translate(${it.x}px, ${it.y - t * FLOAT_TEXT.rise}px) translate(-50%, -100%) scale(${pop})`;
    }
  }

  /** Removes all elements from the DOM. */
  dispose(): void {
    for (const it of this.items) it.el.remove();
    this.items.length = 0;
  }
}

/** Full-screen red vignette that flashes when the player is hit. */
export class HurtFlash {
  private readonly el: HTMLDivElement;
  private level = 0;

  /**
   * @param layer Overlay element to attach to.
   */
  constructor(layer: HTMLElement) {
    this.el = document.createElement('div');
    this.el.style.cssText =
      'position:absolute;inset:0;pointer-events:none;opacity:0;' +
      'background:radial-gradient(ellipse at center, rgba(200,0,0,0) 45%, rgba(200,0,0,.65) 100%)';
    layer.appendChild(this.el);
  }

  /** Triggers a flash. */
  trigger(): void {
    this.level = 1;
  }

  /**
   * Fades the flash.
   * @param dt Real frame delta seconds.
   */
  update(dt: number): void {
    if (this.level <= 0) return;
    this.level = Math.max(0, this.level - dt / HURT_FLASH_SECONDS);
    this.el.style.opacity = String(this.level);
  }

  /** Removes the element. */
  dispose(): void {
    this.el.remove();
  }
}
