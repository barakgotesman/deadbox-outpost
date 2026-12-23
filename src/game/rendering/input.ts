import { WEAPON_ORDER, type WeaponId } from '../../../shared/config/game';

/** Discrete actions triggered by hotkeys. */
export type InputAction = 'stress';

/**
 * Keyboard + pointer capture. Produces raw device state only; mapping the pointer into the world
 * happens in the renderer (it owns the camera).
 */
export class InputController {
  private readonly keys = new Set<string>();
  private pointerX = 0;
  private pointerY = 0;
  private firing = false;
  private pendingSelect: WeaponId | null = null;
  private rightClicked = false;
  /** Set by a left press and cleared when read, so a click shorter than a frame is still seen. */
  private pressed = false;
  /** While true (building), number keys are left for the build menu instead of switching weapons. */
  blockWeaponKeys = false;
  /** When the ping key (or middle button) went down, or null while it is up. */
  private pingDownAt: number | null = null;
  /** How long (ms) the ping key was held, set on release and cleared when read. */
  private pingReleasedAfter: number | null = null;
  /** Called on hotkey presses. */
  onAction: ((action: InputAction) => void) | null = null;

  /**
   * @param target Element whose pointer events aim and fire (the canvas).
   */
  constructor(private readonly target: HTMLElement) {}

  /** Tracks held keys and fires hotkey actions and weapon selection. */
  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat) return;
    this.keys.add(e.code);
    if (e.code === 'KeyT') this.onAction?.('stress');
    if (e.code === 'KeyQ') this.pingDownAt = performance.now();
    // Digit1..n pick weapon slots in WEAPON_ORDER.
    const slot = /^Digit(\d)$/.exec(e.code);
    if (slot && !this.blockWeaponKeys) this.pendingSelect = WEAPON_ORDER[Number(slot[1]) - 1] ?? null;
  };
  /** Releases a key. */
  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
    if (e.code === 'KeyQ') this.endPing();
  };
  /** Records the pointer position. */
  private readonly onPointerMove = (e: PointerEvent): void => {
    this.pointerX = e.clientX;
    this.pointerY = e.clientY;
  };
  /** Starts firing on left button and records the pointer position. */
  private readonly onPointerDown = (e: PointerEvent): void => {
    if (e.button === 1) {
      // The middle button pings too; stop the browser's auto-scroll from taking it.
      this.pingDownAt = performance.now();
      e.preventDefault();
    }
    if (e.button === 0) {
      this.firing = true;
      this.pressed = true;
    }
    this.pointerX = e.clientX;
    this.pointerY = e.clientY;
  };
  /** Stops firing when the left button is released. */
  private readonly onPointerUp = (e: PointerEvent): void => {
    if (e.button === 0) this.firing = false;
    if (e.button === 1) this.endPing();
  };
  /** Clears held input when focus is lost so keys never get stuck. */
  private readonly onBlur = (): void => {
    this.keys.clear();
    this.firing = false;
    // Losing focus cancels a ping in progress.
    this.pingDownAt = null;
  };
  /** Suppresses the browser context menu over the game. */
  private readonly onContextMenu = (e: Event): void => {
    e.preventDefault();
    this.rightClicked = true;
  };

  /** Registers all listeners. */
  attach(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    // Up is on window so releasing the button outside the canvas still stops firing.
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointermove', this.onPointerMove);
    this.target.addEventListener('pointerdown', this.onPointerDown);
    this.target.addEventListener('contextmenu', this.onContextMenu);
  }

  /** Removes all listeners. */
  detach(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointermove', this.onPointerMove);
    this.target.removeEventListener('pointerdown', this.onPointerDown);
    this.target.removeEventListener('contextmenu', this.onContextMenu);
    this.keys.clear();
    this.firing = false;
  }

  /** Horizontal axis in [-1,1] (A/D or arrows). */
  get moveX(): number {
    return (this.down('KeyD', 'ArrowRight') ? 1 : 0) - (this.down('KeyA', 'ArrowLeft') ? 1 : 0);
  }

  /** Depth axis in [-1,1]; W/up is toward -Z (screen up). */
  get moveZ(): number {
    return (this.down('KeyS', 'ArrowDown') ? 1 : 0) - (this.down('KeyW', 'ArrowUp') ? 1 : 0);
  }

  /** Returns the weapon slot pressed since the last call, then clears it. */
  takeSelectedWeapon(): WeaponId | null {
    const w = this.pendingSelect;
    this.pendingSelect = null;
    return w;
  }

  /** Whether the left button was pressed since the last call (even if already released); clears the flag. */
  consumePress(): boolean {
    const r = this.pressed;
    this.pressed = false;
    return r;
  }

  /** Whether a right click happened since the last call (cancels building); clears the flag. */
  consumeRightClick(): boolean {
    const r = this.rightClicked;
    this.rightClicked = false;
    return r;
  }

  /** Records that the ping key or button was released (does nothing if it was not down). */
  private endPing(): void {
    if (this.pingDownAt === null) return;
    this.pingReleasedAfter = performance.now() - this.pingDownAt;
    this.pingDownAt = null;
  }

  /**
   * How long the ping key or button has been held.
   * @returns Milliseconds, or null while it is up.
   */
  pingHeldMs(): number | null {
    return this.pingDownAt === null ? null : performance.now() - this.pingDownAt;
  }

  /**
   * Whether the ping key or button was released since the last call; clears the flag.
   * @returns How long it was held (ms), or null if there was no release.
   */
  consumePingRelease(): number | null {
    const r = this.pingReleasedAfter;
    this.pingReleasedAfter = null;
    return r;
  }

  /** Whether the fire button is held. */
  get isFiring(): boolean {
    return this.firing;
  }

  /** Last pointer position in client pixels. */
  get pointer(): { x: number; y: number } {
    return { x: this.pointerX, y: this.pointerY };
  }

  /**
   * True if any listed key code is held.
   * @param codes Key codes.
   */
  private down(...codes: string[]): boolean {
    return codes.some((c) => this.keys.has(c));
  }
}
