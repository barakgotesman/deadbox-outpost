import { DEFENCE, STRUCTURES } from '../config/defence';
import { DIFFICULTY } from '../config/difficulty';
import {
  ARENA_HALF_SIZE,
  PLAYER,
  SEPARATION_CELL_SIZE,
  BARRELS,
  ENEMIES,
  LOOT,
  PICKUPS,
  REVIVE,
  type BlinkDef,
  type EnemyDef,
  type RangedDef,
  SPAWN,
  UNLOCKS,
  WEAPONS,
  type EnemyKind,
  type WeaponDef,
  type WeaponId,
} from '../config/game';
import { muzzlePosition } from '../engine/aim';
import { OBSTACLES } from '../engine/arena';
import { findBarrelSpot } from '../engine/barrels';
import { applyLoot, canUseLoot, rollLoot } from '../engine/loot';
import { pickupInterval } from '../engine/pickups';
import { pushOutOfCircle, rayCircle, resolveStatic, type Vec2 } from '../engine/collision';
import { registerKill, tickCombo } from '../engine/combo';
import { applyPing } from '../engine/pings';
import { trapSlow, updateTraps } from '../engine/traps';
import { nextFloat, nextRange } from '../engine/rng';
import { SpatialGrid } from '../engine/spatialGrid';
import { applyBuild } from '../engine/structures';
import { clearBonus, waveKind, waveSize } from '../engine/waves';
import { EMPTY_INPUT, type Barrel, type GameState, type InputSnapshot, type Player, type Zombie } from './types';

const grid = new SpatialGrid(SEPARATION_CELL_SIZE);
/** Scratch position reused by collision resolution to avoid per-zombie allocation. */
const scratch = { x: 0, z: 0 };
/** Reused for the barrel-tip position so firing allocates nothing. */
const muzzleScratch = { x: 0, z: 0 };

/**
 * Pushes `scratch` out of everything solid: trees and rocks, barrels, and (in Defence) structures and the base,
 * then keeps it inside the arena.
 * @param state Game state.
 * @param radius Radius of the thing being moved.
 */
function resolveWorld(state: GameState, radius: number): void {
  resolveStatic(scratch, radius, OBSTACLES, ARENA_HALF_SIZE);
  resolveStatic(scratch, radius, state.barrels, ARENA_HALF_SIZE);
  if (state.structures.length > 0) resolveStatic(scratch, radius, state.structures, ARENA_HALF_SIZE);
  if (state.base) pushOutOfCircle(scratch, radius, state.base);
}

/**
 * Clamps a number to [-1, 1], mapping NaN to 0 (inputs are untrusted once networked).
 * @param v Raw value.
 */
function clampAxis(v: number): number {
  return Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0;
}

/**
 * Players that are still up (not downed).
 * @param state Game state.
 */
function alivePlayers(state: GameState): Player[] {
  return state.players.filter((p) => p.hp > 0);
}

/**
 * The living player closest to a point, or null when everyone is down.
 * @param state Game state.
 * @param x World x.
 * @param z World z.
 */
