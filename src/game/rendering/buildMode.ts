import { canPlace, snapToGrid } from '../../../shared/engine/structures';
import type { BuildCommand, GameState, Player } from '../../../shared/state/types';
import type { BuildTool, GhostInfo } from '../session/types';
import type { GhostFocus, GhostSink } from './ghostTypes';

/** Seconds between two repair commands while the button is held. */
const REPAIR_INTERVAL = 0.25;
/** How close (m, from a structure's edge) the pointer must be for repair or sell to pick it. */
const FOCUS_REACH = 1.2;

/**
 * Defence build mode as the renderer sees it: the chosen tool, where the placement ghost is and whether a
 * structure could go there (using the shared rules), which structure repair or sell points at, and the build
 * command a mouse press produces. It reads what the player saw last frame, so a click does exactly what the
 * ghost promised.
 */
export class BuildMode {
  private tool: BuildTool = null;
  /** Touch placement pins the ghost to a world point instead of following the pointer. */
  private pin: { x: number; z: number } | null = null;
  private info: GhostInfo | null = null;
  private focus: number | null = null;
  private focusShape: GhostFocus | null = null;
  private lastRepairAt = -1;

  /** The active tool, or null when the mouse shoots as normal. */
  get active(): BuildTool {
    return this.tool;
  }

  /**
   * Chooses the tool and forgets the previous preview. Switching to no tool also unpins the ghost.
   * @param tool Place a structure, repair, sell, or null.
   */
  setTool(tool: BuildTool): void {
    this.tool = tool;
    this.info = null;
    this.focus = null;
    this.focusShape = null;
    if (!tool) this.pin = null;
  }

  /**
   * Pins the ghost to a world point (touch placement); null makes it follow the pointer again.
   * @param point World point, or null.
   */
  setPin(point: { x: number; z: number } | null): void {
    this.pin = point;
  }

  /** Where the ghost is and whether a structure could go there, as of the last frame (null without a placing tool). */
  getGhost(): GhostInfo | null {
    return this.info;
  }

  /** Id of the structure repair or sell points at, as of the last frame, or null. */
  getFocus(): number | null {
    return this.focus;
  }

  /**
   * Updates the preview: the ghost block for placing tools (with its validity from the shared rules), or the
   * structure under the pointer for repair and sell.
   * @param state Game state.
   * @param local The local player.
   * @param aim World point under the pointer.
   * @param paused True while a menu freezes the game.
   * @param ghost The ghost view to update.
   */
  update(state: GameState, local: Player, aim: { x: number; z: number }, paused: boolean, ghost: GhostSink): void {
    const tool = this.tool;
    if (!tool || paused || state.mode !== 'defence' || !state.base || local.hp <= 0) {
      ghost.hide();
      this.info = null;
      this.focus = null;
      return;
    }
    const at = this.pin ?? aim;
    this.focus = null;
    this.focusShape = null;
    if (tool === 'repair' || tool === 'sell') {
      this.info = null;
      let best = FOCUS_REACH;
      for (const st of [...state.structures, ...state.traps]) {
        if (tool === 'sell' && st.owner !== local.id) continue;
        const d = Math.hypot(st.x - at.x, st.z - at.z) - st.radius;
        if (d < best) {
          best = d;
          this.focus = st.id;
          this.focusShape = st;
        }
      }
    } else {
      const r = canPlace(state, local, tool, at.x, at.z);
      this.info = r.ok
        ? { x: r.x, z: r.z, valid: true, reason: null }
        : { x: snapToGrid(at.x), z: snapToGrid(at.z), valid: false, reason: r.reason };
    }
    ghost.update(tool, this.info, this.focusShape, Math.atan2(local.dirX, local.dirZ));
  }

  /**
   * The build command the mouse produces this frame: placing paints while held, repairing repeats while held,
   * selling reacts to one click.
   * @param firing Whether the fire button is down (or was pressed this frame).
   * @param pressed Whether the button went down since the last frame (a fresh click).
   * @param time Renderer clock in seconds (paces repeated repairs).
   * @returns A command, or null.
   */
  command(firing: boolean, pressed: boolean, time: number): BuildCommand | null {
    const tool = this.tool;
    if (!tool || !firing) return null;
    if (tool === 'repair') {
      if (this.focus === null || time - this.lastRepairAt < REPAIR_INTERVAL) return null;
      this.lastRepairAt = time;
      return { kind: 'repair', id: this.focus };
    }
    if (tool === 'sell') return pressed && this.focus !== null ? { kind: 'sell', id: this.focus } : null;
    const g = this.info;
    return g && g.valid ? { kind: 'place', structure: tool, x: g.x, z: g.z } : null;
  }
}
