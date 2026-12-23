import { BoxGeometry, Color, DynamicDrawUsage, InstancedMesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, type Scene } from 'three';
import { DEFENCE, STRUCTURE_ORDER, STRUCTURES, type StructureKind } from '../../../shared/config/defence';
import { STRUCTURE_VIEW } from '../../../shared/config/render';
import type { Structure } from '../../../shared/state/types';
import type { Disposables } from './disposables';
import type { SmokeFx } from './smokeFx';
import type { StructureShadows } from './structureShadows';
import { STRUCTURE_PARTS, STRUCTURE_TOP, type StructPart } from './structureParts';
import { createCrackTexture } from './textures';

const CAPACITY = DEFENCE.maxStructures;
const dummy = new Object3D();
const color = new Color();
const soot = new Color(STRUCTURE_VIEW.sootColor);
const hot = new Color(0xff4a12);

/**
 * Wraps an angle difference to the shortest turn.
 * @param a Angle in radians.
 * @returns The equivalent angle in (-PI, PI].
 */
function wrapPi(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/**
 * Overshooting ease used for the build "pop": grows past full size and settles back.
 * @param t Progress 0..1.
 * @returns Scale 0..~1.1..1.
 */
function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

/** Instanced layer for one box of one structure kind. */
interface Layer {
  part: StructPart;
  mesh: InstancedMesh;
}

/** Crack overlay layers (one per damage stage) for the part of a kind that shows cracks. */
interface CrackLayers {
  part: StructPart;
  stages: InstancedMesh[];
}

/**
 * Draws every built structure (barricades and turrets) with instanced meshes. Damage is shown on the model itself:
 * parts darken toward soot, cracks appear in three stages, and smoke (then flames) rises from badly hurt ones.
 * There are no health bars. Turret heads turn toward their target.
 */
export class StructureView {
  private readonly layers = new Map<StructureKind, Layer[]>();
  private readonly cracks = new Map<StructureKind, CrackLayers>();
  /** Time each structure was first seen, for the build pop; very old values mean "was already there". */
  private readonly born = new Map<number, number>();
  /** Smoothed turret head angle per structure id. */
  private readonly heading = new Map<number, number>();
  /** Fractional puffs owed per structure id, so low emission rates still produce puffs. */
  private readonly owed = new Map<number, number>();
  private started = false;

  /**
   * @param scene Scene to add the meshes to.
   * @param d Disposal registry.
   * @param smoke Shared smoke effect that damaged structures emit into.
   */
  constructor(
    scene: Scene,
    d: Disposables,
    private readonly smoke: SmokeFx,
  ) {
    const unit = d.track(new BoxGeometry(1, 1, 1));
    const crackMats = [0, 1, 2].map((s) =>
      d.track(
        new MeshBasicMaterial({
          map: d.track(createCrackTexture(s)),
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        }),
      ),
    );
    for (const kind of STRUCTURE_ORDER) {
      const mat = d.track(new MeshLambertMaterial({ color: 0xffffff }));
      const layers: Layer[] = [];
      for (const part of STRUCTURE_PARTS[kind]) {
        const mesh = this.makeMesh(scene, unit, mat, true);
        layers.push({ part, mesh });
        if (part.crack) {
          // The crack overlays are slightly larger copies of this part, with the crack texture on every face.
          this.cracks.set(kind, { part, stages: crackMats.map((m) => this.makeMesh(scene, unit, m, false)) });
        }
      }
      this.layers.set(kind, layers);
    }
  }

  /**
   * Creates one instanced mesh with an empty instance count.
   * @param scene Scene to add it to.
   * @param geo Shared unit box geometry.
   * @param mat Material.
   * @param layer True for a model part, false for a crack overlay (drawn later, on top).
   */
  private makeMesh(scene: Scene, geo: BoxGeometry, mat: MeshLambertMaterial | MeshBasicMaterial, layer: boolean): InstancedMesh {
    const m = new InstancedMesh(geo, mat, CAPACITY);
    m.instanceMatrix.setUsage(DynamicDrawUsage);
    m.frustumCulled = false;
    // Buildings get soft ground shadows from `StructureShadows` instead of hard shadow-map silhouettes.
    m.castShadow = false;
    m.renderOrder = layer ? 0 : 3;
    m.count = 0;
    scene.add(m);
    return m;
  }

  /** Forgets per-structure animation state (new run). */
  clear(): void {
    this.born.clear();
    this.heading.clear();
    this.owed.clear();
    this.started = false;
  }

  /**
   * Writes every instance for this frame and emits smoke for damaged structures.
   * @param structures Simulation structures.
   * @param traps Floor traps (spikes and mines), drawn the same way but flat, with no shadow.
   * @param shadows Soft building shadows (begin/end owned by the caller).
   * @param time Render time in seconds (for the build pop).
   * @param dt Frame delta in seconds (for turret turning and smoke rates).
   */
  update(structures: readonly Structure[], traps: readonly Structure[], shadows: StructureShadows, time: number, dt: number): void {
    const counts = new Map<StructureKind, number>();
    const crackCounts = new Map<StructureKind, number[]>();
    for (const kind of STRUCTURE_ORDER) {
      counts.set(kind, 0);
      crackCounts.set(kind, [0, 0, 0]);
    }
    const live = new Set<number>();
    for (const list of [structures, traps]) {
      for (const st of list) {
        live.add(st.id);
        const index = counts.get(st.kind) ?? 0;
        if (index >= CAPACITY) continue;
        counts.set(st.kind, index + 1);
        this.drawOne(st, index, crackCounts.get(st.kind) ?? [0, 0, 0], time, dt);
        // Barricades are wide and low; turrets are a narrow tower. Both throw a soft shadow away from the sun.
        // A floor trap is flat and casts none.
        if (list === traps) continue;
        const wide = st.kind === 'barricade';
        shadows.add(st.x, st.z, wide ? 1.8 : 1.1, wide ? 1.6 : 1.1, STRUCTURE_TOP[st.kind]);
      }
    }
    for (const kind of STRUCTURE_ORDER) {
      for (const l of this.layers.get(kind) ?? []) {
        l.mesh.count = counts.get(kind) ?? 0;
        l.mesh.instanceMatrix.needsUpdate = true;
        if (l.mesh.instanceColor) l.mesh.instanceColor.needsUpdate = true;
      }
      const c = this.cracks.get(kind);
      const n = crackCounts.get(kind) ?? [0, 0, 0];
      c?.stages.forEach((m, s) => {
        m.count = n[s];
        m.instanceMatrix.needsUpdate = true;
      });
    }
    // Drop animation state of structures that are gone.
    for (const id of this.born.keys()) {
      if (live.has(id)) continue;
      this.born.delete(id);
      this.heading.delete(id);
      this.owed.delete(id);
    }
    this.started = true;
  }

  /**
   * Writes one structure's instances (every part, plus crack overlays) and emits its smoke.
   * @param st The structure.
   * @param index Its slot within its kind's instanced meshes.
   * @param crackCount Running count per crack stage for this kind (incremented here).
   * @param time Render time in seconds.
   * @param dt Frame delta in seconds.
   */
  private drawOne(st: Structure, index: number, crackCount: number[], time: number, dt: number): void {
    const def = STRUCTURES[st.kind];
    // Spikes wear down like damage (they smoke and crack as they run out); a mine is either whole or gone.
    const damage = Math.max(0, Math.min(1, 1 - st.hp / def.hp));
    // Newly built structures pop in; ones that were already standing when the view started just appear.
    let born = this.born.get(st.id);
    if (born === undefined) {
      born = this.started ? time : -999;
      this.born.set(st.id, born);
    }
    const pop = Math.max(0, easeOutBack(Math.min(1, (time - born) / STRUCTURE_VIEW.popSeconds)));
    // Turret heads turn toward the target at a fixed rate.
    let head = this.heading.get(st.id);
    if (head === undefined) head = st.angle;
    const turn = wrapPi(st.angle - head);
    const maxTurn = STRUCTURE_VIEW.turretTurnRate * dt;
    head += Math.max(-maxTurn, Math.min(maxTurn, turn));
    this.heading.set(st.id, head);

    const soots = damage * STRUCTURE_VIEW.sootStrength;
    for (const { part, mesh } of this.layers.get(st.kind) ?? []) {
      const yaw = part.head ? head : 0;
      const c = Math.cos(yaw);
      const s = Math.sin(yaw);
      const [px, py, pz] = part.pos;
      dummy.position.set(st.x + (px * c + pz * s) * pop, py * pop, st.z + (-px * s + pz * c) * pop);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(part.size[0] * pop, part.size[1] * pop, part.size[2] * pop);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
      color.set(part.color).lerp(soot, soots);
      // A turret's barrels glow red-hot as it heats up.
      if (part.hot && st.heat > 0) color.lerp(hot, Math.min(1, st.heat * 1.1));
      mesh.setColorAt(index, color);
    }

    const cracks = this.cracks.get(st.kind);
    if (cracks) {
      const stages = STRUCTURE_VIEW.crackStages;
      for (let s = 0; s < stages.length; s++) {
        if (damage < stages[s]) continue;
        const [px, py, pz] = cracks.part.pos;
        dummy.position.set(st.x + px * pop, py * pop, st.z + pz * pop);
        dummy.rotation.set(0, 0, 0);
        // A hair larger than the part so the overlay never z-fights with it.
        dummy.scale.set((cracks.part.size[0] + 0.04) * pop, (cracks.part.size[1] + 0.04) * pop, (cracks.part.size[2] + 0.04) * pop);
        dummy.updateMatrix();
        cracks.stages[s].setMatrixAt(crackCount[s]++, dummy.matrix);
      }
    }
    this.emitSmoke(st, damage, dt);
    this.emitSteam(st, head, dt);
  }

  /**
   * White steam from the barrel of a turret that is overheated (a lot) or merely hot (a wisp), so the player can
   * see it has locked up and is cooling.
   * @param st The structure.
   * @param head Smoothed head angle (the barrel points this way).
   * @param dt Frame delta in seconds.
   */
  private emitSteam(st: Structure, head: number, dt: number): void {
    // Only turrets steam (a mine's `heat` just means it is armed).
    if ((st.kind !== 'mgTurret' && st.kind !== 'rocketTurret') || st.heat < 0.6) return;
    const rate = st.overheated ? 9 : 2;
    if (Math.random() >= rate * dt) return;
    const reach = st.kind === 'mgTurret' ? 1.2 : 1.5;
    const y = STRUCTURE_TOP[st.kind] - 0.25;
    this.smoke.emit(st.x + Math.sin(head) * reach, y, st.z + Math.cos(head) * reach, 'steam');
  }

  /**
   * Emits smoke (and, when ruined, flames) at a rate that grows with damage.
   * @param st The structure.
   * @param damage Fraction of HP lost, 0..1.
   * @param dt Frame delta in seconds.
   */
  private emitSmoke(st: Structure, damage: number, dt: number): void {
    if (damage < STRUCTURE_VIEW.smokeStartDamage) return;
    const stage = damage < 0.6 ? 0 : damage < STRUCTURE_VIEW.fireStartDamage ? 1 : 2;
    let owed = (this.owed.get(st.id) ?? 0) + STRUCTURE_VIEW.smokeRates[stage] * dt;
    const top = STRUCTURE_TOP[st.kind];
    while (owed >= 1) {
      owed -= 1;
      this.smoke.emit(st.x + (Math.random() - 0.5) * 0.6, top, st.z + (Math.random() - 0.5) * 0.6, stage === 0 ? 'smoke' : 'dark');
    }
    if (damage >= STRUCTURE_VIEW.fireStartDamage && Math.random() < STRUCTURE_VIEW.fireRate * dt) {
      this.smoke.emit(st.x + (Math.random() - 0.5) * 0.5, top - 0.2, st.z + (Math.random() - 0.5) * 0.5, 'fire');
    }
    this.owed.set(st.id, owed);
  }
}