function nearestAlivePlayer(state: GameState, x: number, z: number): Player | null {
  let best: Player | null = null;
  let bestD = Infinity;
  for (const p of state.players) {
    if (p.hp <= 0) continue;
    const d = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/**
 * Advances the simulation by one fixed tick. Mutates `state` in place.
 * @param state Game state (mutated).
 * @param input One input (drives player 0, as in single-player) or one input per player, in player order.
 * @param dt Fixed tick length in seconds.
 */
export function step(state: GameState, input: InputSnapshot | readonly InputSnapshot[], dt: number): void {
  if (state.gameOver) return;

  const inputs: readonly InputSnapshot[] = 'moveX' in input ? [input] : input;
  // Snapshot previous positions so the renderer can interpolate between ticks.
  for (const p of state.players) {
    p.prevX = p.x;
    p.prevZ = p.z;
  }
  for (const z of state.zombies) {
    z.prevX = z.x;
    z.prevZ = z.z;
  }

  for (let i = 0; i < state.players.length; i++) {
    const inp = inputs[i] ?? EMPTY_INPUT;
    movePlayer(state, state.players[i], inp, dt);
    aimAndFire(state, state.players[i], inp, dt);
    if (inp.build) applyBuild(state, state.players[i], inp.build);
    applyPing(state, state.players[i], inp.ping, dt);
  }
  const defence = state.mode === 'defence';
  // Classic keeps a time-based horde target; Defence sends numbered waves with build breaks between them.
  if (defence) updateWave(state, dt);
  else spawnZombies(state);
  updateBarrels(state, dt);
  // Traps act before the enemies move and die, so their kills are paid this tick. A mine's blast credits its owner
  // money only (the `true` marks it as not the player's own shooting).
  if (defence) updateTraps(state, dt, (x, z, radius, damage, minFraction, knockback, owner) => blastZombies(state, x, z, radius, damage, minFraction, knockback, owner, true));
  updateZombies(state, dt);
  if (defence) updateTurrets(state, dt);
  updateProjectiles(state, dt);
  if (defence) removeDestroyed(state);
  updatePickups(state, dt);
  for (const p of state.players) tickCombo(p.combo, dt);
  // Defence players respawn at the base; Classic players can be revived once by a teammate.
  if (defence) updateRespawns(state, dt);
  else updateRevives(state, dt);

  state.tick++;
  state.time += dt;

  // Classic ends when every player is down (a spectating player does not keep it alive); Defence when the base falls.
  const lost = defence ? (state.base?.hp ?? 0) <= 0 : state.players.every((p) => p.hp <= 0);
  if (lost) {
    state.gameOver = true;
    state.events.push({ type: 'gameOver' });
  }
}

/**
 * Co-op second chance. A connected player who just hit 0 HP and still has a revive becomes "downed":
 * they bleed out slowly, and a living teammate standing in the revive zone for `REVIVE.durationSec`
 * stands them back up with `REVIVE.hpFraction` of their health. Each player gets this once per run.
 * Zombies already ignore anyone at 0 HP, so a downed player is safe from further damage.
 * @param state Game state.
 * @param dt Tick length.
 */
function updateRevives(state: GameState, dt: number): void {
  for (const p of state.players) {
    if (p.hp > 0) continue;
    // A leaver cannot be revived, and a player who already used the second chance stays down.
    if (!p.connected) {
      p.downed = false;
      p.revivesLeft = 0;
      continue;
    }
    // First tick at 0 HP: enter the downed state (empty slots are disconnected, so they never get here).
    if (!p.downed) {
      if (p.revivesLeft <= 0) continue;
      p.downed = true;
      p.bleed = REVIVE.bleedOutSec;
      p.reviveProgress = 0;
    }

    const helper = state.players.find(
      (o) => o !== p && o.hp > 0 && o.connected && Math.hypot(o.x - p.x, o.z - p.z) <= REVIVE.radius,
    );
    if (helper) {
      // The bleed timer pauses while someone is tending to the player.
      p.reviveProgress = Math.min(1, p.reviveProgress + dt / REVIVE.durationSec);
    } else {
      p.reviveProgress = Math.max(0, p.reviveProgress - REVIVE.drainPerSec * dt);
      p.bleed -= dt;
    }

    if (p.reviveProgress >= 1) {
      p.hp = PLAYER.maxHp * REVIVE.hpFraction;
      p.downed = false;
      p.bleed = 0;
      p.reviveProgress = 0;
      p.revivesLeft--;
      state.events.push({ type: 'revive', player: p.id, x: p.x, z: p.z });
    } else if (p.bleed <= 0) {
      // Bled out: permanently down, the second chance is gone.
      p.downed = false;
      p.bleed = 0;
      p.reviveProgress = 0;
      p.revivesLeft = 0;
    }
  }
}

/**
 * Applies movement input with obstacle and arena collision. Downed players do not move.
 * @param state Game state.
 * @param p The player to move.
 * @param input That player's input.
 * @param dt Tick length.
 */
function movePlayer(state: GameState, p: Player, input: InputSnapshot, dt: number): void {
  if (p.hp <= 0) return;
  let mx = clampAxis(input.moveX);
  let mz = clampAxis(input.moveZ);
  // Normalise so diagonals are not faster than cardinal movement.
  const len = Math.hypot(mx, mz);
  if (len > 1) {
    mx /= len;
    mz /= len;
  }
  // A heavy gun slows the player: speed falls linearly with weight, but never below a floor.
  const speed = PLAYER.speed * weightFactor(p.weapon);
  scratch.x = p.x + (mx * speed + p.kickX) * dt;
  scratch.z = p.z + (mz * speed + p.kickZ) * dt;
  resolveWorld(state, PLAYER.radius);
  p.x = scratch.x;
  p.z = scratch.z;
  // Recoil push fades out exponentially so a shot is a short shove, not a drift.
  const fade = Math.exp(-PLAYER.recoilDecay * dt);
  p.kickX *= fade;
  p.kickZ *= fade;
}

/**
 * Movement speed multiplier for the held weapon.
 * @param weapon Equipped weapon.
 * @returns A factor in [PLAYER.minSpeedFactor, 1].
 */
export function weightFactor(weapon: WeaponId): number {
  return Math.max(PLAYER.minSpeedFactor, 1 - WEAPONS[weapon].weight * PLAYER.slowPerKg);
}

/**
 * Updates aim direction and fires the current weapon (hitscan) when ready.
 * @param state Game state.
 * @param p The shooter.
 * @param input That player's input.
 * @param dt Tick length.
 */
function aimAndFire(state: GameState, p: Player, input: InputSnapshot, dt: number): void {
  if (p.hp <= 0) return;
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
  if (input.selectWeapon && p.unlocked.includes(input.selectWeapon)) p.weapon = input.selectWeapon;

  if (!input.fire || p.fireCooldown > 0) return;
  let def = WEAPONS[p.weapon];
  // An empty gun falls back to the pistol so the player is never defenceless.
  if (def.startAmmo !== null && p.ammo[p.weapon] <= 0) {
    p.weapon = 'pistol';
    def = WEAPONS.pistol;
  }
  p.fireCooldown = def.fireInterval;
  if (def.startAmmo !== null) p.ammo[p.weapon]--;

  // Shots leave the barrel, not the player's centre: the gun is held to the right and sticks out forward.
  const { x: ox, z: oz } = muzzlePosition(p.x, p.z, p.dirX, p.dirZ, def.muzzle, muzzleScratch);

  // Aim from the muzzle at the target point so the bullet converges on the cursor instead of running
  // parallel to the facing direction (which would miss by the gun's side offset at close range).
  let fx = input.aimX - ox;
  let fz = input.aimZ - oz;
  const flen = Math.hypot(fx, fz);
  // Too close to the barrel (or invalid) to aim from the muzzle: fall back to the facing direction.
  if (!Number.isFinite(flen) || flen < def.muzzle.forward * 0.5) {
    fx = p.dirX;
    fz = p.dirZ;
  } else {
    fx /= flen;
    fz /= flen;
  }
  const baseAngle = Math.atan2(fx, fz);
  // Recoil: shove the player backward along the shot. Pushing a distance D with exponential decay
  // needs an initial speed of D * decay, which is what gets stored.
  p.kickX -= fx * def.recoilPush * PLAYER.recoilDecay;
  p.kickZ -= fz * def.recoilPush * PLAYER.recoilDecay;
  for (let n = 0; n < def.pellets; n++) {
    // Spread comes from the seeded RNG so every weapon stays deterministic.
    const angle = def.spread > 0 ? baseAngle + nextRange(state.rng, -def.spread / 2, def.spread / 2) : baseAngle;
    fireRay(state, p, def, ox, oz, angle, n === 0);
  }
}

/** What a traced ray ran into first. Reused between calls so firing allocates nothing. */
interface RayHit {
  /** Distance travelled (m): to the nearest solid thing, or the full range. */
  dist: number;
  barrel: Barrel | null;
  zombie: Zombie | null;
}

const rayHit: RayHit = { dist: 0, barrel: null, zombie: null };

/**
 * Traces a hitscan ray: it ends at the nearest of a tree or rock, a barrel, a zombie or max range. Friendly
 * structures never block it, so players and turrets shoot over their own barricades. Returns a shared scratch object.
 * @param state Game state.
 * @param ox Ray origin x.
 * @param oz Ray origin z.
 * @param dx Unit direction x.
 * @param dz Unit direction z.
 * @param range Maximum distance (m).
 */
function traceRay(state: GameState, ox: number, oz: number, dx: number, dz: number, range: number): RayHit {
  let best: number = range;
  for (const o of OBSTACLES) {
    const d = rayCircle(ox, oz, dx, dz, o.x, o.z, o.radius);
    if (d >= 0 && d < best) best = d;
  }
  // Barrels are solid: a bullet that reaches one hits it and goes no further.
  let targetBarrel: Barrel | null = null;
  for (const b of state.barrels) {
    if (b.fuse === -2) continue;
    const d = rayCircle(ox, oz, dx, dz, b.x, b.z, b.radius);
    if (d >= 0 && d < best) {
      best = d;
      targetBarrel = b;
    }
  }
  let target: Zombie | null = null;
  for (const z of state.zombies) {
    if (z.hp <= 0) continue;
    const d = rayCircle(ox, oz, dx, dz, z.x, z.z, ENEMIES[z.kind].radius);
    if (d >= 0 && d < best) {
      best = d;
      target = z;
      targetBarrel = null;
    }
  }
  rayHit.dist = best;
  rayHit.barrel = targetBarrel;
  rayHit.zombie = target;
  return rayHit;
}

/**
 * Applies the damage of a traced ray to whatever it hit, crediting `ownerId` (bullets never hurt players).
 * @param state Game state (mutated).
 * @param ownerId Player credited with the hit (a turret's owner for turret shots).
 * @param damage Damage per hit.
 * @param knockback Shove along the shot (m) before the enemy's own resistance.
 * @param dx Unit direction x.
 * @param dz Unit direction z.
 * @param toX Where the ray ended, x.
 * @param toZ Where the ray ended, z.
 * @param hit What the ray hit.
 * @param byTurret True for a turret's shot: any kill it causes pays money but does not build combo.
 */
function applyRayHit(
  state: GameState,
  ownerId: number,
  damage: number,
  knockback: number,
  dx: number,
  dz: number,
  toX: number,
  toZ: number,
  hit: RayHit,
  byTurret: boolean,
): void {
  const { barrel, zombie } = hit;
  if (barrel) {
    barrel.hp -= damage;
    barrel.owner = ownerId;
    // A barrel shot to pieces goes off this tick; one lit by a blast waits out its chain delay.
    if (barrel.hp <= 0 && barrel.fuse === -1) barrel.fuse = 0;
    state.events.push({ type: 'barrelHit', x: toX, z: toZ, dirX: dx, dirZ: dz });
  }
  if (zombie) {
    zombie.hp -= damage;
    zombie.lastHitBy = ownerId;
    zombie.lastHitTurret = byTurret;
    // Shove the zombie along the shot; the movement pass resolves any collision this causes.
    const shove = knockback * ENEMIES[zombie.kind].knockbackFactor;
    zombie.x += dx * shove;
    zombie.z += dz * shove;
    state.events.push({ type: 'hit', x: toX, z: toZ, dirX: dx, dirZ: dz, zombie: zombie.id });
  }
}

/**
 * Casts one hitscan ray from a player's gun and applies it.
 * @param state Game state.
 * @param p The shooter (credited with hits; bullets never hurt other players).
 * @param def Weapon stats.
 * @param ox Ray origin x (the muzzle).
 * @param oz Ray origin z (the muzzle).
 * @param angle Ray angle (0 = +Z, matching the character yaw convention).
 * @param first True for the first ray of a trigger pull (drives one-per-shot effects like recoil).
 */
function fireRay(state: GameState, p: Player, def: WeaponDef, ox: number, oz: number, angle: number, first: boolean): void {
  const dx = Math.sin(angle);
  const dz = Math.cos(angle);
  const hit = traceRay(state, ox, oz, dx, dz, def.range);
  const toX = ox + dx * hit.dist;
  const toZ = oz + dz * hit.dist;
  state.events.push({ type: 'shot', player: p.id, weapon: p.weapon, fromX: ox, fromZ: oz, toX, toZ, first });
  applyRayHit(state, p.id, def.damage, def.knockback, dx, dz, toX, toZ, hit, false);
}

/**
 * Chooses the kind of the next spawn. Runners then heavies phase in after a delay and ramp up to a
 * cap, so the opening is learnable and pressure rises with time.
 * @param state Game state (RNG advances).
 */
function pickKind(state: GameState): EnemyKind {
  /**
   * Linear 0..max ramp that starts at `start` seconds and reaches max after `seconds` more.
   * @param start Run time at which the ramp begins.
   * @param seconds Ramp duration.
   * @param max Value at the end of the ramp.
   */
  const startFactor = DIFFICULTY[state.difficulty].specialStart;
  /**
   * Linear 0..max ramp that begins at `start` (scaled by difficulty) and takes `seconds` to complete.
   * @param start Seconds into the run when the ramp begins, before the difficulty scale.
   * @param seconds Ramp duration.
   * @param max Value at the end of the ramp.
   */
  const ramp = (start: number, seconds: number, max: number): number =>
    Math.max(0, Math.min(1, (state.time - start * startFactor) / seconds)) * max;
  const runnerChance = ramp(SPAWN.runnerStartTime, SPAWN.runnerRampSeconds, SPAWN.runnerChanceMax);
  const heavyChance = ramp(SPAWN.heavyStartTime, SPAWN.heavyRampSeconds, SPAWN.heavyChanceMax);
  // Always draw so the RNG stream does not depend on which kinds are active yet. Runners take the
  // low band so their share is unaffected by heavies; heavies take the band just above it.
  const roll = nextFloat(state.rng);
  if (roll < runnerChance) return 'runner';
  if (roll < runnerChance + heavyChance) return 'heavy';
  const flickerChance = ramp(SPAWN.flickerStartTime, SPAWN.flickerRampSeconds, SPAWN.flickerChanceMax);
  if (roll < runnerChance + heavyChance + flickerChance) return 'flicker';
  const lobberChance = ramp(SPAWN.lobberStartTime, SPAWN.lobberRampSeconds, SPAWN.lobberChanceMax);
  if (roll < runnerChance + heavyChance + flickerChance + lobberChance) return 'lobber';
  return 'walker';
}

/**
 * Builds a zombie of a kind at a point. Speed and timers are jittered from the state RNG so a horde does not move in lockstep.
 * @param state Game state (RNG advances, next id is taken).
 * @param kind Enemy kind.
 * @param x Spawn x.
 * @param z Spawn z.
 */
function createZombie(state: GameState, kind: EnemyKind, x: number, z: number): Zombie {
  const def = ENEMIES[kind];
  const dc = DIFFICULTY[state.difficulty];
  return {
    id: state.nextId++,
    kind,
    x,
    z,
    prevX: x,
    prevZ: z,
    // Hit points stay whole numbers (a hit is 1 damage) and an enemy always takes at least one hit.
    hp: Math.max(1, Math.round(def.hp * dc.enemyHp)),
    speed: (def.speed + nextRange(state.rng, -def.speedVariance, def.speedVariance)) * dc.enemySpeed,
    attackCooldown: 0,
    lastHitBy: 0,
    blinkTimer: def.blink ? def.blink.interval + nextRange(state.rng, 0, def.blink.intervalVariance) : 0,
    telegraph: 0,
    shootTimer: def.ranged ? def.ranged.interval + nextRange(state.rng, 0, def.ranged.intervalVariance) : 0,
  };
}

/**
 * Whether a spawn point lies in rock or among trees. The rock outcrops reach into the arena edge where zombies spawn,
 * and a zombie must never appear inside one.
 * @param x World x.
 * @param z World z.
 * @returns True if the point is too close to an obstacle to spawn there.
 */
function insideObstacle(x: number, z: number): boolean {
  return OBSTACLES.some((o) => Math.hypot(x - o.x, z - o.z) < o.radius + SPAWN.obstacleClearance);
}

/**
 * Spawns zombies on the arena edge until the time-based population target is met.
 * @param state Game state.
 */
function spawnZombies(state: GameState): void {
  const living = alivePlayers(state);
  if (living.length === 0) return;
  // Difficulty scales with the players in the match (connected, up or down): more players, bigger horde.
  const extra = Math.max(0, state.players.filter((p) => p.connected).length - 1);
  const scale = 1 + SPAWN.perExtraPlayer * extra;
  const cap = SPAWN.maxAlive + SPAWN.maxAlivePerExtraPlayer * extra;
  const crowd = DIFFICULTY[state.difficulty].crowd;
  const target = Math.min(cap, Math.floor((SPAWN.initialTarget + state.time * SPAWN.growthPerSecond) * scale * crowd));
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
      if (living.some((p) => Math.hypot(x - p.x, z - p.z) < SPAWN.minPlayerDistance) || insideObstacle(x, z)) continue;
      state.zombies.push(createZombie(state, pickKind(state), x, z));
      break;
    }
  }
}

