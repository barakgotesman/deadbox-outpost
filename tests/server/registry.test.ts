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

  it('starts the idle clock when the last player leaves', () => {
    let t = 0;
    const registry = new RoomRegistry({ now: () => t, random: Math.random, idleMs: 1000 });
    const room = registry.create()!;
    const handle = join(registry, room.code, 'Ana');
    t = 5000;
    registry.sweep();
    handle.disconnect();
    t = 5500;
    expect(registry.sweep()).toEqual([]);
    t = 6500;
    expect(registry.sweep()).toEqual([room.code]);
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
