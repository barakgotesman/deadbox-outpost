/** Anything with a Three.js-style `dispose()`. */
interface Disposable {
  dispose(): void;
}

/** Collects GPU resources so one `disposeAll()` releases geometries, materials and textures on teardown. */
export class Disposables {
  private readonly items: Disposable[] = [];

  /**
   * Registers a resource for later disposal.
   * @param item Geometry, material, texture, etc.
   * @returns The same item, for inline use.
   */
  track<T extends Disposable>(item: T): T {
    this.items.push(item);
    return item;
  }

  /** Disposes everything tracked so far and forgets it. */
  disposeAll(): void {
    for (const item of this.items) item.dispose();
    this.items.length = 0;
  }
}