/**
 * Advances a teleporter's blink cycle: wait, charge (frozen and strobing), then land in a ring
 * around the player. The landing point comes from the state RNG, so runs stay deterministic.
 * @param state Game state (RNG advances on landing).
 * @param z The teleporter.
 * @param blink Its blink tuning.
 * @param def Its stats (collision radius).
 * @param dist Current distance to the target player.
 * @param target What it is hunting: a player or the base (it lands in a ring around it).
 * @param dt Tick length.
 * @returns True while the enemy is charging and must not move or attack this tick.
 */
function updateBlink(
  state: GameState,
  z: Zombie,
  blink: BlinkDef,
  def: EnemyDef,
  dist: number,
  target: Vec2,
  dt: number,
): boolean {
  if (z.telegraph > 0) {
    z.telegraph -= dt;
    if (z.telegraph > 0) return true;
    const angle = nextRange(state.rng, 0, Math.PI * 2);
    const r = nextRange(state.rng, blink.landMin, blink.landMax);
    scratch.x = target.x + Math.sin(angle) * r;
    scratch.z = target.z + Math.cos(angle) * r;
    // Push the landing point out of obstacles and back inside the arena.
    resolveWorld(state, def.radius);
    const fromX = z.x;
    const fromZ = z.z;
    z.x = scratch.x;
    z.z = scratch.z;
    // Snap the interpolation start too, or the renderer would draw a streak across the arena.
    z.prevX = z.x;
    z.prevZ = z.z;
    z.blinkTimer = blink.interval + nextRange(state.rng, 0, blink.intervalVariance);
    state.events.push({ type: 'blink', fromX, fromZ, toX: z.x, toZ: z.z });
    return false;
  }
  z.blinkTimer = Math.max(0, z.blinkTimer - dt);
  // A ready blink waits until the player is far enough away for it to matter.
  if (z.blinkTimer <= 0 && dist > blink.minRange) {
    z.telegraph = blink.telegraph;
    return true;
  }
  return false;
}

