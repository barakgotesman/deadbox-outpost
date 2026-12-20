import { TICK_DT } from '../config/game';
import { NET } from '../config/net';

/**
 * Turns irregular wall-clock calls into whole fixed simulation ticks. Real time since the last call is
 * accumulated (capped at `NET.maxCatchUpSeconds`, so a long stall does not trigger a burst of catch-up
 * ticks) and `room.tick` runs once per whole `TICK_DT`. Shared by the Node host and the browser host.
 */
export class FixedStepper {
  private last: number;
  private acc = 0;

  /**
   * @param tick Called once per fixed tick with the tick length in seconds.
   * @param nowMs Current time in milliseconds (same clock as later `advance` calls).
   */
  constructor(
    private readonly tick: (dt: number) => void,
    nowMs: number,
  ) {
    this.last = nowMs;
  }

  /**
   * Runs every whole tick that has elapsed.
   * @param nowMs Current time in milliseconds.
   */
  advance(nowMs: number): void {
    this.acc += Math.min((nowMs - this.last) / 1000, NET.maxCatchUpSeconds);
    this.last = nowMs;
    while (this.acc >= TICK_DT) {
      this.tick(TICK_DT);
      this.acc -= TICK_DT;
    }
  }
}
