import {
  Color,
  DirectionalLight,
  HemisphereLight,
  PCFShadowMap,
  Plane,
  Raycaster,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { PLAYER, REVIVE, WEAPONS } from '../../../shared/config/game';
import { CROWD_CAPACITY, EXPLOSION, PARTICLES, PLAYER_COLORS, SHADOW, SHAKE } from '../../../shared/config/render';
import { resolveAim } from '../../../shared/engine/aim';
import { OBSTACLES } from '../../../shared/engine/arena';
import type { Circle } from '../../../shared/engine/collision';
import type { GameEvent, GameState, InputSnapshot, Player, Barrel } from '../../../shared/state/types';
import { AimGuide } from './aimGuide';
import { CameraRig } from './cameras';
import { PlayerRig } from './characters';
import { NameTags, type TagTarget } from './nameTags';
import { ZombieCrowd } from './enemyCrowd';
import { BarrelView } from './barrelView';
import { ExplosionFx } from './explosions';
import { PickupView } from './pickups';
import { ProjectileView } from './projectiles';
import { Disposables } from './disposables';
import { BlobShadows, BloodDecals, Particles, Tracers } from './effects';
import { FloatingTexts, HurtFlash } from './overlayFx';
import { InputController, type InputAction } from './input';
import { buildWorld } from './world';

/** Counters shown by the dev performance overlay. */
export interface RenderStats {
  drawCalls: number;
  triangles: number;
  decals: number;
  zombies: number;
}

/**
 * Owns the Three.js scene, camera and GPU resources. Reads simulation state, never changes it.
 * Lifecycle: `mount` -> repeated `readInput` / `draw` -> `dispose`.
 */
export class GameRenderer {
  private renderer: WebGLRenderer | null = null;
  private readonly disposables = new Disposables();
  private readonly scene = new Scene();
  private readonly rig = new CameraRig();
  private readonly raycaster = new Raycaster();
  private readonly ground = new Plane(new Vector3(0, 1, 0), 0);
  private readonly ndc = new Vector2();
  private readonly hit = new Vector3();
  private resizeObserver: ResizeObserver | null = null;
  private input: InputController | null = null;
  private container: HTMLElement | null = null;
  private sun: DirectionalLight | null = null;
  private decals: BloodDecals | null = null;
  private shadows: BlobShadows | null = null;
  private tracers: Tracers | null = null;
  private particles: Particles | null = null;
  private floats: FloatingTexts | null = null;
  private hurt: HurtFlash | null = null;
  private crowd: ZombieCrowd | null = null;
  private projectiles: ProjectileView | null = null;
  private pickups: PickupView | null = null;
  private barrelView: BarrelView | null = null;
  private explosions: ExplosionFx | null = null;
  private aimGuide: AimGuide | null = null;
  /** Whether the ground aim guide and the clamped reticle are on (desktop play only). */
  private aimEnabled = false;
  /** Barrels that currently stop a shot; refilled each frame and reused so aiming allocates nothing. */
  private readonly aimBarrels: Circle[] = [];
  /** Id of the player this client controls and follows; shake, hurt flash and score popups are theirs. */
  private localId = 0;
  /** Latest player position, used to scale explosion shake by distance. */
  private lastPx = 0;
  private lastPz = 0;
  /** One character rig per player id, created when the player is first seen. */
  private readonly rigs = new Map<number, PlayerRig>();
  private nameTags: NameTags | null = null;
  private names: ReadonlyMap<number, string> = new Map();
  private time = 0;
  private aimX = 0;
  private aimZ = -1;
  private stressRequested = false;
  /** Optional DOM label that follows the player (weapon + ammo). Positioned here; content owned by React. */
  playerLabel: HTMLElement | null = null;
  /** Overlay layer for floating numbers and the hurt flash; set by the React screen before `mount`. */
  fxLayer: HTMLElement | null = null;

  /**
   * Creates the canvas, scene and listeners.
   * @param container Element that sizes the canvas.
   * @throws If WebGL is unavailable.
   */
  mount(container: HTMLElement): void {
    if (this.renderer) return;
    this.container = container;
    const renderer = new WebGLRenderer({ antialias: true });
    // Cap pixel ratio: hi-dpi screens would otherwise multiply fill cost for little visible gain.
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);
    this.renderer = renderer;

    this.scene.background = new Color(0x2c5a22);
    const hemi = new HemisphereLight(0xdff3ff, 0x4d6b3a, 0.9);
    const sun = new DirectionalLight(0xfff0d0, 1.6);
    sun.position.set(SHADOW.offsetX, SHADOW.offsetY, SHADOW.offsetZ);
    // The shadow camera is a box around the player, moved each frame in `draw`.
    sun.castShadow = true;
    sun.shadow.mapSize.set(SHADOW.mapSize, SHADOW.mapSize);
    const sc = sun.shadow.camera;
    sc.left = -SHADOW.halfExtent;
    sc.right = SHADOW.halfExtent;
    sc.top = SHADOW.halfExtent;
    sc.bottom = -SHADOW.halfExtent;
    sc.near = 1;
    sc.far = 120;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    this.sun = sun;
    this.scene.add(hemi, sun, sun.target);
    this.scene.add(buildWorld(this.disposables));

    this.shadows = new BlobShadows(this.scene, this.disposables, CROWD_CAPACITY + 1);
    this.decals = new BloodDecals(this.scene, this.disposables);
    this.tracers = new Tracers(this.scene, this.disposables);
    this.particles = new Particles(this.scene, this.disposables);
    if (this.fxLayer) {
      this.floats = new FloatingTexts(this.fxLayer);
      this.hurt = new HurtFlash(this.fxLayer);
      this.nameTags = new NameTags(this.fxLayer);
    }
    this.crowd = new ZombieCrowd(this.scene, this.disposables, this.shadows);
    this.projectiles = new ProjectileView(this.scene, this.disposables);
    this.pickups = new PickupView(this.scene, this.disposables);
    this.barrelView = new BarrelView(this.scene, this.disposables);
    this.aimGuide = new AimGuide(this.scene, this.disposables);
    this.explosions = new ExplosionFx(this.scene, this.disposables);

    this.input = new InputController(renderer.domElement);
    this.input.onAction = (a) => this.handleAction(a);
    this.input.attach();

    // Observe the container itself: window resize alone misses layout-driven size changes.
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
  }

  /**
   * Handles a hotkey action.
   * @param a Action.
   */
  private handleAction(a: InputAction): void {
    if (import.meta.env.DEV && a === 'stress') this.stressRequested = true;
  }

  /**
   * Tells the renderer which player this client controls: their rig gets the ring, and their hurt
   * flash, shake and score popups are the ones shown.
   * @param id Player id.
   */
  setLocalPlayer(id: number): void {
    this.localId = id;
  }

  /**
   * Sets the display names shown above other players.
   * @param names Name per player id.
   */
  setPlayerNames(names: ReadonlyMap<number, string>): void {
    this.names = names;
  }

  /**
   * The character rig of a player, created the first time it is needed.
   * @param id Player id.
   */
  private rigFor(id: number): PlayerRig {
    let rig = this.rigs.get(id);
    if (!rig) {
      rig = new PlayerRig(this.scene, this.disposables, PLAYER_COLORS[id % PLAYER_COLORS.length], id === this.localId);
      this.rigs.set(id, rig);
    }
    return rig;
  }

  /**
   * Sets the camera zoom (touch devices zoom in so characters stay readable).
   * @param scale Zoom multiplier; 1 is the default framing.
   */
  setZoomScale(scale: number): void {
    this.rig.setZoom(scale);
  }

  /**
   * Turns the ground aim guide on or off (on for mouse play, off for touch and menus).
   * @param enabled True to show them.
   */
  setAimGuide(enabled: boolean): void {
    this.aimEnabled = enabled;
    if (!enabled) this.aimGuide?.hide();
  }

  /**
   * Turns camera shake on or off (the menu backdrop keeps the camera still).
   * @param enabled False to ignore every shake impulse.
   */
  setShakeEnabled(enabled: boolean): void {
    this.rig.shakeEnabled = enabled;
  }

  /** Clears persistent effects (decals, particles) when a new run starts. */
  reset(): void {
    this.decals?.clear();
    this.particles?.clear();
    this.explosions?.clear();
  }

  /** Returns true once per dev stress-key press (the session spawns the extra zombies). */
  consumeStressRequest(): boolean {
    const r = this.stressRequested;
    this.stressRequested = false;
    return r;
  }

  /** Resizes the canvas and camera to the container. */
  resize(): void {
    if (!this.renderer || !this.container) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h);
    this.rig.resize(w, h);
  }

  /**
   * Builds this frame's input: keyboard axes plus the pointer projected onto the ground plane (y = 0).
   * The engine only ever sees the resulting plain world-space point.
   */
  readInput(): InputSnapshot {
    const input = this.input;
    const el = this.renderer?.domElement;
    if (!input || !el) return { moveX: 0, moveZ: 0, aimX: this.aimX, aimZ: this.aimZ, fire: false, selectWeapon: null };
    const rect = el.getBoundingClientRect();
    const p = input.pointer;
    this.ndc.set(((p.x - rect.left) / rect.width) * 2 - 1, -((p.y - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.rig.camera);
    if (this.raycaster.ray.intersectPlane(this.ground, this.hit)) {
      this.aimX = this.hit.x;
      this.aimZ = this.hit.z;
    }
    return {
      moveX: input.moveX,
      moveZ: input.moveZ,
      aimX: this.aimX,
      aimZ: this.aimZ,
      fire: input.isFiring,
      selectWeapon: input.takeSelectedWeapon(),
    };
  }

  /**
   * Renders one frame from simulation state.
   * @param state Current simulation state.
   * @param alpha Interpolation factor 0..1 between the previous and current tick.
   * @param events Gameplay events since the last draw (consumed for effects).
   * @param dt Real frame delta seconds.
   * @param paused True while the game is paused: effects still settle with `dt`, but the animation clock does not advance.
   */
  draw(state: GameState, alpha: number, events: readonly GameEvent[], dt: number, paused = false): void {
    const { renderer, crowd, shadows, decals, tracers, sun } = this;
    if (!renderer || !crowd || !shadows || !decals || !tracers || !sun) return;
    if (!paused) this.time += dt;

    // The camera follows the local player; once they are down it follows the first player still up.
    const local = state.players.find((pl) => pl.id === this.localId) ?? state.players[0];
    const p = local.hp > 0 ? local : (state.players.find((pl) => pl.hp > 0) ?? local);
    const px = p.prevX + (p.x - p.prevX) * alpha;
    const pz = p.prevZ + (p.z - p.prevZ) * alpha;

    this.lastPx = px;
    this.lastPz = pz;
    for (const e of events) this.applyEvent(e);

    this.rig.update(px, pz, p.dirX, p.dirZ, dt);
    const f = this.rig.getFocus();
    sun.position.set(f.x + SHADOW.offsetX, SHADOW.offsetY, f.z + SHADOW.offsetZ);
    sun.target.position.set(f.x, 0, f.z);

    shadows.begin();
    const tags: TagTarget[] = [];
    for (const pl of state.players) {
      const rig = this.rigFor(pl.id);
      const alive = pl.hp > 0;
      // A downed player stays on the field, curled up, until revived or bled out.
      rig.setVisible(alive || pl.downed);
      rig.setDowned(pl.downed && !alive, pl.reviveProgress);
      if (!alive && !pl.downed) {
        if (pl.id !== this.localId) tags.push({ id: pl.id, sx: 0, sy: 0, hp: 0, alive: false });
        continue;
      }
      const x = pl.prevX + (pl.x - pl.prevX) * alpha;
      const z = pl.prevZ + (pl.z - pl.prevZ) * alpha;
      shadows.add(x, z, 1.0);
      // Speed only swings the legs; remote players interpolate over a snapshot (50 ms), not a tick.
      const speed = Math.hypot(pl.x - pl.prevX, pl.z - pl.prevZ) / (1 / 60);
      rig.setWeapon(pl.weapon);
      rig.update(x, z, pl.dirX, pl.dirZ, speed, this.time, dt);
      if (pl.id !== this.localId) {
        // A downed player's bar shows the bleed-out time left instead of health.
        const hp = alive ? pl.hp / PLAYER.maxHp : pl.bleed / REVIVE.bleedOutSec;
        tags.push({ id: pl.id, ...this.toScreen(x, alive ? 2.3 : 1.2, z), hp, alive: true, downed: !alive });
      }
    }
    this.nameTags?.update(tags, this.names);
    crowd.update(state.zombies, alpha, this.time, px, pz);
    this.barrelView?.update(state.barrels, shadows, this.time);
    this.projectiles?.update(state.projectiles, alpha, this.time);
    this.pickups?.update(state.pickups, this.time);
    shadows.end();
    tracers.update(dt);
    this.explosions?.update(dt);
    this.particles?.update(dt);
    this.floats?.update(dt);
    this.hurt?.update(dt);
    this.positionLabel(px, pz);
    this.updateAim(local, px, pz, state.barrels, paused);

    renderer.render(this.scene, this.rig.camera);
  }

  /**
   * Turns a gameplay event into visual effects.
   * @param e Event.
   */
  private applyEvent(e: GameEvent): void {
    const { decals, tracers } = this;
    if (!decals || !tracers) return;
    switch (e.type) {
      case 'shot': {
        // Tracers start at the muzzle (the simulation spawns the shot there) at the barrel height.
        tracers.spawn(e.fromX, e.fromZ, e.toX, e.toZ, WEAPONS[e.weapon].muzzle.height);
        // Per-shot effects fire once per trigger pull, not once per shotgun pellet.
        if (e.first) {
          this.rigs.get(e.player)?.kick(e.weapon);
          if (e.player === this.localId) this.rig.kick(WEAPONS[e.weapon].shake);
        }
        break;
      }
      case 'hit':
        decals.add(e.x + e.dirX * 0.5, e.z + e.dirZ * 0.5, 0.5 + Math.random() * 0.5, Math.random() * 6.28, Math.random());
        this.particles?.burst(e.x, e.z, e.dirX, e.dirZ, PARTICLES.perHit, 4);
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
        this.particles?.burst(e.x, e.z, e.dirX, e.dirZ, PARTICLES.perKill, 6);
        this.rig.kick(SHAKE.kill);
        if (e.player === this.localId) this.spawnKillText(e.x, e.z, e.points, e.multiplier);
        break;
      }
      case 'barrelHit':
        // A few orange sparks where the bullet struck.
        this.particles?.burst(e.x, e.z, -e.dirX, -e.dirZ, 4, 5, true);
        break;
      case 'explosion': {
        this.explosions?.spawn(e.x, e.z, e.radius);
        this.particles?.burst(e.x, e.z, 0, 0, EXPLOSION.embers, 9, true);
        // Shake fades linearly with distance, so a far blast is only a rumble.
        const dist = Math.hypot(e.x - this.lastPx, e.z - this.lastPz);
        this.rig.kick(SHAKE.explosion * Math.max(0, 1 - dist / SHAKE.explosionRange));
        break;
      }
      case 'revive':
        // Green "REVIVED" label where the player stands back up (the blood burst would read as damage).
        if (this.floats) {
          const { sx, sy } = this.toScreen(e.x, 2, e.z);
          this.floats.spawn(sx, sy, 'REVIVED', '#7dff9a', 20);
        }
        break;
      case 'playerHurt':
        if (e.player !== this.localId) break;
        this.hurt?.trigger();
        this.rig.kick(SHAKE.hurt);
        break;
      default:
        break;
    }
  }

  /**
   * Shows the floating "+points" above a kill; bigger and hotter-coloured at higher multipliers.
   * @param x World x.
   * @param z World z.
   * @param points Points awarded.
   * @param multiplier Combo multiplier applied.
   */
  private spawnKillText(x: number, z: number, points: number, multiplier: number): void {
    const el = this.renderer?.domElement;
    if (!this.floats || !el) return;
    this.hit.set(x, 1.8, z).project(this.rig.camera);
    const sx = (this.hit.x * 0.5 + 0.5) * el.clientWidth;
    const sy = (-this.hit.y * 0.5 + 0.5) * el.clientHeight;
    const text = multiplier > 1 ? `+${points}  x${multiplier}` : `+${points}`;
    const color = multiplier >= 4 ? '#ff6a3d' : multiplier >= 2 ? '#ffd23d' : '#ffffff';
    this.floats.spawn(sx, sy, text, color, 16 + Math.min(multiplier, 6) * 2);
  }

  /**
   * Projects a world point to CSS pixels inside the canvas.
   * @param x World x.
   * @param y World height.
   * @param z World z.
   */
  private toScreen(x: number, y: number, z: number): { sx: number; sy: number } {
    const el = this.renderer?.domElement;
    if (!el) return { sx: 0, sy: 0 };
    // The camera moved earlier this frame but its view matrix is only refreshed inside renderer.render(), so
    // projecting now would use last frame's view and make DOM tags trail the 3D character.
    this.rig.camera.updateMatrixWorld();
    this.hit.set(x, y, z).project(this.rig.camera);
    return { sx: (this.hit.x * 0.5 + 0.5) * el.clientWidth, sy: (-this.hit.y * 0.5 + 0.5) * el.clientHeight };
  }

  /**
   * Draws the ground aim guide: a line from the barrel to the end of the weapon's reach, cut short (and
   * tinted) where a tree, rock or barrel would stop the shot. Hidden while a menu freezes the game.
   * @param local The local player.
   * @param px Their interpolated world x.
   * @param pz Their interpolated world z.
   * @param liveBarrels Barrels on the map (exploded ones are skipped).
   * @param paused True while a menu freezes the game.
   */
  private updateAim(local: Player, px: number, pz: number, liveBarrels: readonly Barrel[], paused: boolean): void {
    const guide = this.aimGuide;
    if (!guide) return;
    if (!this.aimEnabled || paused || local.hp <= 0) {
      guide.hide();
      return;
    }
    const def = WEAPONS[local.weapon];
    const barrels = this.aimBarrels;
    barrels.length = 0;
    for (const b of liveBarrels) if (b.fuse !== -2) barrels.push(b);
    guide.update(resolveAim(px, pz, this.aimX, this.aimZ, def, OBSTACLES, barrels), def);
  }

  /**
   * Moves the DOM weapon label above the player's head.
   * @param px Player world x.
   * @param pz Player world z.
   */
  private positionLabel(px: number, pz: number): void {
    const label = this.playerLabel;
    const el = this.renderer?.domElement;
    if (!label || !el) return;
    this.hit.set(px, 2.3, pz).project(this.rig.camera);
    const x = (this.hit.x * 0.5 + 0.5) * el.clientWidth;
    const y = (-this.hit.y * 0.5 + 0.5) * el.clientHeight;
    label.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
  }

  /** Renderer statistics for the dev overlay. */
  getStats(): RenderStats {
    const info = this.renderer?.info.render;
    return {
      drawCalls: info?.calls ?? 0,
      triangles: info?.triangles ?? 0,
      decals: this.decals?.count ?? 0,
      zombies: this.crowd?.count ?? 0,
    };
  }

  /** Releases every listener, observer and GPU resource. Safe to call twice. */
  dispose(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.input?.detach();
    this.input = null;
    this.floats?.dispose();
    this.hurt?.dispose();
    this.nameTags?.dispose();
    this.nameTags = null;
    this.rigs.clear();
    this.floats = null;
    this.hurt = null;
    this.particles = null;
    this.disposables.disposeAll();
    const r = this.renderer;
    if (r) {
      r.dispose();
      // Frees the GL context immediately; React StrictMode would otherwise leak one per remount.
      r.forceContextLoss();
      r.domElement.remove();
    }
    this.renderer = null;
    this.container = null;
    this.playerLabel = null;
    this.aimGuide = null;
  }
}
