import {
  Color,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  type CanvasTexture,
} from 'three';
import { ARENA_HALF_SIZE } from '../../../shared/config/game';
import { ARENA, OBSTACLES } from '../../../shared/engine/arena';
import type { Disposables } from './disposables';
import { makeInstanced } from './staticInstances';
import { createCloudTexture, createGrassTexture, createPatchTexture, createSmokeTexture } from './textures';
import { fbm, smoothstep, valueNoise } from './terrainShading';

/** Side of the ground plane (m). The camera never sees past the forest, which ends well inside it. */
const GROUND_SIZE = 300;
/** Segments per side: about 1.7 m per cell, fine enough for the soft colour patches (7 m and larger) to read as shapes. */
const GROUND_SEGMENTS = 180;
/** Metres one tile of the cloud texture covers. */
const CLOUD_TILE = 90;
/** Drift of the cloud shadows (tiles per second). */
const CLOUD_DRIFT = { x: 0.0042, z: -0.0019 };

/** The ground layers of the world and the per-frame work they need. */
export interface GroundLayers {
  group: Group;
  /** Moves the cloud shadows. @param time Animation clock in seconds. */
  update(time: number): void;
  /** Night has no clouds to cast shadows. @param night True while the run is at night. */
  setNight(night: boolean): void;
}

/**
 * Writes the ground tint of a point into `out`: broad light and dark swells, dry yellow and lush deep-green patches, and a
 * darker, slightly cooler tone toward the rock border and beyond it, where the forest floor lies in shade.
 * @param x World x.
 * @param z World z.
 * @param out Receives linear r, g, b multipliers for the grass texture.
 */
function groundTint(x: number, z: number, out: [number, number, number]): void {
  const half = ARENA_HALF_SIZE;
  const edge = smoothstep(half - 11, half + 3, Math.max(Math.abs(x), Math.abs(z)));
  const big = fbm(x / 26, z / 26);
  const mid = valueNoise(x / 7 + 11, z / 7 - 3);
  const dry = smoothstep(0.58, 0.78, valueNoise(x / 15 + 40, z / 15 - 9));
  const lush = smoothstep(0.58, 0.78, valueNoise(x / 19 - 70, z / 19 + 20));
  const b = (0.7 + big * 0.5 + (mid - 0.5) * 0.14) * (1 - 0.45 * edge);
  out[0] = b * (0.98 + dry * 0.32 - lush * 0.14 - edge * 0.14);
  out[1] = b * (1.04 + dry * 0.06 + lush * 0.02);
  out[2] = b * (0.74 - dry * 0.16 + lush * 0.04 - edge * 0.02);
}

/**
 * Builds the ground: a grass plane tinted by large soft patches, pebbly dirt and gravel patches, soft shade under every
 * tree and rock, and slow cloud shadows drifting over everything. Visuals only.
 * @param d Disposal registry.
 * @returns The ground group and its per-frame update.
 */
export function buildGround(d: Disposables): GroundLayers {
  const group = new Group();

  // --- Grass plane with baked colour variation. ---
  const grass = d.track(createGrassTexture());
  grass.repeat.set(GROUND_SIZE / 6, GROUND_SIZE / 6);
  const groundGeo = new PlaneGeometry(GROUND_SIZE, GROUND_SIZE, GROUND_SEGMENTS, GROUND_SEGMENTS).rotateX(-Math.PI / 2);
  const pos = groundGeo.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const tint: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < pos.count; i++) {
    groundTint(pos.getX(i), pos.getZ(i), tint);
    colors[i * 3] = tint[0];
    colors[i * 3 + 1] = tint[1];
    colors[i * 3 + 2] = tint[2];
  }
  groundGeo.setAttribute('color', new Float32BufferAttribute(colors, 3));
  const ground = new Mesh(d.track(groundGeo), d.track(new MeshLambertMaterial({ map: grass, vertexColors: true })));
  ground.receiveShadow = true;
  group.add(ground);

  // --- Dirt and gravel patches: pebbly decals just above the grass. They draw first among the see-through layers, so the
  // shade and cloud shadows below fall on them too. ---
  const tmp = new Color();
  const patchMat = new MeshBasicMaterial({ map: d.track(createPatchTexture()), transparent: true, depthWrite: false });
  const patches = makeInstanced(
    d,
    new PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    patchMat,
    ARENA.patches.length,
    (i, o) => {
      const p = ARENA.patches[i];
      o.position.set(p.x, 0.012, p.z);
      o.rotation.y = p.rotation;
      o.scale.set(p.rx * 2.2, 1, p.rz * 2.2);
      return tmp.set(p.kind === 'dirt' ? 0xa07848 : 0x9c988c);
    },
    false,
  );
  patches.receiveShadow = false;
  patches.renderOrder = -3;
  group.add(patches);

  // --- Soft ground shade under every tree and rock: a permanent dark pool, pushed a little away from the sun. ---
  const shades: { x: number; z: number; size: number }[] = [];
  for (const o of OBSTACLES) {
    // Trees get a wide canopy pool; rocks and outcrops a tighter contact shadow.
    const size = o.kind === 'tree' ? 5 + o.variant * 1.6 : o.radius * 2.9;
    shades.push({ x: o.x + size * 0.07, z: o.z - size * 0.05, size });
  }
  const shadeMat = new MeshBasicMaterial({
    map: d.track(createSmokeTexture()),
    color: 0x0b1608,
    transparent: true,
    opacity: 0.4,
    depthWrite: false,
  });
  const shade = makeInstanced(
    d,
    new PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    shadeMat,
    shades.length,
    (i, o) => {
      const s = shades[i];
      o.position.set(s.x, 0.016, s.z);
      o.scale.set(s.size, 1, s.size);
      return null;
    },
    false,
  );
  shade.receiveShadow = false;
  shade.renderOrder = -2;
  group.add(shade);

  // --- Cloud shadows: one big translucent plane whose texture slides across the arena. ---
  const cloudTex: CanvasTexture = d.track(createCloudTexture());
  cloudTex.repeat.set(GROUND_SIZE / CLOUD_TILE, GROUND_SIZE / CLOUD_TILE);
  const cloud = new Mesh(
    d.track(new PlaneGeometry(GROUND_SIZE, GROUND_SIZE).rotateX(-Math.PI / 2)),
    d.track(new MeshBasicMaterial({ map: cloudTex, color: 0x06140a, transparent: true, opacity: 0.3, depthWrite: false })),
  );
  cloud.position.y = 0.02;
  cloud.renderOrder = -1;
  group.add(cloud);

  return {
    group,
    update(time: number): void {
      cloudTex.offset.set(time * CLOUD_DRIFT.x, time * CLOUD_DRIFT.z);
    },
    setNight(night: boolean): void {
      cloud.visible = !night;
    },
  };
}