/**
 * Counts down lit barrels and detonates them, then refills the map with new barrels over time.
 * @param state Game state (RNG advances on refills).
 * @param dt Tick length.
 */
function updateBarrels(state: GameState, dt: number): void {
  const { barrels } = state;
  for (let i = 0; i < barrels.length; i++) {
    const b = barrels[i];
    if (b.fuse < 0) continue;
    b.fuse -= dt;
    if (b.fuse > 0) continue;
    explode(state, b);
    b.fuse = -2;
  }
  let write = 0;
  for (let i = 0; i < barrels.length; i++) if (barrels[i].fuse !== -2) barrels[write++] = barrels[i];
  barrels.length = write;

  // Refill slowly so the arena never runs out of barrels, but they stay worth saving.
  if (barrels.length >= BARRELS.count) {
    state.barrelTimer = BARRELS.respawnSeconds;
    return;
  }
  state.barrelTimer -= dt;
  if (state.barrelTimer > 0) return;
  state.barrelTimer = BARRELS.respawnSeconds;
  const ref = alivePlayers(state)[0];
  if (!ref) return;
  const spot = findBarrelSpot(state.rng, barrels, ref.x, ref.z, BARRELS.respawnMinDistance, BARRELS.respawnMaxDistance);
  if (spot) barrels.push({ id: state.nextId++, x: spot.x, z: spot.z, radius: BARRELS.radius, hp: BARRELS.hp, fuse: -1, owner: 0 });
}

/**
 * Damages and shoves every enemy inside a blast. Damage and shove fall off linearly from the centre; the kill
 * credit goes to `ownerId`. Shared by barrels and rocket turrets.
 * @param state Game state (mutated).
 * @param x Blast centre x.
 * @param z Blast centre z.
 * @param radius Blast radius (m).
 * @param damage Damage at the centre.
 * @param minFraction Fraction of `damage` still dealt at the very edge.
 * @param knockback Shove at the centre (m), before the enemy's own resistance.
 * @param ownerId Player credited with any kills.
 * @param byTurret True for a rocket turret's blast: kills pay money but do not build combo.
 */
function blastZombies(
  state: GameState,
  x: number,
  z: number,
  radius: number,
  damage: number,
  minFraction: number,
  knockback: number,
  ownerId: number,
  byTurret: boolean,
): void {
  for (const e of state.zombies) {
    if (e.hp <= 0) continue;
    const dx = e.x - x;
    const dz = e.z - z;
    const d = Math.hypot(dx, dz);
    if (d >= radius) continue;
    const f = 1 - d / radius;
    e.hp -= damage * (minFraction + (1 - minFraction) * f);
    e.lastHitBy = ownerId;
    e.lastHitTurret = byTurret;
    // Throw it away from the centre; the movement pass then resolves any collision this causes.
    const nx = d > 1e-4 ? dx / d : 1;
    const nz = d > 1e-4 ? dz / d : 0;
    const shove = knockback * f * ENEMIES[e.kind].knockbackFactor;
    e.x += nx * shove;
    e.z += nz * shove;
  }
}

/**
 * Detonates a barrel: damages and shoves enemies, hurts and shoves the player who shot it (never their
 * teammates: friendly fire is off), and lights other
 * barrels in range so they chain (further ones go off a little later, which reads as a wave).
 * Damage and shove fall off linearly with distance from the centre.
 * @param state Game state (mutated).
 * @param b The exploding barrel.
 */
