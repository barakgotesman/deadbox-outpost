import { BoxGeometry, Color, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, type Scene } from 'three';
import { STRUCTURE_VIEW } from '../../../shared/config/render';
import type { BaseState } from '../../../shared/state/types';
import type { Disposables } from './disposables';
import type { SmokeFx } from './smokeFx';
import type { StructureShadows } from './structureShadows';
import { HOUSE_PARTS, HOUSE_TOP } from './structureParts';
import { createCrackTexture } from './textures';

const soot = new Color(STRUCTURE_VIEW.sootColor);

/** One house part and its undamaged colour. */
interface Piece {
  mesh: Mesh;
  material: MeshLambertMaterial;
  base: Color;
}

/**
 * The base: a fortified survival shelter that cracks, blackens, smokes and finally burns as it is hit, and
 * collapses into a scorched heap when it falls. Damage is only ever shown on the building itself.
 */
export class BaseView {
  private readonly group = new Group();
  private readonly pieces: Piece[] = [];
  private readonly cracks: Mesh[] = [];
  private readonly rubble = new Group();
  private owed = 0;

  /**
   * @param scene Scene to add the house to.
   * @param d Disposal registry.
   * @param smoke Shared smoke effect that the damaged house emits into.
   */
  constructor(
    scene: Scene,
    d: Disposables,
    private readonly smoke: SmokeFx,
  ) {
    const unit = d.track(new BoxGeometry(1, 1, 1));
    let crackTarget: (typeof HOUSE_PARTS)[number] | null = null;
    for (const part of HOUSE_PARTS) {
      const material = d.track(new MeshLambertMaterial({ color: part.color }));
      const mesh = new Mesh(unit, material);
      mesh.scale.set(part.size[0], part.size[1], part.size[2]);
      mesh.position.set(part.pos[0], part.pos[1], part.pos[2]);
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this.pieces.push({ mesh, material, base: new Color(part.color) });
      if (part.crack) crackTarget = part;
    }
    // Three crack overlays on the walls, shown one by one as damage grows.
    if (crackTarget) {
      for (let s = 0; s < 3; s++) {
        const mat = d.track(
          new MeshBasicMaterial({ map: d.track(createCrackTexture(s)), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
        );
        const m = new Mesh(unit, mat);
        m.scale.set(crackTarget.size[0] + 0.05, crackTarget.size[1] + 0.05, crackTarget.size[2] + 0.05);
        m.position.set(crackTarget.pos[0], crackTarget.pos[1], crackTarget.pos[2]);
        m.visible = false;
        m.renderOrder = 3;
        this.group.add(m);
        this.cracks.push(m);
      }
    }
    // The heap left behind when the house falls: a few scorched, tilted blocks.
    const heapMat = d.track(new MeshLambertMaterial({ color: 0x2e2a27 }));
    const heap: readonly (readonly [number, number, number, number, number, number, number])[] = [
      [3.6, 0.5, 3.4, 0, 0.25, 0, 0],
      [1.8, 0.7, 1.4, -0.8, 0.6, 0.4, 0.4],
      [1.2, 0.6, 1.6, 0.9, 0.55, -0.5, -0.3],
      [0.8, 0.9, 0.7, 0.2, 0.7, 0.9, 0.7],
    ];
    for (const [w, h, dd, x, y, z, r] of heap) {
      const m = new Mesh(unit, heapMat);
      m.scale.set(w, h, dd);
      m.position.set(x, y, z);
      m.rotation.y = r;
      this.rubble.add(m);
    }
    this.rubble.visible = false;
    scene.add(this.group, this.rubble);
  }

  /** Back to the undamaged house (new run). */
  clear(): void {
    this.owed = 0;
  }

  /**
   * Updates the house for this frame: tint, crack stages, smoke and flames, or the collapsed heap.
   * @param base Base state, or null when there is no base (Classic).
   * @param shadows Soft building shadows (begin/end owned by the caller).
   * @param dt Frame delta in seconds.
   */
  update(base: BaseState | null, shadows: StructureShadows, dt: number): void {
    this.group.visible = base !== null && base.hp > 0;
    this.rubble.visible = base !== null && base.hp <= 0;
    if (!base) return;
    this.group.position.set(base.x, 0, base.z);
    this.rubble.position.set(base.x, 0, base.z);
    // The shelter is about 4 m square, and about 3.4 m tall at its lookout.
    if (base.hp > 0) shadows.add(base.x, base.z, 4.1, 4.1, 3.4);
    if (base.hp <= 0) return;

    const damage = Math.max(0, Math.min(1, 1 - base.hp / base.maxHp));
    const mix = damage * STRUCTURE_VIEW.sootStrength;
    for (const p of this.pieces) p.material.color.copy(p.base).lerp(soot, mix);
    STRUCTURE_VIEW.crackStages.forEach((threshold, i) => {
      if (this.cracks[i]) this.cracks[i].visible = damage >= threshold;
    });

    if (damage < STRUCTURE_VIEW.smokeStartDamage) return;
    const stage = damage < 0.6 ? 0 : damage < STRUCTURE_VIEW.fireStartDamage ? 1 : 2;
    // The shelter is big: it smokes from the stovepipe and the roof, and burns on the roof when ruined.
    this.owed += STRUCTURE_VIEW.smokeRates[stage] * 1.6 * dt;
    while (this.owed >= 1) {
      this.owed -= 1;
      const fromChimney = Math.random() < 0.5;
      this.smoke.emit(
        base.x + (fromChimney ? 1.35 : (Math.random() - 0.5) * 3),
        fromChimney ? HOUSE_TOP : 2.9,
        base.z + (fromChimney ? 0.9 : (Math.random() - 0.5) * 3),
        stage === 0 ? 'smoke' : 'dark',
      );
    }
    if (damage >= STRUCTURE_VIEW.fireStartDamage && Math.random() < STRUCTURE_VIEW.fireRate * 3 * dt) {
      this.smoke.emit(base.x + (Math.random() - 0.5) * 2.4, 2.8, base.z + (Math.random() - 0.5) * 2.4, 'fire');
    }
  }
}
