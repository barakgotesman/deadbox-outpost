import { TOUCH_UI } from '../../../shared/config/render';
import type { TouchReading } from './touchReading';

/** Which stick an event refers to. */
export type StickName = 'move' | 'aim';

/** Visual state of one stick, reported so the UI can draw it without React state per frame. */
export interface StickVisual {
  stick: StickName;
  active: boolean;
  /** Where the touch began (stick base centre), in px relative to the pad element. */
  originX: number;
  originY: number;
  /** Knob offset from the origin, clamped to the stick radius, in px. */
  knobX: number;
  knobY: number;
  /** For the aim stick: true once past the deadzone (manual aiming). */
  manual: boolean;
}

/** Tracks one finger driving one floating stick. */
interface Stick {
  id: number;
  originX: number;
  originY: number;
  dx: number;
  dy: number;
}

/**
 * Two floating virtual sticks over a single element: the left half moves, the right half aims.
 * State is plain mutable data read once per frame by the session, so touches never go through React.
 */
export class TouchInput {
  private el: HTMLElement | null = null;
  private move: Stick | null = null;
  private aim: Stick | null = null;
  private onVisual: ((v: StickVisual) => void) | null = null;
  /** When set, the next touch is a tap on the map (for pinging) instead of the start of a stick. */
  private tapHandler: ((clientX: number, clientY: number) => void) | null = null;

  /**
   * Registers the drawing callback, called whenever a stick starts, moves or ends.
   * @param cb Listener, or null to remove it.
   */
  setVisualListener(cb: ((v: StickVisual) => void) | null): void {
    this.onVisual = cb;
  }

  /**
   * Makes the next touch a one-off tap instead of a stick: the handler gets its screen position and is then removed.
   * @param cb Handler, or null to go back to sticks.
   */
  setTapHandler(cb: ((clientX: number, clientY: number) => void) | null): void {
    this.tapHandler = cb;
  }

  /**
   * Starts listening on an element.
   * @param el Full-screen pad element (should have `touch-action: none`).
   */
  attach(el: HTMLElement): void {
    this.el = el;
    el.addEventListener('pointerdown', this.onDown);
    el.addEventListener('pointermove', this.onMove);
    el.addEventListener('pointerup', this.onEnd);
    el.addEventListener('pointercancel', this.onEnd);
    el.addEventListener('contextmenu', this.onContextMenu);
  }

  /** Stops listening and releases both sticks. */
  detach(): void {
    const el = this.el;
    if (el) {
      el.removeEventListener('pointerdown', this.onDown);
      el.removeEventListener('pointermove', this.onMove);
      el.removeEventListener('pointerup', this.onEnd);
      el.removeEventListener('pointercancel', this.onEnd);
      el.removeEventListener('contextmenu', this.onContextMenu);
    }
    this.releaseAll();
    this.el = null;
  }

  /** Returns the current stick state. */
  read(): TouchReading {
    const r = TOUCH_UI.stickRadius;
    let moveX = 0;
    let moveZ = 0;
    if (this.move) {
      moveX = this.move.dx / r;
      moveZ = this.move.dy / r;
      const len = Math.hypot(moveX, moveZ);
      // Full deflection at the stick radius; never faster than 1.
      if (len > 1) {
        moveX /= len;
        moveZ /= len;
      }
    }
    let aimDirX = 0;
    let aimDirZ = -1;
    let aiming = false;
    if (this.aim) {
      const len = Math.hypot(this.aim.dx, this.aim.dy);
      if (len > TOUCH_UI.aimDeadzone) {
        aiming = true;
        aimDirX = this.aim.dx / len;
        aimDirZ = this.aim.dy / len;
      }
    }
    return { moveX, moveZ, aimDirX, aimDirZ, aiming };
  }

  /**
   * Converts a pointer event to coordinates relative to the pad element.
   * @param e Pointer event.
   */
  private local(e: PointerEvent): { x: number; y: number; width: number } {
    const rect = (this.el as HTMLElement).getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top, width: rect.width };
  }

  /** Starts the stick on the half of the screen that was touched, if that stick is free. */
  private readonly onDown = (e: PointerEvent): void => {
    if (!this.el) return;
    if (this.tapHandler) {
      const tap = this.tapHandler;
      this.tapHandler = null;
      tap(e.clientX, e.clientY);
      e.preventDefault();
      return;
    }
    const p = this.local(e);
    const name: StickName = p.x < p.width / 2 ? 'move' : 'aim';
    if (this[name]) return;
    try {
      // Capture keeps the drag alive if the finger slides off the pad; it is a nicety, not a requirement.
      this.el.setPointerCapture(e.pointerId);
    } catch {
      // Unknown pointer id (e.g. a synthetic event): the full-screen pad still receives the moves.
    }
    this[name] = { id: e.pointerId, originX: p.x, originY: p.y, dx: 0, dy: 0 };
    this.report(name);
    e.preventDefault();
  };

  /** Updates the stick owned by this pointer. */
  private readonly onMove = (e: PointerEvent): void => {
    const name = this.owner(e.pointerId);
    if (!name) return;
    const stick = this[name] as Stick;
    const p = this.local(e);
    stick.dx = p.x - stick.originX;
    stick.dy = p.y - stick.originY;
    this.report(name);
    e.preventDefault();
  };

  /** Releases the stick owned by this pointer. */
  private readonly onEnd = (e: PointerEvent): void => {
    const name = this.owner(e.pointerId);
    if (!name) return;
    this[name] = null;
    this.report(name);
  };

  /** Blocks the long-press context menu on touch devices. */
  private readonly onContextMenu = (e: Event): void => e.preventDefault();

  /**
   * Finds which stick a pointer belongs to.
   * @param id Pointer id.
   */
  private owner(id: number): StickName | null {
    if (this.move?.id === id) return 'move';
    if (this.aim?.id === id) return 'aim';
    return null;
  }

  /** Drops both sticks (e.g. on detach or when the screen is paused). */
  releaseAll(): void {
    for (const name of ['move', 'aim'] as const) {
      if (this[name]) {
        this[name] = null;
        this.report(name);
      }
    }
  }

  /**
   * Sends the visual state of a stick to the UI.
   * @param name Stick to report.
   */
  private report(name: StickName): void {
    const s = this[name];
    if (!s) {
      this.onVisual?.({ stick: name, active: false, originX: 0, originY: 0, knobX: 0, knobY: 0, manual: false });
      return;
    }
    const len = Math.hypot(s.dx, s.dy);
    const k = len > TOUCH_UI.stickRadius ? TOUCH_UI.stickRadius / len : 1;
    this.onVisual?.({
      stick: name,
      active: true,
      originX: s.originX,
      originY: s.originY,
      knobX: s.dx * k,
      knobY: s.dy * k,
      manual: name === 'aim' && len > TOUCH_UI.aimDeadzone,
    });
  }
}