function explode(state: GameState, b: Barrel): void {
  const R = BARRELS.blastRadius;
  state.events.push({ type: 'explosion', x: b.x, z: b.z, radius: R });
  blastZombies(state, b.x, b.z, R, BARRELS.zombieDamage, BARRELS.zombieMinFraction, BARRELS.zombieKnockback, b.owner, false);

  // Only the shooter is at risk, so a barrel is a danger to use rather than to be near.
  const p = state.players.find((pl) => pl.id === b.owner);
  const pdx = p ? p.x - b.x : 0;
  const pdz = p ? p.z - b.z : 0;
  const pd = Math.hypot(pdx, pdz);
  if (p && pd < R && p.hp > 0) {
    const f = 1 - pd / R;
    const dmg = Math.round(BARRELS.playerDamage * (BARRELS.playerMinFraction + (1 - BARRELS.playerMinFraction) * f));
    p.hp = Math.max(0, p.hp - dmg);
    state.events.push({ type: 'playerHurt', player: p.id, amount: dmg, fromX: b.x, fromZ: b.z });
    const nx = pd > 1e-4 ? pdx / pd : 1;
    const nz = pd > 1e-4 ? pdz / pd : 0;
    p.kickX += nx * BARRELS.playerKick * f;
    p.kickZ += nz * BARRELS.playerKick * f;
  }

  for (const o of state.barrels) {
    if (o === b || o.fuse !== -1) continue;
    const d = Math.hypot(o.x - b.x, o.z - b.z);
    if (d >= R) continue;
    o.hp = 0;
    o.owner = b.owner;
    o.fuse = BARRELS.chainDelay + d * BARRELS.chainStagger;
  }
}

/**
 * Ages health boxes (removing expired ones), lets a hurt player collect them, and spawns new ones.
 * A box is only collected when it can heal, so walking over one at full health does not waste it.
 * @param state Game state (RNG advances on spawn checks).
 * @param dt Tick length.
 */
function updatePickups(state: GameState, dt: number): void {
  const { pickups } = state;
  let write = 0;
  for (let i = 0; i < pickups.length; i++) {
    const pk = pickups[i];
    pk.life -= dt;
    if (pk.life <= 0) continue;
    // Loot drifts towards the nearest player who could use it, and any such player who touches it takes it.
    const isLoot = pk.kind !== undefined;
    let near: Player | null = null;
    let nearDist = Infinity;
    for (const p of state.players) {
      if (!canUseLoot(pk, p)) continue;
      const d = Math.hypot(pk.x - p.x, pk.z - p.z);
      if (d < nearDist) {
        near = p;
        nearDist = d;
      }
    }
    if (near) {
      if (isLoot && nearDist < LOOT.magnetRadius && nearDist >= LOOT.collectRadius) {
        // Drift in, ending just inside the collect radius so the touch test below succeeds on arrival.
        const pull = Math.min(LOOT.magnetSpeed * dt, nearDist - LOOT.collectRadius * 0.5);
        pk.x += ((near.x - pk.x) / nearDist) * pull;
        pk.z += ((near.z - pk.z) / nearDist) * pull;
        nearDist -= pull;
      }
      if (nearDist < (isLoot ? LOOT.collectRadius : PLAYER.radius + PICKUPS.radius)) {
        const got = applyLoot(pk, near);
        if ('healed' in got) state.events.push({ type: 'heal', player: near.id, x: pk.x, z: pk.z, amount: got.healed });
        else state.events.push({ type: 'loot', player: near.id, x: pk.x, z: pk.z, ...got });
        continue;
      }
    }
    pickups[write++] = pk;
  }
  pickups.length = write;

  state.pickupTimer -= dt;
  if (state.pickupTimer > 0) return;
  // Spawn only when it helps: someone is hurt, there is room, and a valid spot exists. The box lands
  // near the most hurt player.
  let neediest: Player | null = null;
  for (const p of state.players) {
    if (p.hp > 0 && p.hp < PLAYER.maxHp * PICKUPS.spawnBelowHpFraction && (!neediest || p.hp < neediest.hp)) neediest = p;
  }
  if (neediest && pickups.filter((p) => p.kind === undefined).length < PICKUPS.maxActive && spawnPickup(state, neediest)) {
    state.pickupTimer = pickupInterval(state.time, nextFloat(state.rng));
  } else {
    state.pickupTimer = PICKUPS.retryDelay;
  }
}

/**
 * Drops a health box at a random spot around the player: not inside an obstacle or the wall, and not
 * on top of another box. Gives up after a few tries (the caller retries soon).
 * @param state Game state (RNG advances).
 * @param player The player the box is placed around.
 * @returns True if a box was placed.
 */
function spawnPickup(state: GameState, player: Player): boolean {
  const { pickups } = state;
  const lim = ARENA_HALF_SIZE - PICKUPS.edgeClearance;
  for (let attempt = 0; attempt < PICKUPS.attempts; attempt++) {
    const angle = nextRange(state.rng, 0, Math.PI * 2);
    const r = nextRange(state.rng, PICKUPS.minPlayerDistance, PICKUPS.maxPlayerDistance);
    const x = player.x + Math.sin(angle) * r;
    const z = player.z + Math.cos(angle) * r;
    if (Math.abs(x) > lim || Math.abs(z) > lim) continue;
    if (OBSTACLES.some((o) => Math.hypot(x - o.x, z - o.z) < o.radius + PICKUPS.edgeClearance)) continue;
    if (pickups.some((p) => Math.hypot(x - p.x, z - p.z) < PICKUPS.minSpacing)) continue;
    pickups.push({ id: state.nextId++, x, z, life: PICKUPS.lifetime });
    return true;
  }
  return false;
}

/**
 * Advances a ranged enemy's throw cycle: wait, wind up (standing still), then release a projectile
 * aimed at where the player stands at that moment, so moving sideways dodges it.
 * @param state Game state (a projectile is added on release).
 * @param z The ranged enemy.
 * @param ranged Its ranged tuning.
 * @param def Its stats.
 * @param dist Current distance to the player.
 * @param dx Unit direction to the player, x.
 * @param dz Unit direction to the player, z.
 * @param dt Tick length.
 * @returns True while winding up and must not move this tick.
 */
