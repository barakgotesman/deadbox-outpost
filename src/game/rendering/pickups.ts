import { BoxGeometry, Color, CylinderGeometry, DynamicDrawUsage, InstancedMesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, type Scene } from 'three';
import { LOOT, PICKUPS } from '../../../shared/config/game';
import type { Pickup, PickupKind } from '../../../shared/state/types';
import type { Disposables } from './disposables';

/** Max pickups drawn (the simulation caps well below this). */
const CAPACITY = 40;
const dummy = new Object3D();
const tint = new Color();

/** Look of each pickup kind: body colour, emblem colour, glow disc colour, and a size factor. */
const LOOKS: Readonly<Record<PickupKind, { body: number; mark: number; glow: number; size: number }>> = {
  health: { body: 0xe9ece4, mark: 0xe02b2b, glow: 0x4cff6a, size: 1 },
  ammo: { body: 0x5f6e35, mark: 0xf2c230, glow: 0xffd84a, size: 1 },
  cash: { body: 0x2c6b38, mark: 0xffd23a, glow: 0xffe066, size: 0.95 },
  build: { body: 0x35527d, mark: 0xff8a2a, glow: 0x4ad8ff, size: 1.25 },
};

/** Which colour a model part takes: the kind's body or emblem colour, or a fixed hex. */
type PartColor = 'body' | 'mark' | number;

/** One box of a pickup model, in the crate's local space (hover and spin are applied on top). */
interface Part {
  size: readonly [number, number, number];
  pos: readonly [number, number, number];
  color: PartColor;
  /** Drawn unlit so it glows (the emblem and lights). */
  glow?: boolean;
}

/** A hard-wearing field crate shared by every kind: dark lid band and base, corner guards, a latch and a carry handle. */
const CRATE: readonly Part[] = [
  { size: [0.74, 0.34, 0.5], pos: [0, 0, 0], color: 'body' },
  { size: [0.78, 0.1, 0.54], pos: [0, 0.2, 0], color: 0x2b2e32 },
  { size: [0.78, 0.07, 0.54], pos: [0, -0.2, 0], color: 0x2b2e32 },
  // Steel corner guards.
  { size: [0.1, 0.46, 0.1], pos: [-0.36, 0, -0.24], color: 0x3a3e43 },
  { size: [0.1, 0.46, 0.1], pos: [0.36, 0, -0.24], color: 0x3a3e43 },
  { size: [0.1, 0.46, 0.1], pos: [-0.36, 0, 0.24], color: 0x3a3e43 },
  { size: [0.1, 0.46, 0.1], pos: [0.36, 0, 0.24], color: 0x3a3e43 },
  // Latch on the front and a carry handle on top.
  { size: [0.14, 0.12, 0.05], pos: [0, 0.12, 0.27], color: 0xe0b020 },
  { size: [0.06, 0.1, 0.06], pos: [-0.16, 0.3, 0], color: 0x3a3e43 },
  { size: [0.06, 0.1, 0.06], pos: [0.16, 0.3, 0], color: 0x3a3e43 },
  { size: [0.38, 0.05, 0.07], pos: [0, 0.36, 0], color: 0x3a3e43 },
];

