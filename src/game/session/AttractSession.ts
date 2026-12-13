import { ARENA_HALF_SIZE, MAX_CATCHUP_STEPS, MAX_FRAME_DELTA, PLAYER, TICK_DT, WEAPON_ORDER, type WeaponId } from '../../../shared/config/game';
import { createState } from '../../../shared/state/createState';
import { debugSpawn, debugUnlockAll } from '../../../shared/state/debug';
import { step } from '../../../shared/state/step';
import type { GameEvent, GameState, InputSnapshot } from '../../../shared/state/types';
import type { GameView } from './types';

/** Zombies placed before the first tick so the backdrop opens on a crowd instead of an empty field. */
const OPENING_HORDE = 28;
/** Simulated seconds the run starts at: a later game time means a bigger, more varied horde. */
const START_TIME = 20;
/** How many weapons of the arsenal (from the start of the list) the backdrop cycles through. */
const CALM_WEAPONS = 3;
/** Seconds the bot holds one weapon before switching, so the backdrop shows the whole arsenal. */
const WEAPON_SECONDS = 12;
/** Simulated seconds played before the first frame, so blood and scorch marks are already on the ground. */
const WARM_UP_SECONDS = 15;
/** The opening crowd stands between these distances (m) from the bot. */
const RING_NEAR = 9;
const RING_FAR = 24;
/** Fixed seed: the backdrop is the same battle every load. */
const SEED = 20260;

/**
 * A scripted run for the title screen: the real simulation and the real renderer, played by a bot that
 * kites the horde, shoots the nearest enemy and cycles weapons. It cannot die, takes no input and has no
 * HUD, so the menu shows exactly the graphics the game ships with.
 */
export class AttractSession {
  private readonly state: GameState;
  private rafId = 0;
  private running = false;
  private lastTime = 0;
  private accumulator = 0;
  private weaponTimer = 0;
  private weaponIndex = 1;
  private strafe = 1;
  private strafeTimer = 0;
  /** Kill and explosion events from the warm-up, drawn once on the first frame to lay down blood and scorch marks. */
  private warmEvents: GameEvent[] = [];

  /**
   * @param view Renderer-facing interface (the real renderer).
   */
  constructor(private readonly view: GameView) {
    this.state = createState(SEED);
    this.state.time = START_TIME;
    debugUnlockAll(this.state);
    debugSpawn(this.state, OPENING_HORDE, OPENING_HORDE);
    this.state.players[0].weapon = WEAPON_ORDER[this.weaponIndex];
    this.placeHordeInRing();
    for (let i = 0; i < WARM_UP_SECONDS / TICK_DT; i++) {
      this.tick(null);
      for (const e of this.state.events) if (e.type === 'kill' || e.type === 'explosion') this.warmEvents.push(e);
      this.state.events.length = 0;
    }
    // Keep the most recent marks only: the renderer caps its decals anyway.
    this.warmEvents = this.warmEvents.slice(-120);
  }

  /** Moves the opening horde from the arena edge to a ring around the bot, so the first frame is already a fight. */
  private placeHordeInRing(): void {
    const p = this.state.players[0];
    this.state.zombies.forEach((z, i) => {
      // Golden-angle spread: evenly scattered without a visible pattern, and no random numbers needed.
      const angle = i * 2.399963;
      const r = RING_NEAR + ((i * 37) % 100) / 100 * (RING_FAR - RING_NEAR);
      z.x = z.prevX = p.x + Math.cos(angle) * r;
      z.z = z.prevZ = p.z + Math.sin(angle) * r;
    });
  }

  /**
   * Runs one simulation tick with the bot's input, then keeps the bot alive.
   * @param select Weapon to switch to this tick, or null.
   */
  private tick(select: WeaponId | null): void {
    step(this.state, { ...this.think(), selectWeapon: select }, TICK_DT);
    // The backdrop is never allowed to end: refill health so the show goes on.
    this.state.players[0].hp = PLAYER.maxHp;
    if (this.state.gameOver) this.state.gameOver = false;
  }

  /** Starts the loop. A second call is ignored. */
  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.frame);
  }

  /** Stops the loop. */
  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }

  /**
   * Decides what the bot does this tick: shoot the nearest enemy, back away from the crowd, circle
   * around it, and drift back toward the middle of the arena so it never pins itself on a wall.
   * @returns The bot's input.
   */
  private think(): InputSnapshot {
    const p = this.state.players[0];
    let nearest = Infinity;
    let tx = p.x;
    let tz = p.z + 1;
    let awayX = 0;
    let awayZ = 0;
    for (const z of this.state.zombies) {
      const dx = z.x - p.x;
      const dz = z.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d < nearest) {
        nearest = d;
        tx = z.x;
        tz = z.z;
      }
      // Nearby enemies push the bot away, harder the closer they are.
      if (d < 9 && d > 0.01) {
        awayX -= dx / (d * d);
        awayZ -= dz / (d * d);
      }
    }
    // Unit push away from the crowd (so a big horde does not shove the bot arbitrarily hard), plus a sideways
    // component to circle it, plus a pull to the arena centre that grows toward the walls.
    const len = Math.hypot(awayX, awayZ) || 1;
    const pushX = awayX / len;
    const pushZ = awayZ / len;
    const homeX = (-p.x / ARENA_HALF_SIZE) * 3;
    const homeZ = (-p.z / ARENA_HALF_SIZE) * 3;
    return {
      moveX: pushX * 0.7 - pushZ * 0.6 * this.strafe + homeX,
      moveZ: pushZ * 0.7 + pushX * 0.6 * this.strafe + homeZ,
      aimX: tx,
      aimZ: tz,
      fire: nearest < 18,
      selectWeapon: null,
    };
  }

  /**
   * One animation frame: advance the bot's simulation on fixed ticks and draw it interpolated.
   * @param now High-resolution timestamp in ms.
   */
  private readonly frame = (now: number): void => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.frame);
    const dt = Math.min((now - this.lastTime) / 1000, MAX_FRAME_DELTA);
    this.lastTime = now;

    this.weaponTimer += dt;
    this.strafeTimer += dt;
    let select: WeaponId | null = null;
    if (this.weaponTimer > WEAPON_SECONDS) {
      this.weaponTimer = 0;
      // Pistol, shotgun and SMG only: the minigun's constant fire is too busy for a backdrop.
      this.weaponIndex = (this.weaponIndex + 1) % CALM_WEAPONS;
      select = WEAPON_ORDER[this.weaponIndex];
    }
    if (this.strafeTimer > 4) {
      this.strafeTimer = 0;
      this.strafe = -this.strafe;
    }

    this.accumulator += dt;
    let steps = 0;
    while (this.accumulator >= TICK_DT && steps < MAX_CATCHUP_STEPS) {
      this.tick(select);
      select = null;
      this.accumulator -= TICK_DT;
      steps++;
    }
    if (steps === MAX_CATCHUP_STEPS) this.accumulator = 0;

    const events = [...this.warmEvents, ...this.state.events];
    this.warmEvents = [];
    this.state.events.length = 0;
    this.view.draw(this.state, this.accumulator / TICK_DT, events, dt);
  };
}