function updateRanged(
  state: GameState,
  z: Zombie,
  ranged: RangedDef,
  def: EnemyDef,
  dist: number,
  dx: number,
  dz: number,
  dt: number,
): boolean {
  if (z.telegraph > 0) {
    z.telegraph -= dt;
    if (z.telegraph > 0) return true;
    // Release: spawn just outside the thrower so it never starts inside its own body.
    const sx = z.x + dx * (def.radius + ranged.projectileRadius);
    const sz = z.z + dz * (def.radius + ranged.projectileRadius);
    state.projectiles.push({
      id: state.nextId++,
      x: sx,
      z: sz,
      prevX: sx,
      prevZ: sz,
      vx: dx * ranged.projectileSpeed,
      vz: dz * ranged.projectileSpeed,
      life: ranged.projectileLife,
      radius: ranged.projectileRadius,
      damage: ranged.projectileDamage * DIFFICULTY[state.difficulty].enemyDamage,
    });
    z.shootTimer = ranged.interval + nextRange(state.rng, 0, ranged.intervalVariance);
    return false;
  }
  z.shootTimer = Math.max(0, z.shootTimer - dt);
  if (z.shootTimer <= 0 && dist <= ranged.maxRange && dist > 1e-4) {
    z.telegraph = ranged.windup;
    return true;
  }
  return false;
}

/**
 * Flies enemy projectiles in a straight line. They hurt the player on contact and vanish on
 * contact, against obstacles, at the arena edge or when their life runs out.
 * @param state Game state.
 * @param dt Tick length.
 */
function updateProjectiles(state: GameState, dt: number): void {
  const { projectiles } = state;
  let write = 0;
  for (let i = 0; i < projectiles.length; i++) {
    const pr = projectiles[i];
    pr.prevX = pr.x;
    pr.prevZ = pr.z;
    pr.x += pr.vx * dt;
    pr.z += pr.vz * dt;
    pr.life -= dt;

    let alive = pr.life > 0 && Math.abs(pr.x) < ARENA_HALF_SIZE && Math.abs(pr.z) < ARENA_HALF_SIZE;
    if (alive) {
      const victim = state.players.find((p) => p.hp > 0 && Math.hypot(pr.x - p.x, pr.z - p.z) < PLAYER.radius + pr.radius);
      if (victim) {
        victim.hp = Math.max(0, victim.hp - pr.damage);
        state.events.push({ type: 'playerHurt', player: victim.id, amount: pr.damage, fromX: pr.x, fromZ: pr.z });
        alive = false;
      }
    }
    if (alive) {
      for (const o of OBSTACLES) {
        if (Math.hypot(pr.x - o.x, pr.z - o.z) < o.radius + pr.radius) {
          alive = false;
          break;
        }
      }
    }
    if (alive && state.mode === 'defence') alive = !projectileHitsStructure(state, pr);
    if (alive) projectiles[write++] = pr;
  }
  projectiles.length = write;
}

/**
 * Moves zombies toward the player with separation, resolves contact damage and removes the dead.
 * @param state Game state.
 * @param dt Tick length.
 */
function updateZombies(state: GameState, dt: number): void {
  const { zombies } = state;
  const base = state.mode === 'defence' ? state.base : null;

  // Rebuild the neighbour grid so separation checks only touch nearby zombies.
  grid.clear();
  for (let i = 0; i < zombies.length; i++) grid.insert(i, zombies[i].x, zombies[i].z);

  for (let i = 0; i < zombies.length; i++) {
    const z = zombies[i];
    if (z.hp <= 0) continue;
    const def = ENEMIES[z.kind];
    // Classic: hunt the nearest living player; with everyone down the horde just stands. Defence: chase a player
    // who is close, otherwise march on the base (which is also what they chew on when barricades are in the way).
    let player = nearestAlivePlayer(state, z.x, z.z);
    if (base && !(player && Math.hypot(player.x - z.x, player.z - z.z) <= DEFENCE.aggroRadius)) player = null;
    const focus: Vec2 | null = player ?? base;
    if (!focus) continue;
    const reach = def.radius + (player ? PLAYER.radius : (base?.radius ?? 0)) + def.attackReach;

    let dx = focus.x - z.x;
    let dz = focus.z - z.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 1e-4) {
      dx /= dist;
      dz /= dist;
    }

    // Teleporters stand frozen while charging a blink: no movement and no attack.
    if (def.blink && updateBlink(state, z, def.blink, def, dist, focus, dt)) continue;
    // Ranged enemies stand still while winding up a throw.
    if (def.ranged && updateRanged(state, z, def.ranged, def, dist, dx, dz, dt)) continue;

    // Separation: accumulate a push away from overlapping neighbours so hordes spread instead of stacking.
    let sx = 0;
    let sz = 0;
    grid.forNeighbours(z.x, z.z, (j) => {
      if (j === i) return;
      const o = zombies[j];
      const ox = z.x - o.x;
      const oz = z.z - o.z;
      // Personal-space distance is the sum of both radii, so mixed crowds spread correctly.
      const minDist = def.radius + ENEMIES[o.kind].radius;
      const d2 = ox * ox + oz * oz;
      if (d2 >= minDist * minDist || d2 < 1e-8) return;
      const d = Math.sqrt(d2);
      const push = (minDist - d) / minDist;
      sx += (ox / d) * push;
      sz += (oz / d) * push;
    });

    // Stop at attack reach instead of walking into the player's centre.
    // Ranged enemies close to their hold range, then stop; if you get too near they back away.
    const advance = def.ranged
      ? dist > def.ranged.holdRange
        ? 1
        : dist < def.ranged.retreatRange
          ? -0.7
          : 0
      : dist > reach * 0.9
        ? 1
        : 0;
    // Spikes slow an enemy standing on them (checked only when some exist).
    const spd = state.traps.length > 0 ? z.speed * trapSlow(state.traps, z.x, z.z) : z.speed;
    scratch.x = z.x + (dx * advance * spd + sx * spd) * dt;
    scratch.z = z.z + (dz * advance * spd + sz * spd) * dt;
    resolveWorld(state, def.radius);
    z.x = scratch.x;
    z.z = scratch.z;

    // Contact attack with a per-zombie cooldown.
    z.attackCooldown = Math.max(0, z.attackCooldown - dt);
    if (z.attackCooldown <= 0) {
      if (player && dist <= reach && player.hp > 0) {
        z.attackCooldown = def.attackCooldown;
        const damage = def.contactDamage * DIFFICULTY[state.difficulty].enemyDamage;
        player.hp = Math.max(0, player.hp - damage);
        state.events.push({ type: 'playerHurt', player: player.id, amount: damage, fromX: z.x, fromZ: z.z });
        state.events.push({ type: 'enemyHit', zombie: z.id });
      } else if (base) {
        // Anything solid touching the zombie is fair game: a wall in its way, a turret, or the house itself.
        attackSolid(state, z, def);
      }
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
    // The kill belongs to whoever last damaged the enemy (a turret's owner for turret kills).
    const killer = state.players.find((p) => p.id === z.lastHitBy) ?? state.players[0];
    const defence = state.mode === 'defence';
    const bounty = defence ? Math.round(ENEMIES[z.kind].bounty * DIFFICULTY[state.difficulty].money) : 0;
    if (defence && z.lastHitTurret) {
      // A turret kill pays the bounty and counts as a kill, but earns no score, combo, unlock or ammo:
      // those stay rewards for the player's own shooting, so nobody can idle while turrets build their multiplier.
      killer.kills++;
      killer.money += bounty;
      rollLoot(state, z.kind, z.x, z.z, killer);
      state.events.push({ type: 'kill', player: killer.id, x: z.x, z: z.z, dirX: killer.dirX, dirZ: killer.dirZ, points: 0, multiplier: 1, money: bounty, zombie: z.id, kind: z.kind });
      continue;
    }
    const mult = registerKill(killer.combo);
    const points = ENEMIES[z.kind].killScore * mult;
    killer.score += points;
    killer.kills++;
    // Defence pays money for kills, separate from score.
    killer.money += bounty;
    grantKillRewards(state, killer);
    rollLoot(state, z.kind, z.x, z.z, killer);
    state.events.push({
      type: 'kill',
      player: killer.id,
      x: z.x,
      z: z.z,
      dirX: killer.dirX,
      dirZ: killer.dirZ,
      points,
      multiplier: mult,
      ...(defence ? { money: bounty } : {}),
      zombie: z.id,
      kind: z.kind,
    });
  }
  zombies.length = write;
}

