import { Color } from 'three';
import type { EnemyKind } from '../../../shared/config/game';
import { CROWD_CAPACITY } from '../../../shared/config/render';

/** Which animation channel drives a rig part. */
export type PartRole = 'static' | 'head' | 'armL' | 'armR' | 'legL' | 'legR';

/** One box of an enemy rig, in rig space (y up, +z forward, origin between the feet). */
export interface PartSpec {
  /** Box size (w, h, d). */
  size: readonly [number, number, number];
  /** Joint position: the point the part rotates about. */
  pivot: readonly [number, number, number];
  /** Box centre relative to the pivot (limbs hang below it, heads rise above it). */
  offset: readonly [number, number, number];
  color: number;
  role: PartRole;
  /** `body` parts lean and sway with the torso; `hips` parts (legs) stay upright. */
  attach: 'body' | 'hips';
  /** If true the colour comes per instance from the rig's `torsoTints` (crowd variety). */
  tint?: boolean;
}

/** Per-frame joint angles (radians) and offsets computed by a rig's animation. */
export interface Pose {
  /** Forward lean of the whole upper body about the hips. */
  lean: number;
  /** Sideways sway of the upper body about the hips. */
  roll: number;
  /** Vertical bounce of the upper body (m). */
  bob: number;
  /** Extra yaw jitter of the upper body. */
  wobble: number;
  headPitch: number;
  headRoll: number;
  armL: number;
  armR: number;
  legL: number;
  legR: number;
}

/** Everything needed to build and animate one enemy kind. */
export interface RigSpec {
  parts: readonly PartSpec[];
  /** Hip height: the pivot the upper body leans and sways about. */
  hipY: number;
  /** Max instances drawn for this kind. */
  capacity: number;
  /** Blob-shadow diameter (m). */
  shadow: number;
  /** Per-instance torso colours, or null for a fixed colour. */
  torsoTints: readonly Color[] | null;
  /**
   * Fills `pose` for one enemy.
   * @param p Pose to write (reused, never allocated).
   * @param time Render time in seconds.
   * @param id Enemy id; offsets the gait so a crowd does not move in lockstep.
   * @param charge Seconds of ability charge-up left (0 when idle); poses can show it.
   */
  animate(p: Pose, time: number, id: number, charge: number): void;
}

/**
 * Builds a hanging limb part (box hangs below its joint).
 * @param size Box size.
 * @param pivot Joint position.
 * @param color Hex colour.
 * @param role Animation channel.
 * @param attach Parent transform.
 */
function limb(
  size: readonly [number, number, number],
  pivot: readonly [number, number, number],
  color: number,
  role: PartRole,
  attach: 'body' | 'hips' = 'body',
): PartSpec {
  return { size, pivot, offset: [0, -size[1] / 2, 0], color, role, attach };
}

/**
 * Builds a rigid box that follows the body.
 * @param size Box size.
 * @param pivot Box centre (and joint).
 * @param color Hex colour.
 * @param role Animation channel (`static` unless it moves with the head).
 * @param tint Take the colour per instance.
 */
function block(
  size: readonly [number, number, number],
  pivot: readonly [number, number, number],
  color: number,
  role: PartRole = 'static',
  tint = false,
): PartSpec {
  return { size, pivot, offset: [0, 0, 0], color, role, attach: 'body', tint };
}

/** Walker torso tints: washed-out greys and greens so a crowd is not one flat colour. */
const WALKER_TINTS = [0xdfe6df, 0xc9d6cc, 0xe8e2d2, 0xbfcfd6, 0xd6dccb, 0xe2d6d6].map((c) => new Color(c));

/**
 * Shambler: hunched, one arm reaching and one dangling, dragging one leg, head lolling.
 * Which leg drags is chosen by id so the horde limps both ways.
 */
const SHAMBLER: RigSpec = {
  hipY: 0.6,
  capacity: CROWD_CAPACITY,
  shadow: 0.95,
  torsoTints: WALKER_TINTS,
  parts: [
    block([0.52, 0.62, 0.3], [0, 0.9, 0], 0xffffff, 'static', true),
    // Torn belt rag: breaks up the torso silhouette.
    block([0.54, 0.12, 0.32], [0, 0.66, 0], 0x5b4a3a),
    { size: [0.42, 0.42, 0.42], pivot: [0, 1.21, 0.02], offset: [0, 0.21, 0], color: 0x2a2a33, role: 'head', attach: 'body' },
    limb([0.16, 0.56, 0.16], [-0.34, 1.16, 0], 0xb9cfb0, 'armL'),
    limb([0.16, 0.56, 0.16], [0.34, 1.16, 0], 0xb9cfb0, 'armR'),
    limb([0.2, 0.6, 0.22], [-0.14, 0.6, 0], 0x59606b, 'legL', 'hips'),
    limb([0.2, 0.6, 0.22], [0.14, 0.6, 0], 0x59606b, 'legR', 'hips'),
  ],
  animate(p, time, id) {
    const phase = time * (4 + (id % 5) * 0.25) + id * 1.7;
    const s = Math.sin(phase);
    // The dragging leg barely swings; the other takes the full stride.
    const drag = id & 1 ? 0.25 : 0.55;
    const full = id & 1 ? 0.55 : 0.25;
    p.lean = 0.2;
    p.roll = Math.sin(phase * 0.5) * 0.07;
    p.bob = Math.abs(s) * 0.03;
    p.wobble = 0;
    p.headPitch = 0.25 + Math.sin(phase * 0.7) * 0.1;
    p.headRoll = Math.sin(phase * 0.6 + id) * 0.25;
    p.armL = -1.4 + s * 0.1;
    p.armR = -0.9 + Math.sin(phase + 1.3) * 0.18;
    p.legL = s * drag;
    p.legR = -s * full;
  },
};