/** Emblem on the front face and lid of each kind (raised, glowing blocks). */
const EMBLEM: Readonly<Record<PickupKind, readonly Part[]>> = {
  // A red cross on the front and on the lid.
  health: [
    { size: [0.26, 0.08, 0.05], pos: [0, -0.02, 0.27], color: 'mark', glow: true },
    { size: [0.08, 0.26, 0.05], pos: [0, -0.02, 0.27], color: 'mark', glow: true },
    { size: [0.2, 0.03, 0.07], pos: [0, 0.255, -0.14], color: 'mark', glow: true },
    { size: [0.07, 0.03, 0.2], pos: [0, 0.255, -0.14], color: 'mark', glow: true },
  ],
  // Three bullets standing in a row on the front: brass cases with darker tips.
  ammo: [
    { size: [0.1, 0.2, 0.05], pos: [-0.17, -0.04, 0.27], color: 'mark', glow: true },
    { size: [0.1, 0.2, 0.05], pos: [0, -0.04, 0.27], color: 'mark', glow: true },
    { size: [0.1, 0.2, 0.05], pos: [0.17, -0.04, 0.27], color: 'mark', glow: true },
    { size: [0.1, 0.07, 0.05], pos: [-0.17, 0.1, 0.27], color: 0x8a5a2a },
    { size: [0.1, 0.07, 0.05], pos: [0, 0.1, 0.27], color: 0x8a5a2a },
    { size: [0.1, 0.07, 0.05], pos: [0.17, 0.1, 0.27], color: 0x8a5a2a },
  ],
  // A stack of gold bars on the lid and a gold dollar-style mark on the front.
  cash: [
    { size: [0.4, 0.07, 0.2], pos: [0, 0.25, -0.1], color: 'mark', glow: true },
    { size: [0.3, 0.07, 0.16], pos: [0.02, 0.32, -0.1], color: 'mark', glow: true },
    { size: [0.5, 0.07, 0.05], pos: [0, -0.02, 0.27], color: 'mark', glow: true },
    { size: [0.07, 0.24, 0.05], pos: [0, -0.02, 0.27], color: 'mark', glow: true },
  ],
  // An orange brace mark with hazard rivets, and a small block on the lid.
  build: [
    { size: [0.46, 0.06, 0.05], pos: [0, -0.02, 0.27], color: 'mark', glow: true },
    { size: [0.06, 0.26, 0.05], pos: [0, -0.02, 0.27], color: 'mark', glow: true },
    { size: [0.28, 0.1, 0.14], pos: [0, 0.27, -0.1], color: 'mark', glow: true },
    { size: [0.07, 0.07, 0.07], pos: [-0.28, 0.14, 0.27], color: 0xe0b020 },
    { size: [0.07, 0.07, 0.07], pos: [0.28, 0.14, 0.27], color: 0xe0b020 },
  ],
};

/** A beacon light above the crate: it blinks so a drop is visible across a dark, crowded map. */
const BEACON: Part = { size: [0.1, 0.1, 0.1], pos: [0, 0.48, 0], color: 'mark', glow: true };

/** One instanced box of the model and which pickup kind (if any) it belongs to. */
interface Layer {
  mesh: InstancedMesh;
  part: Part;
  kind: PickupKind | null;
}

/**
 * Draws pickups as little field crates: a steel-cornered case with a latch and handle, an emblem for its contents
 * (red cross, bullets, gold bars, orange brace), a blinking beacon and a glow disc on the ground. Colour tells the
 * kind (white/red health, olive ammo, green/gold cash, blue/orange building crate). They hover, turn, pop in when
 * dropped and blink when about to vanish.
 */
export class PickupView {
  private readonly layers: Layer[] = [];
  private readonly glow: InstancedMesh;
  /** Instances written per layer this frame (reused to avoid allocating). */
  private readonly counts = new Map<Layer, number>();

