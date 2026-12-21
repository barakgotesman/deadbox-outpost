import type { BuildTool, GhostInfo } from '../session/types';

/** A thing the repair or sell tool is pointing at. */
export interface GhostFocus {
  x: number;
  z: number;
  radius: number;
}

/**
 * What build mode needs from the placement ghost view. Kept as an interface so build mode can be tested
 * without WebGL or the DOM.
 */
export interface GhostSink {
  /** Hides the ghost. */
  hide(): void;
  /**
   * Shows the ghost for a tool.
   * @param tool The active build tool.
   * @param ghost Where it is and whether it is valid, for placing tools.
   * @param focus The structure under the pointer, for repair and sell.
   * @param aimYaw Yaw a ghost turret faces, 0 = +Z.
   */
  update(tool: BuildTool, ghost: GhostInfo | null, focus: GhostFocus | null, aimYaw: number): void;
}
