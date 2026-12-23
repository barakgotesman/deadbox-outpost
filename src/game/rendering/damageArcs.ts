import { DAMAGE_ARC } from '../../../shared/config/combatFx';

/** Half the width (degrees) of the red wedge drawn for one hit. */
const HALF_WIDTH_DEG = 24;

/** One pooled arc element and how long it has been showing. */
interface Arc {
  el: HTMLDivElement;
  /** Seconds shown so far; at or above `DAMAGE_ARC.seconds` it is hidden. */
  age: number;
  /** Peak opacity (a bigger hit is stronger). */
  strength: number;
}

/**
 * Compass angle of a screen-space direction, as CSS conic gradients measure it (0 = up, clockwise).
 * @param dx Screen x of the direction (right is positive).
 * @param dy Screen y of the direction (down is positive).
 * @returns Degrees in 0..360.
 */
export function arcAngleDeg(dx: number, dy: number): number {
  const deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
  return (deg + 360) % 360;
}

/**
 * Peak opacity of an arc for a hit of a given size: small hits are visible, big ones are bold.
 * @param amount Damage taken.
 * @returns A value in 0.45..1.
 */
export function arcStrength(amount: number): number {
  return 0.45 + 0.55 * Math.min(1, Math.max(0, amount) / DAMAGE_ARC.fullDamage);
}

/**
 * Red wedges on the screen edge that point at whatever just hurt the local player. Several can show at once
 * (the oldest is reused), so being surrounded reads as being hit from every side.
 */
export class DamageArcs {
  private readonly arcs: Arc[] = [];
  private next = 0;

  /**
   * @param layer Overlay element the arcs live in (owned by the React screen).
   */
  constructor(layer: HTMLElement) {
    for (let i = 0; i < DAMAGE_ARC.pool; i++) {
      const el = document.createElement('div');
      // The mask keeps the wedge to the screen edge, so the middle of the view stays clear.
      const mask = 'radial-gradient(ellipse at center, transparent 58%, black 100%)';
      el.style.cssText = `position:absolute;inset:0;display:none;pointer-events:none;mask-image:${mask};-webkit-mask-image:${mask}`;
      layer.appendChild(el);
      this.arcs.push({ el, age: DAMAGE_ARC.seconds, strength: 1 });
    }
  }

  /**
   * Shows an arc pointing at a screen direction.
   * @param dx Screen x of the direction from the player to the attacker (right is positive).
   * @param dy Screen y of that direction (down is positive).
   * @param amount Damage taken, which sets how bold the arc is.
   */
  trigger(dx: number, dy: number, amount: number): void {
    const arc = this.arcs[this.next];
    this.next = (this.next + 1) % this.arcs.length;
    const a = arcAngleDeg(dx, dy);
    const w = HALF_WIDTH_DEG;
    const red = 'rgba(229,50,45,0.95)';
    arc.el.style.background = `conic-gradient(from ${a - w}deg at 50% 50%, transparent 0deg, ${red} ${w * 0.35}deg, ${red} ${w * 1.65}deg, transparent ${w * 2}deg, transparent 360deg)`;
    arc.age = 0;
    arc.strength = arcStrength(amount);
    arc.el.style.opacity = String(arc.strength);
    arc.el.style.display = 'block';
  }

  /**
   * Fades the arcs.
   * @param dt Real frame delta seconds.
   */
  update(dt: number): void {
    for (const arc of this.arcs) {
      if (arc.age >= DAMAGE_ARC.seconds) continue;
      arc.age += dt;
      if (arc.age >= DAMAGE_ARC.seconds) {
        arc.el.style.display = 'none';
        continue;
      }
      arc.el.style.opacity = String(arc.strength * (1 - arc.age / DAMAGE_ARC.seconds));
    }
  }

  /** Hides every arc (a new run starts). */
  clear(): void {
    for (const arc of this.arcs) {
      arc.age = DAMAGE_ARC.seconds;
      arc.el.style.display = 'none';
    }
  }

  /** Removes the elements. */
  dispose(): void {
    for (const arc of this.arcs) arc.el.remove();
    this.arcs.length = 0;
  }
}