  /**
   * @param scene Scene to add the meshes to.
   * @param d Disposal registry.
   */
  constructor(scene: Scene, d: Disposables) {
    const box = d.track(new BoxGeometry(1, 1, 1));
    const lit = d.track(new MeshLambertMaterial({ color: 0xffffff }));
    const unlit = d.track(new MeshBasicMaterial({ color: 0xffffff }));
    /**
     * Creates one instanced layer.
     * @param geo Geometry.
     * @param mat Material.
     * @returns The empty instanced mesh, added to the scene.
     */
    const make = (geo: BoxGeometry | CylinderGeometry, mat: MeshLambertMaterial | MeshBasicMaterial): InstancedMesh => {
      const m = new InstancedMesh(geo, mat, CAPACITY);
      m.instanceMatrix.setUsage(DynamicDrawUsage);
      m.frustumCulled = false;
      m.count = 0;
      scene.add(m);
      return m;
    };
    /**
     * Adds one model part as its own instanced layer.
     * @param part The part.
     * @param kind The pickup kind it belongs to, or null for every kind.
     */
    const add = (part: Part, kind: PickupKind | null): void => {
      this.layers.push({ mesh: make(box, part.glow ? unlit : lit), part, kind });
    };
    for (const part of CRATE) add(part, null);
    for (const kind of Object.keys(EMBLEM) as PickupKind[]) for (const part of EMBLEM[kind]) add(part, kind);
    add(BEACON, null);
    const glowMat = d.track(new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false }));
    this.glow = make(d.track(new CylinderGeometry(0.9, 0.9, 0.03, 20)), glowMat);
  }

  /**
   * Writes instance transforms for every pickup.
   * @param pickups Simulation pickups.
   * @param time Render time in seconds (drives hover, spin, pulse and blink).
   */
  update(pickups: readonly Pickup[], time: number): void {
    const { counts } = this;
    counts.clear();
    let glowCount = 0;
    for (const p of pickups) {
      if (glowCount >= CAPACITY) break;
      const kind = p.kind ?? 'health';
      const look = LOOKS[kind];
      const maxLife = p.kind === undefined ? PICKUPS.lifetime : LOOT.lifetime;
      const blink = p.kind === undefined ? PICKUPS.blinkSeconds : LOOT.blinkSeconds;
      // Blink (skip alternate slices) during the last seconds of life.
      if (p.life < blink && Math.floor(time * 8) % 2 === 0) continue;
      // Pop in over the first 0.3 s, with a little overshoot.
      const age = Math.max(0, Math.min(1, (maxLife - p.life) / 0.3));
      const grow = Math.max(0.01, age + Math.sin(age * Math.PI) * 0.25) * look.size;
      const y = 0.62 + Math.sin(time * 3 + p.id) * 0.08;
      const spin = time * 1.5 + p.id;
      const sin = Math.sin(spin);
      const cos = Math.cos(spin);
      const beaconOn = Math.floor(time * 3 + p.id) % 2 === 0;

      for (const layer of this.layers) {
        if (layer.kind !== null && layer.kind !== kind) continue;
        if (layer.part === BEACON && !beaconOn) continue;
        const [px, py, pz] = layer.part.pos;
        // Rotate the part's offset about the vertical axis by the crate's spin, then scale everything by `grow`.
        dummy.position.set(p.x + (px * cos + pz * sin) * grow, y + py * grow, p.z + (-px * sin + pz * cos) * grow);
        dummy.rotation.set(0, spin, 0);
        dummy.scale.set(layer.part.size[0] * grow, layer.part.size[1] * grow, layer.part.size[2] * grow);
        dummy.updateMatrix();
        const i = counts.get(layer) ?? 0;
        layer.mesh.setMatrixAt(i, dummy.matrix);
        const c = layer.part.color;
        layer.mesh.setColorAt(i, tint.setHex(c === 'body' ? look.body : c === 'mark' ? look.mark : c));
        counts.set(layer, i + 1);
      }

      // The ground glow pulses gently so loot catches the eye in a crowd.
      dummy.position.set(p.x, 0.04, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(look.size * (1 + Math.sin(time * 4 + p.id) * 0.08));
      dummy.updateMatrix();
      this.glow.setMatrixAt(glowCount, dummy.matrix);
      this.glow.setColorAt(glowCount, tint.setHex(look.glow));
      glowCount++;
    }
    for (const layer of this.layers) {
      layer.mesh.count = counts.get(layer) ?? 0;
      layer.mesh.instanceMatrix.needsUpdate = true;
      if (layer.mesh.instanceColor) layer.mesh.instanceColor.needsUpdate = true;
    }
    this.glow.count = glowCount;
    this.glow.instanceMatrix.needsUpdate = true;
    if (this.glow.instanceColor) this.glow.instanceColor.needsUpdate = true;
  }
}
