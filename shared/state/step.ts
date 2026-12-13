import {
  ARENA_HALF_SIZE,
  PLAYER,
  SEPARATION_CELL_SIZE,
  SPAWN,
  UNLOCKS,
  WEAPONS,
  ZOMBIE,
} from '../config/game';
import { OBSTACLES } from '../engine/arena';
import { rayCircle, resolveStatic } from '../engine/collision';
import { registerKill, tickCombo } from '../engine/combo';
import { nextFloat, nextRange } from '../engine/rng';
import { SpatialGrid } from '../engine/spatialGrid';
import type { GameState, InputSnapshot, Zombie } from './types';

const grid = new SpatialGrid(SEPARATION_CELL_SIZE);
/** Scratch position reused by collision resolution to avoid per-zombie allocation. */
const scratch = { x: 0, z: 0 };

/**
 * Clamps a number to [-1, 1], mapping NaN to 0 (inputs are untrusted once networked).
 * @param v Raw value.
 */
function clampAxis(v: number): number {
  return Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0;
}

/**
 * Advances the simulation by one fixed tick. Mutates `state` in place.
 * @param state Game state (mutated).
 * @param input Player input for this tick.
 * @param dt Fixed tick length in seconds.
 */
export function step(state: GameState, input: InputSnapshot, dt: number): void {
  if (state.gameOver) return;

  const p = state.player;
  // Snapshot previous positions so the renderer can interpolate between ticks.
  p.prevX = p.x;
  p.prevZ = p.z;
  for (const z of state.zombies) {
    z.prevX = z.x;
    z.prevZ = z.z;
  }

  movePlayer(state, input, dt);
  aimAndFire(state, input, dt);
  spawnZombies(state);
  updateZombies(state, dt);
  tickCombo(state.combo, dt);

  state.tick++;
  state.time += dt;

  if (p.hp <= 0) {
    state.gameOver = true;
    state.events.push({ type: 'gameOver' });
  }
}

/**
 * Applies movement input with obstacle and arena collision.
 * @param state Game state.
 * @param input Player input.
 * @param dt Tick length.
 */
function movePlayer(state: GameState, input: InputSnapshot, dt: number): void {
  const p = state.player;
  let mx = clampAxis(input.moveX);
  let mz = clampAxis(input.moveZ);
  // Normalise so diagonals are not faster than cardinal movement.
  const len = Math.hypot(mx, mz);
  if (len > 1) {
    mx /= len;
    mz /= len;
  }
  scratch.x = p.x + mx * PLAYER.speed * dt;
  scratch.z = p.z + mz * PLAYER.speed * dt;
  resolveStatic(scratch, PLAYER.radius, OBSTACLES, ARENA_HALF_SIZE);
  p.x = scratch.x;
  p.z = scratch.z;
}

/**
 * Updates aim direction and fires the pistol (hitscan) when ready.
 * @param state Game state.
 * @param input Player input.
 * @param dt Tick length.
 */
function aimAndFire(state: GameState, input: InputSnapshot, dt: number): void {
  const p = state.player;
  const ax = input.aimX - p.x;
  const az = input.aimZ - p.z;
  const alen = Math.hypot(ax, az);
  // Keep the previous direction when the cursor sits exactly on the player.
  if (Number.isFinite(alen) && alen > 1e-4) {
    p.dirX = ax / alen;
    p.dirZ = az / alen;
  }
  p.fireCooldown = Math.max(0, p.fireCooldown - dt);

  // Weapon switching only works for unlocked weapons (clients are never trusted).
  if (input.selectWeapon && state.unlocked.includes(input.selectWeapon)) p.weapon = input.selectWeapon;

  if (!input.fire || p.fireCooldown > 0) return;
  let def = WEAPONS[p.weapon];
  // An empty gun falls back to the pistol so the player is never defenceless.
  if (def.startAmmo !== null && p.ammo[p.weapon] <= 0) {
    p.weapon = 'pistol';
    def = WEAPONS.pistol;
  }
  p.fireCooldown = def.fireInterval;
  if (def.startAmmo !== null) p.ammo[p.weapon]--;

  const baseAngle = Math.atan2(p.dirX, p.dirZ);
  for (let n = 0; n < def.pellets; n++) {
    // Pellet angle is drawn from the seeded RNG so shotgun spread stays deterministic.
    const angle = def.pellets > 1 ? baseAngle + nextRange(state.rng, -def.spread / 2, def.spread / 2) : baseAngle;
    fireRay(state, def, angle, n === 0);
  }
}

/**
 * Casts one hitscan ray: it ends at the nearest of an obstacle, a zombie or max range.
 * @param state Game state.
 * @param def Weapon stats.
 * @param angle Ray angle (0 = +Z, matching the character yaw convention).
 * @param first True for the first ray of a trigger pull (drives one-per-shot effects like recoil).
 */
function fireRay(state: GameState, def: (typeof WEAPONS)[keyof typeof WEAPONS], angle: number, first: boolean): void {
  const p = state.player;
  const dx = Math.sin(angle);
  const dz = Math.cos(angle);
  let best: number = def.range;
  for (const o of OBSTACLES) {
    const d = rayCircle(p.x, p.z, dx, dz, o.x, o.z, o.radius);
    if (d >= 0 && d < best) best = d;
  }
  let target: Zombie | null = null;
  for (const z of state.zombies) {
    if (z.hp <= 0) continue;
    const d = rayCircle(p.x, p.z, dx, dz, z.x, z.z, ZOMBIE.radius);
    if (d >= 0 && d < best) {
      best = d;
      target = z;
    }
  }
  const toX = p.x + dx * best;
  const toZ = p.z + dz * best;
  state.events.push({ type: 'shot', weapon: p.weapon, fromX: p.x, fromZ: p.z, toX, toZ, first });
  if (target) {
    target.hp -= def.damage;
    // Shove the zombie along the shot; the movement pass resolves any collision this causes.
    target.x += dx * def.knockback;
    target.z += dz * def.knockback;
    state.events.push({ type: 'hit', x: toX, z: toZ, dirX: dx, dirZ: dz });
  }
}

