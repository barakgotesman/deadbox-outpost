import { WEAPONS } from '../../../shared/config/game';
import { EXPLOSION, PARTICLES, SHAKE } from '../../../shared/config/render';
import type { GameEvent } from '../../../shared/state/types';
import { RocketTrails } from './buildGhost';
import { CameraRig } from './cameras';
import { PlayerRig } from './characters';
import { DamageArcs } from './damageArcs';
import { ZombieCrowd } from './enemyCrowd';
import { BloodDecals, Particles, Tracers } from './effects';
import { ExplosionFx } from './explosions';
import { lootText } from './lootText';
import { PING } from '../../../shared/config/ping';
import { PingMarkers } from './pingMarkers';
import { MultiKillTracker } from './multiKill';
import { FloatingTexts, HurtFlash } from './overlayFx';
import { SmokeFx } from './smokeFx';

/** The local player's identity and position, read when an event is turned into an effect. */
export interface PlayerFocus {
  /** Id of the player this screen controls. */
  localId(): number;
  /** World x of the player the camera follows (interpolated this frame). */
  x(): number;
  /** World z of the player the camera follows (interpolated this frame). */
  z(): number;
}

/** What {@link EventEffects} draws with. The overlay views are absent when no overlay layer was given. */
export interface EventEffectsDeps {
  decals: BloodDecals;
  tracers: Tracers;
  particles: Particles;
  explosions: ExplosionFx;
  smoke: SmokeFx;
  rocketTrails: RocketTrails;
  floats: FloatingTexts | null;
  hurt: HurtFlash | null;
  /** Red arcs pointing at what hurt the local player. */
  arcs: DamageArcs | null;
  /** Teammates' pings (null without an overlay layer). */
  pings: PingMarkers | null;
  /** The horde: told which enemies were shot, swung, or died. */
  crowd: ZombieCrowd;
  rig: CameraRig;
  /** Per-player character rigs (they kick when their player fires). */
  rigs: ReadonlyMap<number, PlayerRig>;
  focus: PlayerFocus;
  /** Projects a world point to CSS pixels inside the canvas. */
  toScreen: (x: number, y: number, z: number) => { sx: number; sy: number };
}

/**
 * Turns gameplay events (shots, kills, explosions, pickups, building...) into the visual effects that
 * answer them: blood, sparks, smoke, floating text, camera shake. It owns no GPU resources; the views it
 * drives belong to the renderer.
 */
export class EventEffects {
  /** Counts the local player's kills that land close together, for the DOUBLE / TRIPLE callouts. */
  private readonly multiKill = new MultiKillTracker();

  /**
   * @param d The views, camera rig and helpers the effects are drawn with.
   */
  constructor(private readonly d: EventEffectsDeps) {}

  /** Forgets the current kill burst (a new run starts). */
  reset(): void {
    this.multiKill.reset();
  }

