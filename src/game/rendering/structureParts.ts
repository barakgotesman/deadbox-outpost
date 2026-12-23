import type { StructureKind } from '../../../shared/config/defence';

/** One box of a Defence model, in the model's local space (+Z is the front, +Y up). */
export interface StructPart {
  /** Box size (w, h, d) in meters. */
  readonly size: readonly [number, number, number];
  /** Box centre in meters, relative to the structure's foot. */
  readonly pos: readonly [number, number, number];
  readonly color: number;
  /** True for parts that turn with a turret's aim (the gun head), as opposed to the fixed mount. */
  readonly head?: boolean;
  /** True for the big part that wears crack overlays as the structure is damaged. */
  readonly crack?: boolean;
  /** True for barrels and launch tubes, which glow red-hot as a turret heats up. */
  readonly hot?: boolean;
}

/**
 * Box layout of every buildable structure. This is the single source for both the 3D models in the game
 * (`structureView.ts`) and the pictures in the guide, so they cannot drift apart.
 */
export const STRUCTURE_PARTS: Readonly<Record<StructureKind, readonly StructPart[]>> = {
  // A low sandbag barricade: shoulder-high at most, so turrets standing behind it fire over the top.
  barricade: [
    { size: [1.8, 0.45, 1.6], pos: [0, 0.225, 0], color: 0xb8a06a, crack: true },
    { size: [1.7, 0.3, 1.2], pos: [0, 0.6, 0], color: 0xc7b078 },
    { size: [0.18, 0.9, 0.18], pos: [-0.8, 0.45, 0.76], color: 0x5b3a22 },
    { size: [0.18, 0.9, 0.18], pos: [0.8, 0.45, 0.76], color: 0x5b3a22 },
    { size: [1.8, 0.16, 0.14], pos: [0, 0.74, 0.8], color: 0x7a5230 },
  ],
  // Turrets stand on tall pedestals so their guns clear a barricade in front of them.
  // Machine-gun turret: armoured pedestal with hazard stripes, a swivelling gun cradle with a shield, twin
  // barrels in cooling jackets, a belt-fed ammo box on the side and a red status light on top.
  mgTurret: [
    { size: [1.3, 0.3, 1.3], pos: [0, 0.15, 0], color: 0x4a4f55, crack: true },
    { size: [1.1, 0.14, 1.1], pos: [0, 0.37, 0], color: 0x3a3e43 },
    { size: [0.6, 0.9, 0.6], pos: [0, 0.9, 0], color: 0x34383c },
    { size: [0.7, 0.1, 0.7], pos: [0, 0.62, 0], color: 0xe0b020 },
    { size: [0.7, 0.1, 0.7], pos: [0, 0.96, 0], color: 0xe0b020 },
    { size: [0.78, 0.12, 0.78], pos: [0, 1.4, 0], color: 0x2b2e32 },
    { size: [0.7, 0.4, 0.9], pos: [0, 1.6, 0.1], color: 0x5e7041, head: true },
    { size: [0.5, 0.1, 0.5], pos: [0, 1.85, 0.05], color: 0x46562f, head: true },
    { size: [0.92, 0.56, 0.12], pos: [0, 1.6, 0.6], color: 0x3e4a2c, head: true },
    { size: [0.3, 0.32, 0.45], pos: [0.5, 1.5, 0.1], color: 0x6b6f33, head: true },
    { size: [0.34, 0.06, 0.49], pos: [0.5, 1.68, 0.1], color: 0xe0b020, head: true },
    { size: [0.06, 0.06, 0.3], pos: [0.36, 1.58, 0.35], color: 0xc9a227, head: true },
    { size: [0.22, 0.22, 0.4], pos: [-0.14, 1.63, 0.7], color: 0x2a2d31, head: true },
    { size: [0.22, 0.22, 0.4], pos: [0.14, 1.63, 0.7], color: 0x2a2d31, head: true },
    { size: [0.12, 0.12, 0.7], pos: [-0.14, 1.63, 1.1], color: 0x1c1c20, head: true, hot: true },
    { size: [0.12, 0.12, 0.7], pos: [0.14, 1.63, 1.1], color: 0x1c1c20, head: true, hot: true },
    { size: [0.2, 0.2, 0.1], pos: [-0.14, 1.63, 1.48], color: 0x0e0e10, head: true },
    { size: [0.2, 0.2, 0.1], pos: [0.14, 1.63, 1.48], color: 0x0e0e10, head: true },
    { size: [0.1, 0.1, 0.1], pos: [-0.25, 1.94, -0.1], color: 0xff3a2a, head: true },
  ],
  // Rocket turret: a heavy armoured pedestal carrying a four-tube launcher pod with red warheads showing in the
  // tubes, hazard stripes, a rear sensor mast and a small radar dish.
  rocketTurret: [
    { size: [1.45, 0.3, 1.45], pos: [0, 0.15, 0], color: 0x4b4540, crack: true },
    { size: [1.25, 0.2, 1.25], pos: [0, 0.4, 0], color: 0x3a3532 },
    { size: [0.7, 0.85, 0.7], pos: [0, 0.925, 0], color: 0x2f2b28 },
    { size: [0.8, 0.1, 0.8], pos: [0, 0.6, 0], color: 0xe0b020 },
    { size: [0.8, 0.1, 0.8], pos: [0, 1.0, 0], color: 0xe0b020 },
    { size: [0.95, 0.14, 0.95], pos: [0, 1.4, 0], color: 0x25272a },
    { size: [1.0, 0.45, 1.2], pos: [0, 1.68, 0.05], color: 0x6b5a3a, head: true },
    { size: [1.08, 0.7, 1.3], pos: [0, 2.2, 0.1], color: 0x5c4d31, head: true },
    { size: [0.24, 0.24, 0.3], pos: [-0.27, 2.08, 0.9], color: 0x25272a, head: true, hot: true },
    { size: [0.24, 0.24, 0.3], pos: [0.27, 2.08, 0.9], color: 0x25272a, head: true, hot: true },
    { size: [0.24, 0.24, 0.3], pos: [-0.27, 2.36, 0.9], color: 0x25272a, head: true, hot: true },
    { size: [0.24, 0.24, 0.3], pos: [0.27, 2.36, 0.9], color: 0x25272a, head: true, hot: true },
    { size: [0.17, 0.17, 0.2], pos: [-0.27, 2.08, 1.08], color: 0xd23a2a, head: true },
    { size: [0.17, 0.17, 0.2], pos: [0.27, 2.08, 1.08], color: 0xd23a2a, head: true },
    { size: [0.17, 0.17, 0.2], pos: [-0.27, 2.36, 1.08], color: 0xd23a2a, head: true },
    { size: [0.17, 0.17, 0.2], pos: [0.27, 2.36, 1.08], color: 0xd23a2a, head: true },
    { size: [1.1, 0.1, 0.12], pos: [0, 2.6, 0.74], color: 0xe0b020, head: true },
    { size: [0.06, 0.55, 0.06], pos: [-0.4, 2.8, -0.3], color: 0x2a2c2e, head: true },
    { size: [0.4, 0.06, 0.3], pos: [-0.4, 3.08, -0.3], color: 0xb8bcc0, head: true },
  ],
  // Spikes: a low steel plate with a hazard edge and five bright spikes. Flat enough that enemies and bullets pass over it.
  spikes: [
    { size: [1.6, 0.1, 1.6], pos: [0, 0.05, 0], color: 0x3a3d40 },
    { size: [1.7, 0.06, 0.14], pos: [0, 0.11, 0.78], color: 0xe0b020 },
    { size: [1.7, 0.06, 0.14], pos: [0, 0.11, -0.78], color: 0xe0b020 },
    { size: [0.2, 0.42, 0.2], pos: [-0.42, 0.31, -0.42], color: 0xc9ced3 },
    { size: [0.2, 0.42, 0.2], pos: [0.42, 0.31, -0.42], color: 0xc9ced3 },
    { size: [0.2, 0.42, 0.2], pos: [-0.42, 0.31, 0.42], color: 0xc9ced3 },
    { size: [0.2, 0.42, 0.2], pos: [0.42, 0.31, 0.42], color: 0xc9ced3 },
    { size: [0.24, 0.55, 0.24], pos: [0, 0.37, 0], color: 0xe3e7ea },
  ],
  // Mine: a flat dark disc with a plate and a red beacon that glows once it is armed (the `hot` part).
  mine: [
    { size: [0.9, 0.14, 0.9], pos: [0, 0.07, 0], color: 0x3b4036 },
    { size: [0.56, 0.08, 0.56], pos: [0, 0.18, 0], color: 0x5a604f },
    { size: [0.18, 0.1, 0.18], pos: [0, 0.27, 0], color: 0x4a1410, hot: true },
  ],
};

