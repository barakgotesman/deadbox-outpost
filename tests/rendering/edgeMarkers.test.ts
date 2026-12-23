import { describe, expect, it } from 'vitest';
import { createState } from '../../shared/state/createState';
import { edgePosition } from '../../src/game/rendering/edgePosition';
import { followTarget } from '../../src/game/rendering/cameraTarget';
import { splitNotice } from '../../src/features/hud/noticeText';
import { buildHudSnapshot } from '../../src/game/session/hudSnapshot';

const W = 1000;
const H = 600;

describe('edge markers', () => {
  it('shows nothing for a teammate who is on screen', () => {
    expect(edgePosition(500, 300, W, H)).toBeNull();
    expect(edgePosition(60, 60, W, H)).toBeNull();
  });

  it('puts the marker on the border, in the direction of the teammate', () => {
    const right = edgePosition(2000, 300, W, H);
    expect(right).not.toBeNull();
    expect(right!.x).toBeGreaterThan(W - 60);
    expect(right!.y).toBeCloseTo(300);
    expect(right!.angle).toBeCloseTo(0);
    const up = edgePosition(500, -900, W, H);
    expect(up!.y).toBeLessThan(60);
    expect(up!.x).toBeCloseTo(500);
    expect(up!.angle).toBeCloseTo(-Math.PI / 2);
  });

  it('keeps diagonal markers inside the view, along the line to the teammate', () => {
    const m = edgePosition(3000, 2000, W, H)!;
    expect(m.x).toBeLessThanOrEqual(W);
    expect(m.y).toBeLessThanOrEqual(H);
    expect(m.x).toBeGreaterThan(0);
    expect(m.y).toBeGreaterThan(0);
    // Same direction as centre -> teammate.
    expect(Math.atan2(m.y - H / 2, m.x - W / 2)).toBeCloseTo(Math.atan2(2000 - H / 2, 3000 - W / 2));
  });

  it('does not blow up for a teammate exactly at the centre of an edge', () => {
    const m = edgePosition(500, -50, W, H)!;
    expect(Number.isFinite(m.x) && Number.isFinite(m.y)).toBe(true);
  });
});

describe('camera and downed state', () => {
  it('keeps the camera on the local player while up and while downed', () => {
    const s = createState(1, 2);
    expect(followTarget(s, 1).id).toBe(1);
    s.players[1].hp = 0;
    s.players[1].downed = true;
    expect(followTarget(s, 1).id).toBe(1);
  });

  it('follows a teammate only once the local player is out for good', () => {
    const s = createState(1, 2);
    s.players[1].hp = 0;
    s.players[1].downed = false;
    expect(followTarget(s, 1).id).toBe(0);
  });

  it('marks a downed player as downed and not spectating anyone', () => {
    const s = createState(1, 2);
    s.players[1].hp = 0;
    s.players[1].downed = true;
    const snap = buildHudSnapshot(s, 1, (id) => `P${id}`, null);
    expect(snap.localDowned).toBe(true);
    expect(snap.spectating).toBeNull();
    expect(snap.localAlive).toBe(false);
  });

  it('spectates a teammate when out for good', () => {
    const s = createState(1, 2);
    s.players[1].hp = 0;
    s.players[1].downed = false;
    const snap = buildHudSnapshot(s, 1, (id) => `P${id}`, null);
    expect(snap.localDowned).toBe(false);
    expect(snap.spectating).toBe('P0');
  });
});

describe('unlock banner text', () => {
  it('splits a headline from its detail', () => {
    expect(splitNotice('MINIGUN UNLOCKED - equipped (slot 4)')).toEqual({ title: 'MINIGUN UNLOCKED', detail: 'equipped (slot 4)' });
    expect(splitNotice('WAVE 3 - HOLD THE LINE')).toEqual({ title: 'WAVE 3', detail: 'HOLD THE LINE' });
    expect(splitNotice('GAME OVER')).toEqual({ title: 'GAME OVER', detail: '' });
  });
});