  /**
   * Turns one gameplay event into visual effects.
   * @param e Event.
   */
  apply(e: GameEvent): void {
    const { decals, tracers, particles, explosions, smoke, rocketTrails, floats, hurt, arcs, pings, crowd, rig, rigs, focus, toScreen } = this.d;
    switch (e.type) {
      case 'shot': {
        // Tracers start at the muzzle (the simulation spawns the shot there) at the barrel height.
        tracers.spawn(e.fromX, e.fromZ, e.toX, e.toZ, WEAPONS[e.weapon].muzzle.height);
        // Per-shot effects fire once per trigger pull, not once per shotgun pellet.
        if (e.first) {
          rigs.get(e.player)?.kick(e.weapon);
          if (e.player === focus.localId()) rig.kick(WEAPONS[e.weapon].shake);
        }
        break;
      }
      case 'hit':
        crowd.noteHit(e.zombie);
        decals.add(e.x + e.dirX * 0.5, e.z + e.dirZ * 0.5, 0.5 + Math.random() * 0.5, Math.random() * 6.28, Math.random());
        particles.burst(e.x, e.z, e.dirX, e.dirZ, PARTICLES.perHit, 4);
        break;
      case 'kill': {
        // One big splat plus a few satellites thrown along the shot direction.
        decals.add(e.x, e.z, 1.6 + Math.random() * 1.2, Math.random() * 6.28, Math.random());
        for (let i = 0; i < 3; i++) {
          const d = 0.6 + Math.random() * 1.6;
          decals.add(
            e.x + e.dirX * d + (Math.random() - 0.5),
            e.z + e.dirZ * d + (Math.random() - 0.5),
            0.4 + Math.random() * 0.7,
            Math.random() * 6.28,
            Math.random(),
          );
        }
        particles.burst(e.x, e.z, e.dirX, e.dirZ, PARTICLES.perKill, 6);
        rig.kick(SHAKE.kill);
        crowd.addCorpse(e.zombie, e.kind, e.x, e.z, e.dirX, e.dirZ);
        if (e.player === focus.localId()) {
          this.killText(e.x, e.z, e.points, e.multiplier, e.money);
          this.multiKillText();
        }
        break;
      }
      case 'enemyHit':
        crowd.noteAttack(e.zombie);
        break;
      case 'ping':
        pings?.add(e.player, e.kind, e.x, e.z);
        // A phone buzzes briefly when a teammate (not you) pings.
        if (e.player !== focus.localId() && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(PING.vibrateMs);
        break;
      case 'barrelHit':
        // A few orange sparks where the bullet struck.
        particles.burst(e.x, e.z, -e.dirX, -e.dirZ, 4, 5, true);
        break;
      case 'explosion': {
        explosions.spawn(e.x, e.z, e.radius);
        particles.burst(e.x, e.z, 0, 0, EXPLOSION.embers, 9, true);
        // Shake fades linearly with distance, so a far blast is only a rumble.
        rig.kick(SHAKE.explosion * this.nearness(e.x, e.z));
        break;
      }
      case 'built':
        this.puffDust(e.x, e.z, 4);
        break;
      case 'sold':
        this.puffDust(e.x, e.z, 5);
        break;
      case 'heal':
        if (floats && e.player === focus.localId() && e.amount > 0) {
          const { sx, sy } = toScreen(e.x, 2.2, e.z);
          floats.spawn(sx, sy, `+${Math.round(e.amount)} HP`, '#4cff6a', 20);
        }
        break;
      case 'loot':
        // The text appears where the loot was picked up, so you see what the auto-loot just gave you.
        if (floats && e.player === focus.localId()) {
          const { sx, sy } = toScreen(e.x, 2.2, e.z);
          const { text, color } = lootText(e);
          floats.spawn(sx, sy, text, color, 20);
        }
        break;
      case 'repaired':
        particles.burst(e.x, e.z, 0, 0, 5, 3, true);
        if (floats && e.player === focus.localId()) {
          const { sx, sy } = toScreen(e.x, 2.2, e.z);
          floats.spawn(sx, sy, 'REPAIRED', '#a3e635', 18);
        }
        break;
      case 'structureHit':
        // Chips and sparks where it was struck, and a faint shudder for the big base.
        particles.burst(e.x, e.z, 0, 0, e.base ? 4 : 3, 3.5, true);
        smoke.emit(e.x, 0.9, e.z, 'dust');
        rig.kick(e.base ? 0.03 : 0.008);
        break;
      case 'structureDestroyed': {
        const big = e.structure === 'base';
        explosions.spawn(e.x, e.z, big ? 7 : 2.8);
        particles.burst(e.x, e.z, 0, 0, big ? EXPLOSION.embers * 2 : 12, big ? 10 : 6, true);
        this.puffDust(e.x, e.z, big ? 14 : 6);
        rig.kick((big ? 1 : 0.3) * this.nearness(e.x, e.z));
        break;
      }
      case 'turretShot':
        tracers.spawn(e.fromX, e.fromZ, e.toX, e.toZ, 1.6);
        particles.burst(e.fromX, e.fromZ, Math.sin(e.angle), Math.cos(e.angle), 2, 3, true);
        break;
      case 'rocket':
        rocketTrails.spawn(e.fromX, e.fromZ, e.toX, e.toZ, smoke);
        break;
      case 'respawn':
        this.puffDust(e.x, e.z, 4);
        break;
      case 'revive':
        // Green "REVIVED" label where the player stands back up (the blood burst would read as damage).
        if (floats) {
          const { sx, sy } = toScreen(e.x, 2, e.z);
          floats.spawn(sx, sy, 'REVIVED', '#7dff9a', 20);
        }
        break;
      case 'playerHurt':
        if (e.player !== focus.localId()) break;
        hurt?.trigger();
        rig.kick(SHAKE.hurt);
        if (arcs) {
          // Point at the attacker in screen space, so it is right whatever way the camera is turned.
          const me = toScreen(focus.x(), 0, focus.z());
          const src = toScreen(e.fromX, 0, e.fromZ);
          arcs.trigger(src.sx - me.sx, src.sy - me.sy, e.amount);
        }
        break;
      default:
        break;
    }
  }

  /**
   * How strongly a blast at a point is felt where the camera is: 1 on top of it, falling linearly to 0 at
   * the shake range.
   * @param x World x of the blast.
   * @param z World z of the blast.
   */
  private nearness(x: number, z: number): number {
    const { focus } = this.d;
    return Math.max(0, 1 - Math.hypot(x - focus.x(), z - focus.z()) / SHAKE.explosionRange);
  }

  /**
   * Shows the floating "+points" above a kill; bigger and hotter-coloured at higher multipliers.
   * @param x World x.
   * @param z World z.
   * @param points Points awarded.
   * @param multiplier Combo multiplier applied.
   * @param money Defence bounty to show next to the points, if any.
   */
  private killText(x: number, z: number, points: number, multiplier: number, money?: number): void {
    const { floats, toScreen } = this.d;
    if (!floats) return;
    const { sx, sy } = toScreen(x, 1.8, z);
    const base = multiplier > 1 ? `+${points}  x${multiplier}` : `+${points}`;
    // A turret kill earns no points, so it shows only the money.
    const text = points === 0 ? `$${money ?? 0}` : money ? `${base}  $${money}` : base;
    const color = multiplier >= 4 ? '#ff6a3d' : multiplier >= 2 ? '#ffd23d' : '#ffffff';
    floats.spawn(sx, sy, text, color, 16 + Math.min(multiplier, 6) * 2);
  }

  /**
   * Counts the local player's kill toward a burst and shows DOUBLE, TRIPLE or MASSACRE above them when it grows.
   */
  private multiKillText(): void {
    const { floats, toScreen, focus } = this.d;
    if (!floats) return;
    const tier = this.multiKill.record(performance.now() / 1000);
    if (!tier) return;
    const { sx, sy } = toScreen(focus.x(), 3.2, focus.z());
    floats.spawn(sx, sy, tier.label, tier.color, tier.size);
  }

  /**
   * A small cloud of dust, for building, selling, respawning and rubble.
   * @param x World x.
   * @param z World z.
   * @param count Puffs.
   */
  private puffDust(x: number, z: number, count: number): void {
    for (let i = 0; i < count; i++) this.d.smoke.emit(x + (Math.random() - 0.5) * 1.2, 0.3 + Math.random() * 0.5, z + (Math.random() - 0.5) * 1.2, 'dust');
  }
}
