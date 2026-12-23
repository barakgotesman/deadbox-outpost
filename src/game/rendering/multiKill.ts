import { MULTI_KILL } from '../../../shared/config/combatFx';

/** One callout tier: the label shown when a burst reaches its size. */
export interface MultiKillTier {
  readonly count: number;
  readonly label: string;
  readonly color: string;
  readonly size: number;
}

/**
 * Counts kills that land within a short window and says when the burst reaches a callout tier. A burst announces
 * each tier once (DOUBLE, then TRIPLE, then MASSACRE as it grows) and starts over after a quiet moment.
 */
export class MultiKillTracker {
  private count = 0;
  private lastAt = -Infinity;
  private announced = 0;

  /**
   * Registers a kill.
   * @param now Current time in seconds (any clock, as long as it is the same one each call).
   * @returns The tier just reached by this kill, or null when no new callout is due.
   */
  record(now: number): MultiKillTier | null {
    if (now - this.lastAt > MULTI_KILL.windowSeconds) {
      this.count = 0;
      this.announced = 0;
    }
    this.lastAt = now;
    this.count++;
    let reached: MultiKillTier | null = null;
    for (const t of MULTI_KILL.tiers) {
      if (this.count >= t.count && t.count > this.announced) reached = t;
    }
    if (reached) this.announced = reached.count;
    return reached;
  }

  /** Forgets the current burst (a new run starts). */
  reset(): void {
    this.count = 0;
    this.lastAt = -Infinity;
    this.announced = 0;
  }
}
