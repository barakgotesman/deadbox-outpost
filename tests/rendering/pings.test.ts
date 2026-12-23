import { describe, expect, it } from 'vitest';
import { ARENA_HALF_SIZE } from '../../shared/config/game';
import { PING } from '../../shared/config/ping';
import { applyPing } from '../../shared/engine/pings';
import { createState } from '../../shared/state/createState';
import { step } from '../../shared/state/step';
import { EMPTY_INPUT, type GameEvent } from '../../shared/state/types';
import { eventSchema, inputSchema } from '../../shared/protocol/messages';
import { pingAlpha, ringPulse, wheelChoice } from '../../src/game/rendering/pingGeometry';

/**
 * The ping events in a list of events.
 * @param events Events to filter.
 * @returns Only the ping events.
 */
function pings(events: readonly GameEvent[]): Extract<GameEvent, { type: 'ping' }>[] {
  return events.filter((e): e is Extract<GameEvent, { type: 'ping' }> => e.type === 'ping');
}

describe('ping rule', () => {
  it('turns a request into an event for a teammate-filled match', () => {
    const s = createState(1, 2);
    applyPing(s, s.players[0], { kind: 'danger', x: 5, z: -3 }, 1 / 60);
    expect(pings(s.events)).toEqual([{ type: 'ping', player: 0, kind: 'danger', x: 5, z: -3 }]);
  });

  it('does nothing for a lone player: there is nobody to tell', () => {
    const s = createState(1, 1);
    applyPing(s, s.players[0], { kind: 'here', x: 1, z: 1 }, 1 / 60);
    expect(pings(s.events)).toHaveLength(0);
  });

  it('limits how often one player can ping, and lets them again after the cooldown', () => {
    const s = createState(1, 2);
    applyPing(s, s.players[0], { kind: 'here', x: 0, z: 0 }, 1 / 60);
    applyPing(s, s.players[0], { kind: 'here', x: 1, z: 1 }, 1 / 60);
    expect(pings(s.events)).toHaveLength(1);
    applyPing(s, s.players[0], null, PING.cooldownSec);
    applyPing(s, s.players[0], { kind: 'help', x: 2, z: 2 }, 1 / 60);
    expect(pings(s.events)).toHaveLength(2);
    // The other player has their own cooldown.
    applyPing(s, s.players[1], { kind: 'here', x: 0, z: 0 }, 1 / 60);
    expect(pings(s.events)).toHaveLength(3);
  });

  it('keeps the marker inside the arena and ignores a non-finite point', () => {
    const s = createState(1, 2);
    applyPing(s, s.players[0], { kind: 'here', x: 9999, z: -9999 }, 1 / 60);
    expect(pings(s.events)[0].x).toBe(ARENA_HALF_SIZE);
    expect(pings(s.events)[0].z).toBe(-ARENA_HALF_SIZE);
    s.players[0].pingCooldown = 0;
    applyPing(s, s.players[0], { kind: 'here', x: Number.NaN, z: 0 }, 1 / 60);
    expect(pings(s.events)).toHaveLength(1);
  });

  it('lets a downed player call for help but not one who is out for good', () => {
    const s = createState(1, 2);
    s.players[1].hp = 0;
    s.players[1].downed = true;
    applyPing(s, s.players[1], { kind: 'help', x: 1, z: 1 }, 1 / 60);
    expect(pings(s.events)).toHaveLength(1);
    s.players[0].hp = 0;
    s.players[0].downed = false;
    applyPing(s, s.players[0], { kind: 'help', x: 1, z: 1 }, 1 / 60);
    expect(pings(s.events)).toHaveLength(1);
  });

  it('is applied by the simulation step from a player input', () => {
    const s = createState(1, 2);
    step(s, [{ ...EMPTY_INPUT, ping: { kind: 'here', x: 4, z: 4 } }, EMPTY_INPUT], 1 / 60);
    expect(pings(s.events)).toHaveLength(1);
  });
});

describe('ping messages', () => {
  it('accepts a ping inside an input message and rejects a bad kind', () => {
    const base = { t: 'input', seq: 1, moveX: 0, moveZ: 0, aimX: 0, aimZ: 0, fire: false, weapon: null };
    expect(inputSchema.safeParse({ ...base, ping: { kind: 'danger', x: 1, z: 2 } }).success).toBe(true);
    expect(inputSchema.safeParse({ ...base, ping: null }).success).toBe(true);
    expect(inputSchema.safeParse(base).success).toBe(true);
    expect(inputSchema.safeParse({ ...base, ping: { kind: 'dance', x: 1, z: 2 } }).success).toBe(false);
    expect(inputSchema.safeParse({ ...base, ping: { kind: 'here', x: 'a', z: 2 } }).success).toBe(false);
  });

  it('accepts a ping event', () => {
    expect(eventSchema.safeParse({ type: 'ping', player: 1, kind: 'help', x: 3, z: 4 }).success).toBe(true);
    expect(eventSchema.safeParse({ type: 'ping', player: 1, kind: 'help', x: 3 }).success).toBe(false);
  });
});

describe('ping wheel and look', () => {
  it('chooses nothing near the centre and the right wedge elsewhere', () => {
    expect(wheelChoice(0, 0)).toBeNull();
    expect(wheelChoice(5, -5)).toBeNull();
    expect(wheelChoice(0, -80)).toBe('here');
    expect(wheelChoice(70, 50)).toBe('danger');
    expect(wheelChoice(-70, 50)).toBe('help');
  });

  it('fades only in the last second and is gone at the end of its life', () => {
    expect(pingAlpha(0)).toBe(1);
    expect(pingAlpha(PING.lifeSec - PING.fadeSec - 0.01)).toBe(1);
    expect(pingAlpha(PING.lifeSec - PING.fadeSec / 2)).toBeCloseTo(0.5);
    expect(pingAlpha(PING.lifeSec)).toBe(0);
  });

  it('pulses the ring outward and repeats', () => {
    const a = ringPulse(0);
    const b = ringPulse(0.4);
    expect(b.scale).toBeGreaterThan(a.scale);
    expect(b.opacity).toBeLessThan(a.opacity);
    // After one full period the ring starts over, small again.
    expect(ringPulse(1 / 1.4 + 0.001).scale).toBeLessThan(1.1);
  });
});
