import { describe, expect, it } from 'vitest';
import { NET } from '../../shared/config/net';
import { RoomRegistry } from '../../shared/room/registry';
import type { Connection } from '../../shared/room/room';

/**
 * A deterministic random source: cycles through the given values.
 * @param values Values in [0, 1).
 * @returns The source.
 */
function cycle(values: number[]): () => number {
  let i = 0;
  return () => values[i++ % values.length];
}

/** A connection that discards everything (the registry tests only care about membership). */
const quiet: Connection = { send: () => undefined, close: () => undefined };

/**
 * Joins a room as a named player.
 * @param registry The registry.
 * @param code Room code.
 * @param name Display name.
 * @returns The client handle.
 */
function join(registry: RoomRegistry, code: string, name: string) {
  const handle = registry.get(code)!.connect(quiet);
  handle.receive(JSON.stringify({ t: 'hello', v: NET.protocolVersion, name }));
  return handle;
}

describe('RoomRegistry', () => {
  it('gives every room a different code, even when the random source repeats', () => {
    // The first two codes are identical (all zeros); the registry must retry for the second room.
    const registry = new RoomRegistry({ now: () => 0, random: cycle([0, 0, 0, 0, 0, 0, 0, 0, 0.5, 0.5, 0.5, 0.5]) });
    const a = registry.create();
    const b = registry.create();
    expect(a && b).toBeTruthy();
    expect(a!.code).not.toBe(b!.code);
    expect(registry.get(a!.code.toLowerCase())).toBe(a);
  });

  it('refuses new rooms when full', () => {
    const registry = new RoomRegistry({ now: () => 0, random: Math.random, maxRooms: 2 });
    expect(registry.create()).not.toBeNull();
    expect(registry.create()).not.toBeNull();
    expect(registry.create()).toBeNull();
  });

  it('sweeps rooms that stay empty past the idle limit, but keeps occupied ones', () => {
    let t = 0;
    const registry = new RoomRegistry({ now: () => t, random: Math.random, idleMs: 1000 });
    const unused = registry.create()!;
    const used = registry.create()!;
    join(registry, used.code, 'Ana');
    t = 999;
    expect(registry.sweep()).toEqual([]);
    t = 1000;
    expect(registry.sweep()).toEqual([unused.code]);
    expect(registry.get(used.code)).toBe(used);
  });

  it('deletes a room as soon as its host leaves, so the code stops working', () => {
    const registry = new RoomRegistry({ now: () => 0, random: Math.random });
    const room = registry.create()!;
    const host = join(registry, room.code, 'Ana');
    join(registry, room.code, 'Ben');
    host.receive(JSON.stringify({ t: 'start' }));
    // Mid-match a dropped connection might come back, so the room waits out the reconnect grace...
    host.disconnect();
    expect(registry.get(room.code)).toBe(room);
    // ...but a deliberate leave (Leave button or closing the tab) ends it at once.
    const other = registry.create()!;
    const otherHost = join(registry, other.code, 'Cy');
    join(registry, other.code, 'Dee');
    otherHost.receive(JSON.stringify({ t: 'start' }));
    otherHost.receive(JSON.stringify({ t: 'leave' }));
    expect(registry.get(other.code)).toBeUndefined();
  });

  it('deletes a room when the host drops out of the lobby', () => {
    const registry = new RoomRegistry({ now: () => 0, random: Math.random });
    const room = registry.create()!;
    join(registry, room.code, 'Ana').disconnect();
    expect(registry.get(room.code)).toBeUndefined();
  });

  it('lists public rooms that have a host, and hides private ones', () => {
    const registry = new RoomRegistry({ now: () => 0, random: Math.random });
    const pub = registry.create(true)!;
    const priv = registry.create(false)!;
    registry.create(true); // nobody inside yet: not listed
    join(registry, pub.code, 'Ana');
    join(registry, priv.code, 'Ben');
    const list = registry.list();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ code: pub.code, hostName: 'Ana', players: 1, open: true, phase: 'lobby' });
  });
});