/**
 * Refunds ammo for a kill and unlocks any weapon whose combo milestone was just reached.
 * Unlocking auto-equips the new weapon so the reward is felt immediately.
 * @param state Game state (mutated).
 * @param p The player who scored the kill; ammo and unlocks are per player.
 */
function grantKillRewards(state: GameState, p: Player): void {
  for (const id of p.unlocked) {
    const def = WEAPONS[id];
    if (def.startAmmo === null) continue;
    p.ammo[id] = Math.min(def.maxAmmo ?? Infinity, p.ammo[id] + def.ammoPerKill);
  }
  for (const u of UNLOCKS) {
    if (p.unlocked.includes(u.weapon) || p.combo.multiplier < u.multiplier) continue;
    p.unlocked.push(u.weapon);
    p.ammo[u.weapon] = WEAPONS[u.weapon].startAmmo ?? 0;
    p.weapon = u.weapon;
    state.events.push({ type: 'unlock', player: p.id, weapon: u.weapon });
  }
}

/**
 * Lets an enemy hit the nearest solid structure (or the base) it is touching, if any. Enemies keep walking into
 * barricades that block them, so this is what makes a barricade actually get chewed through.
 * @param state Game state (mutated).
 * @param z The attacking enemy (its cooldown is reset on a hit).
 * @param def Its stats.
 */
function attackSolid(state: GameState, z: Zombie, def: EnemyDef): void {
  let best: { x: number; z: number; radius: number; hp: number } | null = null;
  let bestGap = def.attackReach;
  for (const st of state.structures) {
    const gap = Math.hypot(z.x - st.x, z.z - st.z) - (def.radius + st.radius);
    if (gap <= bestGap) {
      bestGap = gap;
      best = st;
    }
  }
  const base = state.base;
  if (base && Math.hypot(z.x - base.x, z.z - base.z) - (def.radius + base.radius) <= bestGap) best = base;
  if (!best) return;
  z.attackCooldown = def.attackCooldown;
  state.events.push({ type: 'enemyHit', zombie: z.id });
  best.hp -= def.contactDamage * DIFFICULTY[state.difficulty].enemyDamage * DEFENCE.structureDamageFactor;
  // The hit lands on the side facing the attacker.
  const d = Math.hypot(z.x - best.x, z.z - best.z) || 1;
  state.events.push({ type: 'structureHit', x: best.x + ((z.x - best.x) / d) * best.radius, z: best.z + ((z.z - best.z) / d) * best.radius, base: best === base });
}

/**
 * Whether an enemy projectile has struck a structure or the base; if so it damages it (the caller removes the projectile).
 * @param state Game state (mutated).
 * @param pr The projectile.
 * @returns True if it hit something.
 */
function projectileHitsStructure(state: GameState, pr: { x: number; z: number; radius: number; damage: number }): boolean {
  for (const st of state.structures) {
    if (Math.hypot(pr.x - st.x, pr.z - st.z) < st.radius + pr.radius) {
      st.hp -= pr.damage * DEFENCE.structureDamageFactor;
      state.events.push({ type: 'structureHit', x: pr.x, z: pr.z, base: false });
      return true;
    }
  }
  const base = state.base;
  if (base && Math.hypot(pr.x - base.x, pr.z - base.z) < base.radius + pr.radius) {
    base.hp -= pr.damage * DEFENCE.structureDamageFactor;
    state.events.push({ type: 'structureHit', x: pr.x, z: pr.z, base: true });
    return true;
  }
  return false;
}

/**
 * Removes structures that ran out of HP (with an event each) and clamps the base at zero. Run after everything that can damage them.
 * @param state Game state (mutated).
 */
function removeDestroyed(state: GameState): void {
  const { structures } = state;
  let write = 0;
  for (let i = 0; i < structures.length; i++) {
    const st = structures[i];
    if (st.hp > 0) {
      structures[write++] = st;
      continue;
    }
    state.events.push({ type: 'structureDestroyed', structure: st.kind, x: st.x, z: st.z });
  }
  structures.length = write;
  const base = state.base;
  if (base && base.hp <= 0) {
    // The match ends this tick, so the fall is announced exactly once.
    base.hp = 0;
    state.events.push({ type: 'structureDestroyed', structure: 'base', x: base.x, z: base.z });
  }
}

/**
 * Turrets pick the nearest enemy in range, turn toward it and shoot. Machine guns fire a hitscan bullet (the same
 * ray as a player's gun, credited to the turret's owner); rocket turrets drop a blast on the target.
 * @param state Game state (RNG advances for bullet spread).
 * @param dt Tick length.
 */