/**
 * Spawns zombies on the arena edge until the time-based population target is met.
 * @param state Game state.
 */
function spawnZombies(state: GameState): void {
  const target = Math.min(SPAWN.maxAlive, Math.floor(SPAWN.initialTarget + state.time * SPAWN.growthPerSecond));
  let spawned = 0;
  while (state.zombies.length < target && spawned < SPAWN.maxPerTick) {
    spawned++;
    // Pick a point on the perimeter; retry a few times so we never spawn on top of the player.
    for (let attempt = 0; attempt < 4; attempt++) {
      const edge = Math.floor(nextFloat(state.rng) * 4);
      const along = nextRange(state.rng, -1, 1) * (ARENA_HALF_SIZE - SPAWN.edgeInset);
      const lim = ARENA_HALF_SIZE - SPAWN.edgeInset;
      const x = edge === 0 ? -lim : edge === 1 ? lim : along;
      const z = edge === 2 ? -lim : edge === 3 ? lim : along;
      if (Math.hypot(x - state.player.x, z - state.player.z) < SPAWN.minPlayerDistance) continue;
      state.zombies.push({
        id: state.nextId++,
        x,
        z,
        prevX: x,
        prevZ: z,
        hp: ZOMBIE.hp,
        speed: ZOMBIE.speed + nextRange(state.rng, -ZOMBIE.speedVariance, ZOMBIE.speedVariance),
        attackCooldown: 0,
      });
      break;
    }
  }
}

/**
 * Moves zombies toward the player with separation, resolves contact damage and removes the dead.
 * @param state Game state.
 * @param dt Tick length.
 */
function updateZombies(state: GameState, dt: number): void {
  const { zombies, player } = state;

  // Rebuild the neighbour grid so separation checks only touch nearby zombies.
  grid.clear();
  for (let i = 0; i < zombies.length; i++) grid.insert(i, zombies[i].x, zombies[i].z);

  const minDist = ZOMBIE.radius * 2;
  const reach = ZOMBIE.radius + PLAYER.radius + ZOMBIE.attackReach;

  for (let i = 0; i < zombies.length; i++) {
    const z = zombies[i];
    if (z.hp <= 0) continue;

    let dx = player.x - z.x;
    let dz = player.z - z.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 1e-4) {
      dx /= dist;
      dz /= dist;
    }

    // Separation: accumulate a push away from overlapping neighbours so hordes spread instead of stacking.
    let sx = 0;
    let sz = 0;
    grid.forNeighbours(z.x, z.z, (j) => {
      if (j === i) return;
      const o = zombies[j];
      const ox = z.x - o.x;
      const oz = z.z - o.z;
      const d2 = ox * ox + oz * oz;
      if (d2 >= minDist * minDist || d2 < 1e-8) return;
      const d = Math.sqrt(d2);
      const push = (minDist - d) / minDist;
      sx += (ox / d) * push;
      sz += (oz / d) * push;
    });

    // Stop at attack reach instead of walking into the player's centre.
    const advance = dist > reach * 0.9 ? 1 : 0;
    scratch.x = z.x + (dx * advance * z.speed + sx * z.speed) * dt;
    scratch.z = z.z + (dz * advance * z.speed + sz * z.speed) * dt;
    resolveStatic(scratch, ZOMBIE.radius, OBSTACLES, ARENA_HALF_SIZE);
    z.x = scratch.x;
    z.z = scratch.z;

    // Contact attack with a per-zombie cooldown.
    z.attackCooldown = Math.max(0, z.attackCooldown - dt);
    if (dist <= reach && z.attackCooldown <= 0 && player.hp > 0) {
      z.attackCooldown = ZOMBIE.attackCooldown;
      player.hp = Math.max(0, player.hp - ZOMBIE.contactDamage);
      state.events.push({ type: 'playerHurt', amount: ZOMBIE.contactDamage });
    }
  }

  // Remove dead zombies after the movement pass so indices used by the grid stay valid above.
  let write = 0;
  for (let i = 0; i < zombies.length; i++) {
    const z = zombies[i];
    if (z.hp > 0) {
      zombies[write++] = z;
      continue;
    }
    const mult = registerKill(state.combo);
    const points = ZOMBIE.killScore * mult;
    state.score += points;
    state.kills++;
    grantKillRewards(state);
    state.events.push({
      type: 'kill',
      x: z.x,
      z: z.z,
      dirX: player.dirX,
      dirZ: player.dirZ,
      points,
      multiplier: mult,
    });
  }
  zombies.length = write;
}

/**
 * Refunds ammo for a kill and unlocks any weapon whose combo milestone was just reached.
 * Unlocking auto-equips the new weapon so the reward is felt immediately.
 * @param state Game state (mutated).
 */
function grantKillRewards(state: GameState): void {
  const p = state.player;
  for (const id of state.unlocked) {
    const def = WEAPONS[id];
    if (def.startAmmo === null) continue;
    p.ammo[id] = Math.min(def.maxAmmo ?? Infinity, p.ammo[id] + def.ammoPerKill);
  }
  for (const u of UNLOCKS) {
    if (state.unlocked.includes(u.weapon) || state.combo.multiplier < u.multiplier) continue;
    state.unlocked.push(u.weapon);
    p.ammo[u.weapon] = WEAPONS[u.weapon].startAmmo ?? 0;
    p.weapon = u.weapon;
    state.events.push({ type: 'unlock', weapon: u.weapon });
  }
}
