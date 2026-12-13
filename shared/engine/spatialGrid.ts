/** Uniform grid for neighbour queries; rebuilt every tick so zombie separation stays near O(n). */
export class SpatialGrid {
  private readonly cells = new Map<number, number[]>();

  /**
   * @param cellSize Edge length of a grid cell in meters.
   */
  constructor(private readonly cellSize: number) {}

  /**
   * Packs a cell coordinate pair into one number key.
   * @param cx Cell x.
   * @param cz Cell z.
   */
  private key(cx: number, cz: number): number {
    // Offset keeps negatives positive; the arena is far smaller than 1024 cells wide.
    return (cx + 1024) * 4096 + (cz + 1024);
  }

  /** Empties all buckets but keeps them allocated for reuse. */
  clear(): void {
    for (const bucket of this.cells.values()) bucket.length = 0;
  }

  /**
   * Inserts an item index at a position.
   * @param index Caller-defined index.
   * @param x World x.
   * @param z World z.
   */
  insert(index: number, x: number, z: number): void {
    const k = this.key(Math.floor(x / this.cellSize), Math.floor(z / this.cellSize));
    let bucket = this.cells.get(k);
    if (!bucket) {
      bucket = [];
      this.cells.set(k, bucket);
    }
    bucket.push(index);
  }

  /**
   * Calls `fn` for every index in the 3x3 cells around a position.
   * @param x World x.
   * @param z World z.
   * @param fn Visitor called with each stored index.
   */
  forNeighbours(x: number, z: number, fn: (index: number) => void): void {
    const cx = Math.floor(x / this.cellSize);
    const cz = Math.floor(z / this.cellSize);
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        const bucket = this.cells.get(this.key(cx + i, cz + j));
        if (!bucket) continue;
        for (let n = 0; n < bucket.length; n++) fn(bucket[n]);
      }
    }
  }
}
