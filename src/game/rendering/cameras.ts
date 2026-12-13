import { OrthographicCamera, Vector3 } from 'three';
import { CAMERA, SHAKE } from '../../../shared/config/render';

/** Tilted orthographic camera that smoothly follows a focus point, with a small look-ahead toward the aim. */
export class CameraRig {
  readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 300);
  private readonly focus = new Vector3();
  private aspect = 1;
  private snapped = false;
  private shakeAmount = 0;
  private zoom = 1;

  /**
   * Scales the visible area (smaller = closer).
   * @param scale Zoom multiplier applied to the visible height.
   */
  setZoom(scale: number): void {
    this.zoom = scale;
    this.applyFrustum();
  }

  /** False keeps the camera perfectly steady (menu backdrop); shake impulses are ignored. */
  shakeEnabled = true;

  /**
   * Adds a camera shake impulse; impulses stack up to a cap and decay over time.
   * @param amount Impulse size in meters.
   */
  kick(amount: number): void {
    if (!this.shakeEnabled) return;
    this.shakeAmount = Math.min(0.6, this.shakeAmount + amount);
  }

  /**
   * Updates the viewport aspect.
   * @param width Canvas width px.
   * @param height Canvas height px.
   */
  resize(width: number, height: number): void {
    this.aspect = width / Math.max(1, height);
    this.applyFrustum();
  }

  /** Rebuilds the orthographic frustum for the current aspect. */
  private applyFrustum(): void {
    const h = CAMERA.viewHeight * CAMERA.tiltedViewScale * this.zoom;
    const c = this.camera;
    c.top = h / 2;
    c.bottom = -h / 2;
    c.left = (-h * this.aspect) / 2;
    c.right = (h * this.aspect) / 2;
    c.updateProjectionMatrix();
  }

  /**
   * Follows the player and positions the camera.
   * @param px Player world x.
   * @param pz Player world z.
   * @param dirX Aim direction x.
   * @param dirZ Aim direction z.
   * @param dt Real frame delta seconds.
   */
  update(px: number, pz: number, dirX: number, dirZ: number, dt: number): void {
    const tx = px + dirX * CAMERA.lookAhead;
    const tz = pz + dirZ * CAMERA.lookAhead;
    if (!this.snapped) {
      this.focus.set(tx, 0, tz);
      this.snapped = true;
    } else {
      // Frame-rate independent exponential smoothing.
      const k = 1 - Math.exp(-CAMERA.followRate * dt);
      this.focus.x += (tx - this.focus.x) * k;
      this.focus.z += (tz - this.focus.z) * k;
    }
    const c = this.camera;
    // Sit behind (+Z) and above the focus; the pitch gives trees and rocks visible height.
    const tilt = (CAMERA.tiltDeg * Math.PI) / 180;
    c.position.set(this.focus.x, Math.sin(tilt) * CAMERA.distance, this.focus.z + Math.cos(tilt) * CAMERA.distance);
    c.up.set(0, 1, 0);
    // Shake offsets position and target together so the view translates without rotating.
    this.shakeAmount *= Math.exp(-SHAKE.decay * dt);
    const sx = (Math.random() - 0.5) * 2 * this.shakeAmount;
    const sz = (Math.random() - 0.5) * 2 * this.shakeAmount;
    c.position.x += sx;
    c.position.z += sz;
    c.lookAt(this.focus.x + sx, 0, this.focus.z + sz);
    // Raycasts for aiming read the matrices directly, so keep them current.
    c.updateMatrixWorld(true);
  }

  /** Focus point (x,z) the light should follow. */
  getFocus(): Vector3 {
    return this.focus;
  }
}
