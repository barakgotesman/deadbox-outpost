import { BufferGeometry, Color, Float32BufferAttribute, type Material } from 'three';

/**
 * Pseudo-random value in [0,1) for an integer lattice point.
 * @param ix Lattice x.
 * @param iz Lattice z.
 */
function hash2(ix: number, iz: number): number {
  const s = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Smooth value noise in [0,1], used to tint the ground in large soft patches.
 * @param x World x scaled by feature size.
 * @param z World z scaled by feature size.
 */
export function valueNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const u = fx * fx * (3 - 2 * fx);
  const v = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/**
 * Three octaves of value noise, normalised to [0,1]: big soft shapes with finer variation on top.
 * @param x World x scaled by the largest feature size.
 * @param z World z scaled by the largest feature size.
 */
export function fbm(x: number, z: number): number {
  return (valueNoise(x, z) * 0.55 + valueNoise(x * 2.1 + 17, z * 2.1 - 5) * 0.3 + valueNoise(x * 4.3 - 9, z * 4.3 + 31) * 0.15);
}

/**
 * Hermite smooth step: 0 below `a`, 1 above `b`, smooth in between.
 * @param a Lower edge.
 * @param b Upper edge (greater than `a`).
 * @param x Value.
 */
export function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * Pushes every vertex of a non-indexed geometry by a small deterministic amount, so a low-poly rock is lumpy and not a
 * perfect solid. Vertices that share a position move together (they are hashed by position), so no cracks open up.
 * @param geo Non-indexed geometry (mutated).
 * @param amount Largest push as a fraction of the vertex's distance from the origin.
 * @param seed Different seeds give different lumps.
 * @returns The same geometry.
 */
export function roughen(geo: BufferGeometry, amount: number, seed: number): BufferGeometry {
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Round before hashing: duplicated vertices may differ in the last float digits.
    const h = hash2(Math.round(x * 100) + seed * 13.7, Math.round(y * 100) * 0.37 + Math.round(z * 100) * 1.91);
    const k = 1 + (h - 0.5) * 2 * amount;
    pos.setXYZ(i, x * k, y * k, z * k);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Paints each face of a geometry by which way it faces: upward faces take `top` (moss, sunlit leaves), sideways faces
 * `side`, downward faces `under` (shadowed). Faces are flat-shaded, so this gives every rock and tree crown the chunky
 * lit-from-above look without any texture. Colours multiply with per-instance colours, so use a material with
 * `vertexColors: true`.
 * @param source Geometry to paint; converted to non-indexed if needed.
 * @param top Colour of faces pointing up.
 * @param side Colour of faces pointing sideways.
 * @param under Colour of faces pointing down.
 * @returns A new geometry with a `color` attribute.
 */
export function tintByFacing(source: BufferGeometry, top: Color, side: Color, under: Color): BufferGeometry {
  const geo = source.index ? source.toNonIndexed() : source;
  const pos = geo.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const c = new Color();
  for (let i = 0; i + 2 < pos.count; i += 3) {
    const ax = pos.getX(i + 1) - pos.getX(i);
    const ay = pos.getY(i + 1) - pos.getY(i);
    const az = pos.getZ(i + 1) - pos.getZ(i);
    const bx = pos.getX(i + 2) - pos.getX(i);
    const bz = pos.getZ(i + 2) - pos.getZ(i);
    const by = pos.getY(i + 2) - pos.getY(i);
    // Face normal y component, from the cross product of two edges.
    const nx = ay * bz - az * by;
    const ny = az * bx - ax * bz;
    const nz = ax * by - ay * bx;
    const len = Math.hypot(nx, ny, nz) || 1;
    const facing = ny / len;
    c.copy(side).lerp(top, smoothstep(0.2, 0.85, facing)).lerp(under, smoothstep(0.05, 0.65, -facing));
    for (let k = 0; k < 3; k++) {
      colors[(i + k) * 3] = c.r;
      colors[(i + k) * 3 + 1] = c.g;
      colors[(i + k) * 3 + 2] = c.b;
    }
  }
  geo.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geo;
}

/** Shared clock for every swaying material: the world sets `WIND.time.value` once a frame. */
export const WIND = { time: { value: 0 } };

/**
 * Makes an instanced material sway in the wind: vertices move sideways in proportion to their height, with a phase taken
 * from each instance's position so neighbours do not move in lockstep. Only the camera-facing render sways; the shadow
 * map keeps the resting shape, which is too small a difference to notice.
 * @param material Lambert (or similar) material used by an InstancedMesh.
 * @param amplitude Sideways swing per metre of height.
 * @param speed Sway rate (radians per second).
 */
export function addWind(material: Material, amplitude: number, speed = 1.6): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = WIND.time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWindTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
#ifdef USE_INSTANCING
  float windPhase = instanceMatrix[3].x * 0.55 + instanceMatrix[3].z * 0.4;
  float windSway = sin(uWindTime * ${speed.toFixed(2)} + windPhase) + 0.5 * sin(uWindTime * ${(speed * 2.3).toFixed(2)} + windPhase * 1.7);
  float windH = max(transformed.y, 0.0);
  transformed.x += windSway * ${amplitude.toFixed(3)} * windH;
  transformed.z += windSway * ${(amplitude * 0.6).toFixed(3)} * windH;
#endif`,
      );
  };
  // Materials with different swing strengths are different programs.
  material.customProgramCacheKey = () => `wind-${amplitude}-${speed}`;
}
