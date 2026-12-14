import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Float32BufferAttribute, Points, PointsMaterial } from 'three';
import type { Disposables } from './disposables';

/** Half the size of the box of air around the camera focus that holds the motes (m). */
const HALF_X = 26;
const HALF_Z = 20;
/** Motes drift between these heights (m) and wrap from the top back to the bottom. */
const MIN_Y = 0.3;
const MAX_Y = 6;
/** Steady breeze (m/s) the motes ride on, matching the way the grass leans. */
const BREEZE = { x: 0.9, z: -0.35, y: 0.12 };
/** Pollen, a pale leaf and a warm leaf; chosen per mote. */
const PALETTE: readonly (readonly [number, number, number])[] = [
  [1, 0.96, 0.72],
  [0.72, 0.86, 0.4],
  [1, 0.72, 0.36],
];

/**
 * A light scatter of pollen and drifting leaves in the air around the camera: tiny points that ride the breeze and wrap
 * around the camera focus, so there are always a few in view and never more than a fixed handful in the scene. Pure
 * atmosphere, so it has no gameplay meaning and costs one draw call.
 */
export class AmbientMotes {
  readonly points: Points;
  private readonly positions: Float32Array;
  private readonly phases: Float32Array;
  private last = 0;

  /**
   * @param d Disposal registry.
   * @param count Number of motes alive at once.
   */
  constructor(d: Disposables, private readonly count = 90) {
    this.positions = new Float32Array(count * 3);
    this.phases = new Float32Array(count);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      // A fixed scatter (no random calls at play time): the same golden-ratio sequence every launch.
      const u = (i * 0.618034) % 1;
      const v = (i * 0.754877) % 1;
      this.positions[i * 3] = (u * 2 - 1) * HALF_X;
      this.positions[i * 3 + 1] = MIN_Y + ((i * 0.569840) % 1) * (MAX_Y - MIN_Y);
      this.positions[i * 3 + 2] = (v * 2 - 1) * HALF_Z;
      this.phases[i] = u * 40;
      const c = PALETTE[i % PALETTE.length];
      colors.set(c, i * 3);
    }
    const geo = d.track(new BufferGeometry());
    geo.setAttribute('position', new BufferAttribute(this.positions, 3).setUsage(DynamicDrawUsage));
    geo.setAttribute('color', new Float32BufferAttribute(colors, 3));
    const mat = d.track(new PointsMaterial({ size: 3.5, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.7, depthWrite: false }));
    this.points = new Points(geo, mat);
    // The motes move with the camera focus, so the bounds computed at creation would be wrong.
    this.points.frustumCulled = false;
  }

  /**
   * Moves the motes along the breeze and keeps them in the box around the focus.
   * @param time Animation clock in seconds (does not advance while paused).
   * @param focusX Camera focus x.
   * @param focusZ Camera focus z.
   */
  update(time: number, focusX: number, focusZ: number): void {
    const dt = Math.max(0, Math.min(0.1, time - this.last));
    this.last = time;
    const p = this.positions;
    for (let i = 0; i < this.count; i++) {
      const ph = this.phases[i];
      let x = p[i * 3] + (BREEZE.x + Math.sin(time * 0.9 + ph) * 0.5) * dt;
      let y = p[i * 3 + 1] + (BREEZE.y + Math.sin(time * 1.3 + ph * 1.7) * 0.18) * dt;
      let z = p[i * 3 + 2] + (BREEZE.z + Math.cos(time * 0.7 + ph) * 0.4) * dt;
      // Wrap around the focus so the box follows the camera.
      x = focusX + wrap(x - focusX, HALF_X);
      z = focusZ + wrap(z - focusZ, HALF_Z);
      if (y > MAX_Y) y = MIN_Y;
      p[i * 3] = x;
      p[i * 3 + 1] = y;
      p[i * 3 + 2] = z;
    }
    this.points.geometry.getAttribute('position').needsUpdate = true;
  }
}

/**
 * Wraps an offset into [-half, half).
 * @param offset Distance from the centre.
 * @param half Half the box size.
 */
function wrap(offset: number, half: number): number {
  const size = half * 2;
  return ((((offset + half) % size) + size) % size) - half;
}
