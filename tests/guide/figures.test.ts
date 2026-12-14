import { describe, expect, it } from 'vitest';
import { ENEMIES, WEAPON_ORDER } from '../../shared/config/game';
import { STRUCTURE_ORDER } from '../../shared/config/defence';
import { ENEMY_GUIDE, STRUCTURE_GUIDE, WEAPON_GUIDE } from '../../src/features/guide/content';
import { projectBoxes, type PosedBox } from '../../src/features/guide/figure3d';
import { ENEMY_VIEW, GUN_VIEW, STRUCTURE_CAM, enemyBoxes, gunBoxes, houseBoxes, structureBoxes } from '../../src/features/guide/figures';
import { WEAPON_PARTS } from '../../src/game/rendering/weaponParts';

const AXES: PosedBox['axes'] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

/**
 * A unit cube at a position.
 * @param z Centre z.
 * @param color Colour.
 * @returns The box.
 */
const cube = (z: number, color = 0x808080): PosedBox => ({ center: [0, 0, z], axes: AXES, size: [1, 1, 1], color });

describe('projectBoxes', () => {
  it('shows one face of a cube seen straight on, and a roof once the camera is raised', () => {
    expect(projectBoxes([cube(0)], { yaw: 0, pitch: 0 }).faces).toHaveLength(1);
    expect(projectBoxes([cube(0)], { yaw: 0, pitch: 0.4 }).faces).toHaveLength(2);
    // From a corner (yaw and pitch both set) three faces are visible.
    expect(projectBoxes([cube(0)], { yaw: 0.6, pitch: 0.4 }).faces).toHaveLength(3);
  });

  it('draws far boxes before near ones', () => {
    const near = cube(5, 0xff0000);
    const far = cube(-5, 0x0000ff);
    const { faces } = projectBoxes([near, far], { yaw: 0, pitch: 0 });
    // The camera sits on +Z, so the far (blue) box must be drawn first and the near (red) one last.
    expect(faces[0].fill).toMatch(/^rgb\(0, 0, /);
    expect(faces[faces.length - 1].fill).toMatch(/^rgb\(\d+, 0, 0\)$/);
  });

  it('returns safe bounds for nothing to draw', () => {
    const fig = projectBoxes([], ENEMY_VIEW);
    expect(fig.faces).toHaveLength(0);
    expect(Number.isFinite(fig.bounds.maxX)).toBe(true);
  });
});

describe('guide figures', () => {
  it('builds a finite, drawable model for every enemy kind', () => {
    for (const kind of Object.keys(ENEMIES) as (keyof typeof ENEMIES)[]) {
      const boxes = enemyBoxes(kind);
      expect(boxes.length).toBeGreaterThan(3);
      const { faces, bounds } = projectBoxes(boxes, ENEMY_VIEW);
      expect(faces.length).toBeGreaterThan(boxes.length);
      for (const v of Object.values(bounds)) expect(Number.isFinite(v)).toBe(true);
      // Taller than wide-ish and not collapsed to a point.
      expect(bounds.maxY - bounds.minY).toBeGreaterThan(1);
    }
  });

  it('builds every gun from the shared part list', () => {
    for (const id of WEAPON_ORDER) {
      expect(gunBoxes(id)).toHaveLength(WEAPON_PARTS[id].length);
      expect(projectBoxes(gunBoxes(id), GUN_VIEW).faces.length).toBeGreaterThan(0);
    }
  });

  it('points the barrel to the right of the screen', () => {
    // A gun is longest along +Z; with GUN_VIEW that axis must run left to right.
    const { bounds } = projectBoxes(gunBoxes('shotgun'), GUN_VIEW);
    expect(bounds.maxX - bounds.minX).toBeGreaterThan(bounds.maxY - bounds.minY);
  });
});

describe('guide content', () => {
  it('has text for every weapon and every enemy', () => {
    for (const id of WEAPON_ORDER) expect(WEAPON_GUIDE[id].tips.length).toBeGreaterThan(20);
    for (const kind of Object.keys(ENEMIES) as (keyof typeof ENEMIES)[]) expect(ENEMY_GUIDE[kind].tips.length).toBeGreaterThan(20);
  });
});

describe('Defence guide content', () => {
  it('draws every buildable structure and the base from the shared part lists', () => {
    for (const kind of STRUCTURE_ORDER) {
      expect(structureBoxes(kind).length).toBeGreaterThan(2);
      expect(projectBoxes(structureBoxes(kind), STRUCTURE_CAM).faces.length).toBeGreaterThan(0);
    }
    expect(projectBoxes(houseBoxes(), STRUCTURE_CAM).faces.length).toBeGreaterThan(20);
  });

  it('keeps barricades lower than the turrets that shoot over them', () => {
    /**
     * Height of a model: the top of its highest box.
     * @param boxes Boxes of the model.
     * @returns Height in meters.
     */
    const top = (boxes: ReturnType<typeof structureBoxes>): number => Math.max(...boxes.map((b) => b.center[1] + b.size[1] / 2));
    expect(top(structureBoxes('barricade'))).toBeLessThan(top(structureBoxes('mgTurret')) - 0.5);
    expect(top(structureBoxes('barricade'))).toBeLessThan(top(structureBoxes('rocketTurret')) - 0.5);
  });

  it('has text for every structure and the base', () => {
    for (const kind of [...STRUCTURE_ORDER, 'base' as const]) expect(STRUCTURE_GUIDE[kind].tips.length).toBeGreaterThan(20);
  });
});
