import { NET } from '../config/net';
import type { RoomListing } from '../protocol/messages';
import { Room } from './room';

/** Options for {@link RoomRegistry}. */
export interface RoomRegistryOptions {
  /** Clock in milliseconds (passed to every room). */
  now: () => number;
  /** Random source in [0, 1) for room codes and match seeds. */
  random: () => number;
  /** Most rooms open at once. */
  maxRooms?: number;
  /** An empty room is deleted after this long (ms). */
  idleMs?: number;
}

/** A room plus the time it was last seen with nobody in it (null while occupied). */
interface Entry {
  room: Room;
  emptySince: number | null;
}

/**
 * Many independent rooms keyed by their code, for a server that hosts games for anyone with a code
 * (the cloud room server). It knows nothing about sockets or HTTP: the server creates rooms, looks them
 * up by code, ticks them all from one loop and sweeps away the ones nobody uses.
 */
export class RoomRegistry {
  readonly maxRooms: number;
  private readonly idleMs: number;
  private readonly now: () => number;
  private readonly random: () => number;
  private readonly rooms = new Map<string, Entry>();

  /**
   * @param options Clock, random source and limits.
   */
  constructor(options: RoomRegistryOptions) {
    this.now = options.now;
    this.random = options.random;
    this.maxRooms = options.maxRooms ?? NET.cloudMaxRooms;
    this.idleMs = options.idleMs ?? NET.cloudRoomIdleMs;
  }

  /** Number of open rooms. */
  get size(): number {
    return this.rooms.size;
  }

  /**
   * Opens a new empty room with a code no other open room uses. It counts as idle until someone joins,
   * so a room that is created and never used is swept like any other.
   * @param listed False for a private room (joinable by code, hidden from {@link list}).
   * @returns The room, or null when the registry is full or no free code was found.
   */
  create(listed = true): Room | null {
    if (this.rooms.size >= this.maxRooms) return null;
    // Codes are random; with a few rooms out of ~1M codes a clash is rare, so a handful of tries is plenty.
    for (let attempt = 0; attempt < 10; attempt++) {
      // When the host leaves, the room is gone for good: its code must not hand a stranger a fresh room.
      // Deleting from the map while `tick` iterates it is safe (Map iteration tolerates deletes).
      const room: Room = new Room({ now: this.now, random: this.random, onHostLeft: () => this.remove(room) });
      if (this.rooms.has(room.code)) continue;
      room.listed = listed;
      this.rooms.set(room.code, { room, emptySince: this.now() });
      return room;
    }
    return null;
  }

  /**
   * Deletes a room, if it is still the one registered under its code.
   * @param room The room.
   */
  private remove(room: Room): void {
    if (this.rooms.get(room.code)?.room === room) this.rooms.delete(room.code);
  }

  /**
   * Finds an open room.
   * @param code Room code, any letter case.
   * @returns The room, or undefined.
   */
  get(code: string): Room | undefined {
    return this.rooms.get(code.toUpperCase())?.room;
  }

  /**
   * Lists the public rooms that have a host, for the Browse rooms page.
   * @returns One listing per public room, joinable ones first.
   */
  list(): RoomListing[] {
    const out: RoomListing[] = [];
    for (const e of this.rooms.values()) {
      const l = e.room.listed ? e.room.listing() : null;
      if (l) out.push(l);
    }
    return out.sort((a, b) => Number(b.open) - Number(a.open));
  }

  /**
   * Runs one simulation tick in every room.
   * @param dt Tick length in seconds.
   */
  tick(dt: number): void {
    for (const e of this.rooms.values()) e.room.tick(dt);
  }

  /**
   * Deletes rooms that have had nobody in them (not even a player inside the reconnect grace) for
   * longer than the idle limit.
   * @returns The codes that were removed.
   */
  sweep(): string[] {
    const t = this.now();
    const removed: string[] = [];
    for (const [code, e] of this.rooms) {
      if (e.room.size > 0) {
        e.emptySince = null;
        continue;
      }
      e.emptySince ??= t;
      if (t - e.emptySince >= this.idleMs) {
        this.rooms.delete(code);
        removed.push(code);
      }
    }
    return removed;
  }
}