/** Sprinter: lean and tall, torso pitched into a run, arms pumping against the legs, twitchy. */
const SPRINTER: RigSpec = {
  hipY: 0.75,
  capacity: CROWD_CAPACITY,
  shadow: 0.85,
  torsoTints: null,
  parts: [
    block([0.38, 0.6, 0.26], [0, 1.05, 0], 0xd9482b),
    { size: [0.34, 0.34, 0.34], pivot: [0, 1.35, 0.02], offset: [0, 0.17, 0], color: 0x8a1414, role: 'head', attach: 'body' },
    // Mohawk: a bright crest that reads at a distance and tells runners from walkers.
    { size: [0.08, 0.2, 0.3], pivot: [0, 1.35, 0.02], offset: [0, 0.44, 0], color: 0xffb02e, role: 'head', attach: 'body' },
    limb([0.12, 0.55, 0.12], [-0.26, 1.3, 0], 0xe0a58f, 'armL'),
    limb([0.12, 0.55, 0.12], [0.26, 1.3, 0], 0xe0a58f, 'armR'),
    limb([0.15, 0.75, 0.17], [-0.1, 0.75, 0], 0x3b2230, 'legL', 'hips'),
    limb([0.15, 0.75, 0.17], [0.1, 0.75, 0], 0x3b2230, 'legR', 'hips'),
  ],
  animate(p, time, id) {
    const phase = time * 11 + id * 1.7;
    const s = Math.sin(phase);
    p.lean = 0.5;
    p.roll = Math.sin(phase) * 0.04;
    p.bob = Math.abs(s) * 0.1;
    // High-frequency yaw jitter makes the sprinter look wired.
    p.wobble = Math.sin(time * 27 + id) * 0.06;
    p.headPitch = -0.3;
    p.headRoll = 0;
    // Each arm swings with the opposite leg, bent forward at the elbow.
    p.armL = -0.5 - s * 0.9;
    p.armR = -0.5 + s * 0.9;
    p.legL = s * 1.2;
    p.legR = -s * 1.2;
  },
};

/** Crateback: hulking, a crate strapped to its back, small head sunk between the shoulders, big fists. */
const CRATEBACK: RigSpec = {
  hipY: 0.8,
  capacity: 96,
  shadow: 2,
  torsoTints: null,
  parts: [
    block([1.0, 0.85, 0.6], [0, 1.25, 0], 0x7a5a3a),
    block([0.85, 0.8, 0.5], [0, 1.35, -0.55], 0x9a6a35),
    // Darker planks across the crate sell the "box" look.
    block([0.9, 0.1, 0.54], [0, 1.15, -0.55], 0x5a3b1c),
    block([0.9, 0.1, 0.54], [0, 1.55, -0.55], 0x5a3b1c),
    { size: [0.5, 0.5, 0.5], pivot: [0, 1.62, 0.05], offset: [0, 0.2, 0], color: 0x1c1410, role: 'head', attach: 'body' },
    limb([0.34, 0.75, 0.34], [-0.72, 1.55, 0], 0x8a7a66, 'armL'),
    { size: [0.46, 0.42, 0.46], pivot: [-0.72, 1.55, 0], offset: [0, -0.96, 0], color: 0x4a3a2a, role: 'armL', attach: 'body' },
    limb([0.34, 0.75, 0.34], [0.72, 1.55, 0], 0x8a7a66, 'armR'),
    { size: [0.46, 0.42, 0.46], pivot: [0.72, 1.55, 0], offset: [0, -0.96, 0], color: 0x4a3a2a, role: 'armR', attach: 'body' },
    limb([0.4, 0.8, 0.42], [-0.28, 0.8, 0], 0x3a3a40, 'legL', 'hips'),
    limb([0.4, 0.8, 0.42], [0.28, 0.8, 0], 0x3a3a40, 'legR', 'hips'),
  ],
  animate(p, time, id) {
    const phase = time * 2.8 + id * 1.7;
    const s = Math.sin(phase);
    p.lean = 0.15;
    // Heavy side-to-side sway with a bob that bottoms out on each footfall: a stomp.
    p.roll = s * 0.12;
    p.bob = -Math.abs(s) * 0.09;
    p.wobble = 0;
    p.headPitch = 0.1;
    p.headRoll = -s * 0.06;
    p.armL = -0.45 + s * 0.3;
    p.armR = -0.45 - s * 0.3;
    p.legL = s * 0.4;
    p.legR = -s * 0.4;
  },
};