/** Box layout of a bought barrel (matches the map barrels: red drum, yellow band, dark lid). Not a structure: it lives in `state.barrels`. */
export const BARREL_PARTS: readonly StructPart[] = [
  { size: [0.9, 1.1, 0.9], pos: [0, 0.55, 0], color: 0x8f2a1c },
  { size: [0.96, 0.16, 0.96], pos: [0, 0.62, 0], color: 0xf2c230 },
  { size: [0.76, 0.06, 0.76], pos: [0, 1.12, 0], color: 0x3a3a3a },
];

/** Height (m) of the top of each structure; smoke rises from here. */
export const STRUCTURE_TOP: Readonly<Record<StructureKind, number>> = { barricade: 0.9, mgTurret: 2.0, rocketTurret: 2.75, spikes: 0.6, mine: 0.3 };

/**
 * The base: a fortified survival shelter, centred on the base position with the door toward +Z. Weathered concrete
 * walls with rusted patches, boarded-up windows, a reinforced door, a sandbagged roof with a lookout cabin and an
 * antenna, a water tank, and sandbag cover at the entrance.
 */
export const HOUSE_PARTS: readonly StructPart[] = [
  // Concrete slab and main walls.
  { size: [4.2, 0.3, 4.2], pos: [0, 0.15, 0], color: 0x5d5b57 },
  { size: [3.8, 2.0, 3.8], pos: [0, 1.3, 0], color: 0x7d7f78, crack: true },
  // Rusted metal patches welded over the walls.
  { size: [1.1, 0.9, 0.1], pos: [-1.2, 0.95, 1.93], color: 0x8a5a3a },
  { size: [0.9, 0.7, 0.1], pos: [1.3, 1.15, 1.93], color: 0x6f4a30 },
  { size: [0.1, 0.8, 1.2], pos: [1.93, 1.0, -0.8], color: 0x8a5a3a },
  { size: [0.1, 0.9, 1.0], pos: [-1.93, 1.0, 1.0], color: 0x6f4a30 },
  // Reinforced steel door, framed and strapped with planks.
  { size: [1.25, 1.75, 0.1], pos: [0, 1.17, 1.93], color: 0x2a2c2e },
  { size: [1.0, 1.6, 0.14], pos: [0, 1.1, 1.96], color: 0x3e4a52 },
  { size: [1.35, 0.14, 0.16], pos: [0, 0.9, 2.02], color: 0x7a5230 },
  { size: [1.35, 0.14, 0.16], pos: [0, 1.5, 2.02], color: 0x7a5230 },
  // Boarded-up windows: dark openings with planks nailed across.
  { size: [0.7, 0.6, 0.12], pos: [-1.2, 1.9, 1.93], color: 0x14161a },
  { size: [0.9, 0.12, 0.14], pos: [-1.2, 1.82, 1.99], color: 0x7a5230 },
  { size: [0.9, 0.12, 0.14], pos: [-1.2, 2.05, 1.99], color: 0x7a5230 },
  { size: [0.7, 0.6, 0.12], pos: [1.2, 1.9, 1.93], color: 0x14161a },
  { size: [0.9, 0.12, 0.14], pos: [1.2, 1.82, 1.99], color: 0x7a5230 },
  { size: [0.9, 0.12, 0.14], pos: [1.2, 2.05, 1.99], color: 0x7a5230 },
  { size: [0.12, 0.6, 0.7], pos: [1.93, 1.9, 0.5], color: 0x14161a },
  { size: [0.14, 0.12, 0.9], pos: [1.99, 1.85, 0.5], color: 0x7a5230 },
  { size: [0.12, 0.6, 0.7], pos: [-1.93, 1.9, -0.5], color: 0x14161a },
  { size: [0.14, 0.12, 0.9], pos: [-1.99, 1.85, -0.5], color: 0x7a5230 },
  // Flat metal roof with a sandbag parapet all round, like a firing position.
  { size: [4.2, 0.22, 4.2], pos: [0, 2.41, 0], color: 0x4a4d4f },
  { size: [4.2, 0.32, 0.4], pos: [0, 2.68, 1.9], color: 0xb8a06a },
  { size: [4.2, 0.32, 0.4], pos: [0, 2.68, -1.9], color: 0xb8a06a },
  { size: [0.4, 0.32, 3.4], pos: [1.9, 2.68, 0], color: 0xc7b078 },
  { size: [0.4, 0.32, 3.4], pos: [-1.9, 2.68, 0], color: 0xc7b078 },
  // Lookout cabin on the roof, with a slit to watch through.
  { size: [1.3, 0.95, 1.3], pos: [-1.0, 3.08, -1.0], color: 0x5d6258 },
  { size: [1.0, 0.16, 0.1], pos: [-1.0, 3.2, -0.33], color: 0x14161a },
  { size: [1.6, 0.14, 1.6], pos: [-1.0, 3.62, -1.0], color: 0x8a5a3a },
  // Antenna mast with a crossbar, and a rusty stovepipe that smokes when the base is hurt.
  { size: [0.1, 2.8, 0.1], pos: [1.1, 3.9, -1.1], color: 0x2a2c2e },
  { size: [0.9, 0.08, 0.08], pos: [1.1, 4.9, -1.1], color: 0x2a2c2e },
  { size: [0.3, 1.2, 0.3], pos: [1.35, 3.12, 0.9], color: 0x4a3b30 },
  // A water tank on a stand beside the shelter.
  { size: [0.12, 0.5, 0.12], pos: [-2.7, 0.25, -0.95], color: 0x2a2c2e },
  { size: [0.12, 0.5, 0.12], pos: [-2.2, 0.25, -0.95], color: 0x2a2c2e },
  { size: [0.12, 0.5, 0.12], pos: [-2.7, 0.25, -0.35], color: 0x2a2c2e },
  { size: [0.12, 0.5, 0.12], pos: [-2.2, 0.25, -0.35], color: 0x2a2c2e },
  { size: [0.9, 0.9, 0.9], pos: [-2.45, 0.95, -0.65], color: 0x3f6b86 },
  // Sandbags piled either side of the door.
  { size: [1.0, 0.5, 0.6], pos: [-1.5, 0.55, 2.35], color: 0xb8a06a },
  { size: [0.9, 0.3, 0.5], pos: [-1.5, 0.95, 2.3], color: 0xc7b078 },
  { size: [1.0, 0.5, 0.6], pos: [1.5, 0.55, 2.35], color: 0xb8a06a },
  { size: [0.9, 0.3, 0.5], pos: [1.5, 0.95, 2.3], color: 0xc7b078 },
];

/** Height (m) of the highest solid part of the shelter (the stovepipe); smoke and flames rise from around here. */
export const HOUSE_TOP = 3.7;
