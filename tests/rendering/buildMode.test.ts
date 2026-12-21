import { describe, expect, it, vi } from 'vitest';
import { snapToGrid } from '../../shared/engine/structures';
import { createState } from '../../shared/state/createState';
import type { GameState, Structure } from '../../shared/state/types';
import { BuildMode } from '../../src/game/rendering/buildMode';
import type { GhostSink } from '../../src/game/rendering/ghostTypes';

/**
 * A quiet Defence state with no structures standing.
 * @returns The state.
 */
function bare(): GameState {
  const s = createState(9, 1, 'defence');
  s.structures = [];
  s.barrels = [];
  return s;
}

/**
 * A stand-in for the ghost view that records what it was told.
 * @returns The stub and its spies.
 */
function ghostStub(): { ghost: GhostSink; hide: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> } {
  const hide = vi.fn();
  const update = vi.fn();
  return { ghost: { hide, update }, hide, update };
}

/**
 * Puts a barricade next to the player and returns it.
 * @param s State to add it to.
 * @param owner Player id that owns it.
 */
function addBarricade(s: GameState, owner: number): Structure {
  const p = s.players[0];
  const st = { id: 500, kind: 'barricade', x: p.x + 4, z: p.z, hp: 10, maxHp: 10, radius: 0.5, owner } as unknown as Structure;
  s.structures.push(st);
  return st;
}

describe('BuildMode', () => {
  it('does nothing without a tool: no ghost, no command', () => {
    const s = bare();
    const mode = new BuildMode();
    const { ghost, hide } = ghostStub();
    mode.update(s, s.players[0], { x: 0, z: 0 }, false, ghost);
    expect(hide).toHaveBeenCalled();
    expect(mode.getGhost()).toBeNull();
    expect(mode.command(true, true, 1)).toBeNull();
  });

  it('shows a valid ghost on free ground and places exactly there when pressed', () => {
    const s = bare();
    const p = s.players[0];
    const mode = new BuildMode();
    const { ghost, update } = ghostStub();
    mode.setTool('barricade');
    mode.update(s, p, { x: p.x + 3, z: p.z }, false, ghost);
    const g = mode.getGhost();
    expect(g).toMatchObject({ valid: true, reason: null, x: snapToGrid(p.x + 3) });
    expect(update).toHaveBeenCalled();
    expect(mode.command(true, true, 1)).toEqual({ kind: 'place', structure: 'barricade', x: g!.x, z: g!.z });
    expect(mode.command(false, false, 1)).toBeNull();
  });

  it('refuses to place where the shared rules say no (too far away)', () => {
    const s = bare();
    const p = s.players[0];
    const mode = new BuildMode();
    mode.setTool('barricade');
    mode.update(s, p, { x: p.x + 500, z: p.z }, false, ghostStub().ghost);
    expect(mode.getGhost()).toMatchObject({ valid: false });
    expect(mode.command(true, true, 1)).toBeNull();
  });

  it('pins the ghost to a touch point until the tool is dropped', () => {
    const s = bare();
    const p = s.players[0];
    const mode = new BuildMode();
    mode.setTool('barricade');
    mode.setPin({ x: p.x + 2, z: p.z + 2 });
    mode.update(s, p, { x: p.x + 400, z: p.z }, false, ghostStub().ghost);
    expect(mode.getGhost()).toMatchObject({ valid: true, x: snapToGrid(p.x + 2) });
    mode.setTool(null);
    mode.setTool('barricade');
    mode.update(s, p, { x: p.x + 400, z: p.z }, false, ghostStub().ghost);
    expect(mode.getGhost()).toMatchObject({ valid: false });
  });

  it('repairs the structure under the pointer, no faster than the repair interval', () => {
    const s = bare();
    const st = addBarricade(s, 0);
    const mode = new BuildMode();
    mode.setTool('repair');
    mode.update(s, s.players[0], { x: st.x, z: st.z }, false, ghostStub().ghost);
    expect(mode.getFocus()).toBe(st.id);
    expect(mode.command(true, false, 10)).toEqual({ kind: 'repair', id: st.id });
    expect(mode.command(true, false, 10.1)).toBeNull();
    expect(mode.command(true, false, 10.3)).toEqual({ kind: 'repair', id: st.id });
  });

  it('sells only on a fresh click, and only the player\'s own structures', () => {
    const s = bare();
    const own = addBarricade(s, 0);
    const mode = new BuildMode();
    mode.setTool('sell');
    mode.update(s, s.players[0], { x: own.x, z: own.z }, false, ghostStub().ghost);
    expect(mode.command(true, false, 1)).toBeNull();
    expect(mode.command(true, true, 1)).toEqual({ kind: 'sell', id: own.id });

    own.owner = 3;
    mode.update(s, s.players[0], { x: own.x, z: own.z }, false, ghostStub().ghost);
    expect(mode.getFocus()).toBeNull();
    expect(mode.command(true, true, 1)).toBeNull();
  });

  it('hides the ghost while paused, in Classic and when the player is dead', () => {
    const mode = new BuildMode();
    mode.setTool('barricade');
    const s = bare();
    const a = ghostStub();
    mode.update(s, s.players[0], { x: 0, z: 0 }, true, a.ghost);
    expect(a.hide).toHaveBeenCalled();

    const classic = createState(9, 1, 'classic');
    const b = ghostStub();
    mode.update(classic, classic.players[0], { x: 0, z: 0 }, false, b.ghost);
    expect(b.hide).toHaveBeenCalled();

    s.players[0].hp = 0;
    const c = ghostStub();
    mode.update(s, s.players[0], { x: 0, z: 0 }, false, c.ghost);
    expect(c.hide).toHaveBeenCalled();
  });
});