/** Flicker: thin and pale violet, hovering with jerky glitch twitches and a bright eye strip. */
const FLICKER: RigSpec = {
  hipY: 0.7,
  capacity: CROWD_CAPACITY,
  shadow: 0.8,
  torsoTints: null,
  parts: [
    block([0.4, 0.6, 0.24], [0, 1.0, 0], 0x7a5cc8),
    { size: [0.36, 0.44, 0.36], pivot: [0, 1.3, 0.02], offset: [0, 0.22, 0], color: 0xd8ceff, role: 'head', attach: 'body' },
    // Glowing eye strip: the one bright detail that makes it read as uncanny at a distance.
    { size: [0.3, 0.07, 0.04], pivot: [0, 1.3, 0.02], offset: [0, 0.3, 0.19], color: 0x3a1a8a, role: 'head', attach: 'body' },
    limb([0.1, 0.7, 0.1], [-0.27, 1.25, 0], 0xb9a8f0, 'armL'),
    limb([0.1, 0.7, 0.1], [0.27, 1.25, 0], 0xb9a8f0, 'armR'),
    limb([0.13, 0.7, 0.15], [-0.1, 0.7, 0], 0x3a2d66, 'legL', 'hips'),
    limb([0.13, 0.7, 0.15], [0.1, 0.7, 0], 0x3a2d66, 'legR', 'hips'),
  ],
  animate(p, time, id) {
    const phase = time * 6 + id * 1.7;
    const s = Math.sin(phase);
    p.lean = 0.1;
    p.roll = Math.sin(time * 2 + id) * 0.05;
    // Hovers a little above the ground and drifts up and down.
    p.bob = 0.1 + Math.sin(time * 3 + id) * 0.06;
    // Rare sharp yaw glitches: the twitch is on for a few frames per cycle.
    p.wobble = Math.sin(time * 40 + id * 3) > 0.92 ? 0.35 : 0;
    p.headPitch = Math.sin(time * 9 + id) * 0.15;
    p.headRoll = p.wobble * 0.8;
    p.armL = -0.3 + s * 0.4;
    p.armR = -0.3 - s * 0.4;
    p.legL = s * 0.5;
    p.legR = -s * 0.5;
  },
};

/** Lobber: sickly olive body with a glowing acid sac on its belly; raises both arms to throw. */
const LOBBER: RigSpec = {
  hipY: 0.65,
  capacity: CROWD_CAPACITY,
  shadow: 0.95,
  torsoTints: null,
  parts: [
    block([0.5, 0.7, 0.34], [0, 0.98, 0], 0x4f6b3a),
    // The acid sac it throws: bright so it reads as the dangerous part from far away.
    block([0.4, 0.32, 0.22], [0, 0.88, 0.26], 0x9cff3a),
    { size: [0.4, 0.4, 0.4], pivot: [0, 1.33, 0.02], offset: [0, 0.2, 0], color: 0x2b3a22, role: 'head', attach: 'body' },
    limb([0.15, 0.6, 0.15], [-0.34, 1.25, 0], 0x8fa57a, 'armL'),
    limb([0.15, 0.6, 0.15], [0.34, 1.25, 0], 0x8fa57a, 'armR'),
    limb([0.19, 0.65, 0.21], [-0.13, 0.65, 0], 0x3a3f2e, 'legL', 'hips'),
    limb([0.19, 0.65, 0.21], [0.13, 0.65, 0], 0x3a3f2e, 'legR', 'hips'),
  ],
  animate(p, time, id, charge) {
    const phase = time * 3.5 + id * 1.7;
    const s = Math.sin(phase);
    const winding = charge > 0;
    // Winding up: lean back and throw both arms overhead.
    p.lean = winding ? -0.25 : 0.12;
    p.roll = s * 0.05;
    p.bob = Math.abs(s) * 0.04;
    p.wobble = 0;
    p.headPitch = winding ? -0.3 : 0.1;
    p.headRoll = 0;
    p.armL = winding ? -2.9 : -0.9 + s * 0.1;
    p.armR = winding ? -2.9 : -0.9 - s * 0.1;
    p.legL = s * 0.45;
    p.legR = -s * 0.45;
  },
};

/** Rig of every enemy kind. */
export const ENEMY_RIGS: Readonly<Record<EnemyKind, RigSpec>> = {
  walker: SHAMBLER,
  runner: SPRINTER,
  heavy: CRATEBACK,
  flicker: FLICKER,
  lobber: LOBBER,
};