function updateTurrets(state: GameState, dt: number): void {
  for (const st of state.structures) {
    if (st.kind === 'barricade') continue;
    const def = STRUCTURES[st.kind];
    st.cooldown = Math.max(0, st.cooldown - dt);
    // An overheated turret is out of action: it only cools, and fires again once it is down to its resume level.
    if (st.overheated) {
      st.heat = Math.max(0, st.heat - def.coolPerSecond * dt);
      if (st.heat <= def.resumeHeat) st.overheated = false;
      continue;
    }
    let target: Zombie | null = null;
    let bestD2 = def.range * def.range;
    for (const z of state.zombies) {
      if (z.hp <= 0) continue;
      const d2 = (z.x - st.x) * (z.x - st.x) + (z.z - st.z) * (z.z - st.z);
      if (d2 < bestD2) {
        bestD2 = d2;
        target = z;
      }
    }
    if (!target) {
      // Nothing to shoot at: the barrel gets to cool.
      st.heat = Math.max(0, st.heat - def.coolPerSecond * dt);
      continue;
    }
    st.angle = Math.atan2(target.x - st.x, target.z - st.z);
    if (st.cooldown > 0) continue;
    st.cooldown = def.fireInterval;
    // Every shot heats the weapon; at full heat it locks up until it has cooled (the player sees steam).
    st.heat += def.heatPerShot;
    if (st.heat >= 1) {
      st.heat = 1;
      st.overheated = true;
      state.events.push({ type: 'turretOverheat', structure: st.kind, x: st.x, z: st.z });
    }
    // The barrel tip sits just outside the turret body, toward the target.
    const ox = st.x + Math.sin(st.angle) * (st.radius + 0.4);
    const oz = st.z + Math.cos(st.angle) * (st.radius + 0.4);
    if (st.kind === 'mgTurret') {
      const aim = Math.atan2(target.x - ox, target.z - oz);
      const angle = def.spread > 0 ? aim + nextRange(state.rng, -def.spread / 2, def.spread / 2) : aim;
      const dx = Math.sin(angle);
      const dz = Math.cos(angle);
      const hit = traceRay(state, ox, oz, dx, dz, def.range);
      const toX = ox + dx * hit.dist;
      const toZ = oz + dz * hit.dist;
      state.events.push({ type: 'turretShot', structure: st.kind, fromX: ox, fromZ: oz, toX, toZ, angle });
      applyRayHit(state, st.owner, def.damage, def.knockback, dx, dz, toX, toZ, hit, true);
    } else {
      // A rocket lands on the target at once; the renderer draws its flight.
      state.events.push({ type: 'rocket', fromX: ox, fromZ: oz, toX: target.x, toZ: target.z });
      state.events.push({ type: 'explosion', x: target.x, z: target.z, radius: def.blastRadius });
      blastZombies(state, target.x, target.z, def.blastRadius, def.damage, 0.35, def.knockback, st.owner, true);
    }
  }
}

/**
 * Runs the Defence wave cycle: a build break counts down, then the wave streams in from the arena edge, and once
 * it is fully spawned and beaten everyone is paid and the next break begins.
 * @param state Game state (RNG advances on spawns).
 * @param dt Tick length.
 */
function updateWave(state: GameState, dt: number): void {
  const w = state.wave;
  if (!w) return;
  const connected = state.players.filter((p) => p.connected).length;
  if (w.phase === 'build') {
    w.timer -= dt;
    if (w.timer > 0) return;
    w.phase = 'combat';
    w.toSpawn = waveSize(w.number, connected, state.difficulty);
    w.spawnTimer = 0;
    state.events.push({ type: 'waveStart', wave: w.number });
    return;
  }
  if (w.toSpawn > 0) {
    w.spawnTimer -= dt;
    if (w.spawnTimer <= 0) {
      // Wait for room if the arena is crowded; a failed placement just tries again next tick.
      if (state.zombies.length < DEFENCE.waves.maxAlive && spawnWaveZombie(state, w.number)) {
        w.toSpawn--;
        w.spawnTimer = DEFENCE.waves.spawnInterval;
      } else {
        w.spawnTimer = 0;
      }
    }
    return;
  }
  if (state.zombies.length > 0) return;

  // Wave cleared: pay everyone, patch things up a little, and start the next break.
  const bonus = clearBonus(w.number, state.difficulty);
  for (const p of state.players) if (p.connected) p.money += bonus;
  for (const st of state.structures) st.hp = Math.min(STRUCTURES[st.kind].hp, st.hp + STRUCTURES[st.kind].hp * DEFENCE.waves.healFraction);
  // Worn spike plates recover a little too.
  for (const st of state.traps) st.hp = Math.min(STRUCTURES[st.kind].hp, st.hp + STRUCTURES[st.kind].hp * DEFENCE.waves.healFraction);
  if (state.base) state.base.hp = Math.min(state.base.maxHp, state.base.hp + state.base.maxHp * DEFENCE.waves.baseHealFraction);
  state.events.push({ type: 'waveClear', wave: w.number, bonus });
  w.number++;
  w.phase = 'build';
  w.timer = DEFENCE.waves.breakSeconds * DIFFICULTY[state.difficulty].breakTime;
}

/**
 * Spawns one zombie of the current wave on the arena edge, away from living players.
 * @param state Game state (RNG advances).
 * @param wave Wave number (decides the enemy mix).
 * @returns True if a zombie was placed.
 */
function spawnWaveZombie(state: GameState, wave: number): boolean {
  const living = alivePlayers(state);
  const lim = ARENA_HALF_SIZE - SPAWN.edgeInset;
  for (let attempt = 0; attempt < 4; attempt++) {
    const edge = Math.floor(nextFloat(state.rng) * 4);
    const along = nextRange(state.rng, -1, 1) * lim;
    const x = edge === 0 ? -lim : edge === 1 ? lim : along;
    const z = edge === 2 ? -lim : edge === 3 ? lim : along;
    if (living.some((p) => Math.hypot(x - p.x, z - p.z) < SPAWN.minPlayerDistance) || insideObstacle(x, z)) continue;
    state.zombies.push(createZombie(state, waveKind(wave, nextFloat(state.rng), state.difficulty), x, z));
    return true;
  }
  return false;
}

/**
 * Brings dead Defence players back: after a short wait they reappear on a ring around the house with full health
 * (their money is kept). Players who left the match do not respawn.
 * @param state Game state (mutated).
 * @param dt Tick length.
 */
function updateRespawns(state: GameState, dt: number): void {
  const base = state.base;
  if (!base) return;
  for (const p of state.players) {
    if (p.hp > 0 || !p.connected) {
      p.respawnTimer = 0;
      continue;
    }
    if (p.respawnTimer <= 0) p.respawnTimer = DEFENCE.respawnSeconds;
    p.respawnTimer -= dt;
    if (p.respawnTimer > 0) continue;
    const angle = (p.id / Math.max(1, state.players.length)) * Math.PI * 2;
    const r = base.radius + DEFENCE.respawnRing;
    p.x = base.x + Math.sin(angle) * r;
    p.z = base.z + Math.cos(angle) * r;
    p.prevX = p.x;
    p.prevZ = p.z;
    p.kickX = 0;
    p.kickZ = 0;
    p.hp = PLAYER.maxHp;
    p.respawnTimer = 0;
    state.events.push({ type: 'respawn', player: p.id, x: p.x, z: p.z });
  }
}
