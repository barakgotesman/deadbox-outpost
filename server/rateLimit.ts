/**
 * Token-bucket rate limiter: allows a sustained rate plus a short burst. Used to drop floods of
 * messages from a misbehaving client without affecting normal play.
 */
export class TokenBucket {
  private tokens: number;
  private last: number;

  /**
   * @param ratePerSecond Tokens added per second (the sustained allowed rate).
   * @param burst Bucket size: how many messages can arrive back to back.
   * @param now Current time in milliseconds.
   */
  constructor(
    private readonly ratePerSecond: number,
    private readonly burst: number,
    now: number,
  ) {
    this.tokens = burst;
    this.last = now;
  }

  /**
   * Tries to spend one token.
   * @param now Current time in milliseconds.
   * @returns True if the message is allowed, false if it should be dropped.
   */
  take(now: number): boolean {
    const elapsed = Math.max(0, now - this.last) / 1000;
    this.last = now;
    this.tokens = Math.min(this.burst, this.tokens + elapsed * this.ratePerSecond);
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
}
