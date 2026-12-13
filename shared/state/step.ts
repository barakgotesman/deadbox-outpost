import {
  ARENA_HALF_SIZE,
  PLAYER,
  SEPARATION_CELL_SIZE,
  BARRELS,
  ENEMIES,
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
import { OBSTACLES } from '../engine/arena';
import { findBarrelSpot } from '../engine/barrels';
import { pickupInterval } from '../engine/pickups';
import { rayCircle, resolveStatic } from '../engine/collision';
import { registerKill, tickCombo } from '../engine/combo';
import { nextFloat, nextRange } from '../engine/rng';
import { SpatialGrid } from '../engine/spatialGrid';
import { EMPTY_INPUT, type Barrel, type GameState, type InputSnapshot, type Player, type Zombie } from './types';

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
  }
  spawnZombies(state);
  updateBarrels(state, dt);
  updateZombies(state, dt);
  updateProjectiles(state, dt);
  updatePickups(state, dt);
  for (const p of state.players) tickCombo(p.combo, dt);
  updateRevives(state, dt);

  state.tick++;
  state.time += dt;

  // The match ends when every player is down (a spectating player does not keep it alive).
  if (state.players.every((p) => p.hp <= 0)) {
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
  resolveStatic(scratch, PLAYER.radius, OBSTACLES, ARENA_HALF_SIZE);
  resolveStatic(scratch, PLAYER.radius, state.barrels, ARENA_HALF_SIZE);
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
  // `right` is the character-local +X axis for a character facing (dirX, dirZ).
  const rightX = p.dirZ;
  const rightZ = -p.dirX;
  const ox = p.x + p.dirX * def.muzzle.forward + rightX * def.muzzle.side;
  const oz = p.z + p.dirZ * def.muzzle.forward + rightZ * def.muzzle.side;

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

/**
 * Casts one hitscan ray: it ends at the nearest of an obstacle, a zombie or max range.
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
  let best: number = def.range;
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
  const toX = ox + dx * best;
  const toZ = oz + dz * best;
  state.events.push({ type: 'shot', player: p.id, weapon: p.weapon, fromX: ox, fromZ: oz, toX, toZ, first });
  if (targetBarrel) {
    targetBarrel.hp -= def.damage;
    targetBarrel.owner = p.id;
    // A barrel shot to pieces goes off this tick; one lit by a blast waits out its chain delay.
    if (targetBarrel.hp <= 0 && targetBarrel.fuse === -1) targetBarrel.fuse = 0;
    state.events.push({ type: 'barrelHit', x: toX, z: toZ, dirX: dx, dirZ: dz });
  }
  if (target) {
    target.hp -= def.damage;
    target.lastHitBy = p.id;
    // Shove the zombie along the shot; the movement pass resolves any collision this causes.
    const shove = def.knockback * ENEMIES[target.kind].knockbackFactor;
    target.x += dx * shove;
    target.z += dz * shove;
    state.events.push({ type: 'hit', x: toX, z: toZ, dirX: dx, dirZ: dz });
  }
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
  const ramp = (start: number, seconds: number, max: number): number =>
    Math.max(0, Math.min(1, (state.time - start) / seconds)) * max;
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
  const target = Math.min(cap, Math.floor((SPAWN.initialTarget + state.time * SPAWN.growthPerSecond) * scale));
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
      if (living.some((p) => Math.hypot(x - p.x, z - p.z) < SPAWN.minPlayerDistance)) continue;
      const kind = pickKind(state);
      const def = ENEMIES[kind];
      state.zombies.push({
        id: state.nextId++,
        kind,
        x,
        z,
        prevX: x,
        prevZ: z,
        hp: def.hp,
        speed: def.speed + nextRange(state.rng, -def.speedVariance, def.speedVariance),
        attackCooldown: 0,
        lastHitBy: 0,
        blinkTimer: def.blink ? def.blink.interval + nextRange(state.rng, 0, def.blink.intervalVariance) : 0,
        telegraph: 0,
        shootTimer: def.ranged ? def.ranged.interval + nextRange(state.rng, 0, def.ranged.intervalVariance) : 0,
      });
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
 * @param target The player it is hunting (it lands in a ring around them).
 * @param dt Tick length.
 * @returns True while the enemy is charging and must not move or attack this tick.
 */
function updateBlink(
  state: GameState,
  z: Zombie,
  blink: BlinkDef,
  def: EnemyDef,
  dist: number,
  target: Player,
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
    resolveStatic(scratch, def.radius, OBSTACLES, ARENA_HALF_SIZE);
    resolveStatic(scratch, def.radius, state.barrels, ARENA_HALF_SIZE);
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

  for (const z of state.zombies) {
    if (z.hp <= 0) continue;
    const dx = z.x - b.x;
    const dz = z.z - b.z;
    const d = Math.hypot(dx, dz);
    if (d >= R) continue;
    const f = 1 - d / R;
    z.hp -= BARRELS.zombieDamage * (BARRELS.zombieMinFraction + (1 - BARRELS.zombieMinFraction) * f);
    z.lastHitBy = b.owner;
    // Throw it away from the centre; the movement pass then resolves any collision this causes.
    const nx = d > 1e-4 ? dx / d : 1;
    const nz = d > 1e-4 ? dz / d : 0;
    const shove = BARRELS.zombieKnockback * f * ENEMIES[z.kind].knockbackFactor;
    z.x += nx * shove;
    z.z += nz * shove;
  }

  // Only the shooter is at risk, so a barrel is a danger to use rather than to be near.
  const p = state.players.find((pl) => pl.id === b.owner);
  const pdx = p ? p.x - b.x : 0;
  const pdz = p ? p.z - b.z : 0;
  const pd = Math.hypot(pdx, pdz);
  if (p && pd < R && p.hp > 0) {
    const f = 1 - pd / R;
    const dmg = Math.round(BARRELS.playerDamage * (BARRELS.playerMinFraction + (1 - BARRELS.playerMinFraction) * f));
    p.hp = Math.max(0, p.hp - dmg);
    state.events.push({ type: 'playerHurt', player: p.id, amount: dmg });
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
    // The first hurt player to reach it takes it.
    const taker = state.players.find(
      (p) => p.hp > 0 && p.hp < PLAYER.maxHp && Math.hypot(pk.x - p.x, pk.z - p.z) < PLAYER.radius + PICKUPS.radius,
    );
    if (taker) {
      const healed = Math.min(PICKUPS.healAmount, PLAYER.maxHp - taker.hp);
      taker.hp += healed;
      state.events.push({ type: 'heal', player: taker.id, x: pk.x, z: pk.z, amount: healed });
      continue;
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
  if (neediest && pickups.length < PICKUPS.maxActive && spawnPickup(state, neediest)) {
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
      damage: ranged.projectileDamage,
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
        state.events.push({ type: 'playerHurt', player: victim.id, amount: pr.damage });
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

  // Rebuild the neighbour grid so separation checks only touch nearby zombies.
  grid.clear();
  for (let i = 0; i < zombies.length; i++) grid.insert(i, zombies[i].x, zombies[i].z);

  for (let i = 0; i < zombies.length; i++) {
    const z = zombies[i];
    if (z.hp <= 0) continue;
    const def = ENEMIES[z.kind];
    const reach = def.radius + PLAYER.radius + def.attackReach;
    // Each enemy hunts the nearest living player; with everyone down the horde just stands.
    const player = nearestAlivePlayer(state, z.x, z.z);
    if (!player) continue;

    let dx = player.x - z.x;
    let dz = player.z - z.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 1e-4) {
      dx /= dist;
      dz /= dist;
    }

    // Teleporters stand frozen while charging a blink: no movement and no attack.
    if (def.blink && updateBlink(state, z, def.blink, def, dist, player, dt)) continue;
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
    scratch.x = z.x + (dx * advance * z.speed + sx * z.speed) * dt;
    scratch.z = z.z + (dz * advance * z.speed + sz * z.speed) * dt;
    resolveStatic(scratch, def.radius, OBSTACLES, ARENA_HALF_SIZE);
    resolveStatic(scratch, def.radius, state.barrels, ARENA_HALF_SIZE);
    z.x = scratch.x;
    z.z = scratch.z;

    // Contact attack with a per-zombie cooldown.
    z.attackCooldown = Math.max(0, z.attackCooldown - dt);
    if (dist <= reach && z.attackCooldown <= 0 && player.hp > 0) {
      z.attackCooldown = def.attackCooldown;
      player.hp = Math.max(0, player.hp - def.contactDamage);
      state.events.push({ type: 'playerHurt', player: player.id, amount: def.contactDamage });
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
    // The kill, its points and its combo belong to whoever last damaged the enemy.
    const killer = state.players.find((p) => p.id === z.lastHitBy) ?? state.players[0];
    const mult = registerKill(killer.combo);
    const points = ENEMIES[z.kind].killScore * mult;
    killer.score += points;
    killer.kills++;
    grantKillRewards(state, killer);
    state.events.push({
      type: 'kill',
      player: killer.id,
      x: z.x,
      z: z.z,
      dirX: killer.dirX,
      dirZ: killer.dirZ,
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
