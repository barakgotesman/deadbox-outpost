import {
  Color,
  DirectionalLight,
  HemisphereLight,
  PointLight,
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
import { DIFFICULTY } from '../../../shared/config/difficulty';
import { CROWD_CAPACITY, EXPLOSION, LIGHTING, PARTICLES, PLAYER_COLORS, SHADOW, SHAKE, TORCH } from '../../../shared/config/render';
import { resolveAim } from '../../../shared/engine/aim';
import { OBSTACLES } from '../../../shared/engine/arena';
import type { Circle } from '../../../shared/engine/collision';
import { canPlace, snapToGrid } from '../../../shared/engine/structures';
import type { BuildCommand, GameEvent, GameState, InputSnapshot, Player, Barrel } from '../../../shared/state/types';
import { AimGuide } from './aimGuide';
import { BaseView } from './baseView';
import { BuildGhost, RocketTrails, type GhostFocus } from './buildGhost';
import { SmokeFx } from './smokeFx';
import { StructureShadows } from './structureShadows';
import { StructureView } from './structureView';
import type { BuildTool, GhostInfo } from '../session/types';
import { CameraRig } from './cameras';
import { PlayerRig } from './characters';
import { NameTags, type TagTarget } from './nameTags';
import { ZombieCrowd } from './enemyCrowd';
import { BarrelView } from './barrelView';
import { ExplosionFx } from './explosions';
import { PickupView } from './pickups';
import { lootText } from './lootText';
import { ProjectileView } from './projectiles';
import { Disposables } from './disposables';
import { BlobShadows, BloodDecals, Particles, Tracers } from './effects';
import { FloatingTexts, HurtFlash } from './overlayFx';
import { InputController, type InputAction } from './input';
import { buildWorld, type World } from './world';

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
  private hemi: HemisphereLight | null = null;
  /** Warm light that follows the player at night; hidden by day. */
  private torch: PointLight | null = null;
  private night = false;
  /** The static terrain and its ambient animation (cloud shadows, wind, floating motes). */
  private world: World | null = null;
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
  private smoke: SmokeFx | null = null;
  private structureView: StructureView | null = null;
  private structureShadows: StructureShadows | null = null;
  private baseView: BaseView | null = null;
  private buildGhost: BuildGhost | null = null;
  private rocketTrails: RocketTrails | null = null;
  /** Defence: the active build tool (null = shooting as normal). */
  private buildTool: BuildTool = null;
  /** Touch placement pins the ghost to a world point; null follows the mouse. */
  private ghostPin: { x: number; z: number } | null = null;
  private ghostInfo: GhostInfo | null = null;
  /** Id of the structure under the pointer for the repair and sell tools. */
  private focusId: number | null = null;
  private focusShape: GhostFocus | null = null;
  /** Render time of the last repair command (repairing while held is rate limited). */
  private lastRepairAt = -1;
  /** Latest state drawn; read when turning clicks into commands. */
  private lastState: GameState | null = null;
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
  /** Called when the player cancels building with a right click; the React layer drops its tool. */
  onBuildCancel: (() => void) | null = null;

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

    // Cool sky light, warm sun: the contrast between them is what makes the flat-shaded rocks and crowns read. The colours
    // are the day setup; `applyLighting` swaps them for the night of the Nightmare level.
    const day = LIGHTING.day;
    this.scene.background = new Color(day.background);
    const hemi = new HemisphereLight(day.skyColor, day.groundColor, day.hemiIntensity);
    const sun = new DirectionalLight(day.sunColor, day.sunIntensity);
    const torch = new PointLight(TORCH.color, TORCH.intensity, TORCH.distance, TORCH.decay);
    torch.visible = false;
    this.hemi = hemi;
    this.torch = torch;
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
    this.scene.add(hemi, sun, sun.target, torch);
    this.world = buildWorld(this.disposables);
    this.scene.add(this.world.group);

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
    this.smoke = new SmokeFx(this.scene, this.disposables);
    this.structureShadows = new StructureShadows(this.scene, this.disposables);
    this.structureView = new StructureView(this.scene, this.disposables, this.smoke);
    this.baseView = new BaseView(this.scene, this.disposables, this.smoke);
    this.buildGhost = new BuildGhost(this.scene, this.disposables);
    this.rocketTrails = new RocketTrails(this.scene, this.disposables);

    this.input = new InputController(renderer.domElement);
    this.input.onAction = (a) => this.handleAction(a);
    this.input.attach();

    // Observe the container itself: window resize alone misses layout-driven size changes.
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
  }

  /**
   * Switches between daylight and the night of the Nightmare level: moonlight, a dark blue background, no cloud shadows,
   * and the torch that follows the player.
   * @param night True for night.
   */
  private applyLighting(night: boolean): void {
    const { hemi, sun, torch } = this;
    if (!hemi || !sun || !torch) return;
    const l = LIGHTING[night ? 'night' : 'day'];
    this.night = night;
    this.scene.background = new Color(l.background);
    hemi.color.set(l.skyColor);
    hemi.groundColor.set(l.groundColor);
    hemi.intensity = l.hemiIntensity;
    sun.color.set(l.sunColor);
    sun.intensity = l.sunIntensity;
    torch.visible = night;
    this.world?.setNight(night);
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
   * Chooses what the pointer does: place a structure, repair, sell, or (null) shoot as normal. While a tool is
   * active, shooting and the aim line are off, and weapon hotkeys are ignored (1-3 pick structures instead).
   * @param tool The build tool.
   */
  setBuildTool(tool: BuildTool): void {
    this.buildTool = tool;
    this.ghostInfo = null;
    this.focusId = null;
    this.focusShape = null;
    if (this.input) this.input.blockWeaponKeys = tool !== null;
    if (!tool) {
      this.ghostPin = null;
      this.buildGhost?.hide();
    }
  }

  /**
   * Pins the placement ghost to a world point (touch placement); null makes it follow the mouse again.
   * @param point World point, or null.
   */
  setGhostAt(point: { x: number; z: number } | null): void {
    this.ghostPin = point;
  }

  /**
   * Where the placement ghost is and whether a structure could go there, as of the last frame.
   * @returns The ghost, or null when no placing tool is active.
   */
  getGhost(): GhostInfo | null {
    return this.ghostInfo;
  }

  /**
   * The structure the repair or sell tool points at, as of the last frame.
   * @returns Its id, or null.
   */
  getFocus(): number | null {
    return this.focusId;
  }

  /**
   * Converts a screen position to a point on the ground, for placing by touch.
   * @param clientX Screen x in CSS pixels.
   * @param clientY Screen y in CSS pixels.
   * @returns The world point, or null if the position does not hit the ground.
   */
  screenToGround(clientX: number, clientY: number): { x: number; z: number } | null {
    const el = this.renderer?.domElement;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    this.ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.rig.camera);
    return this.raycaster.ray.intersectPlane(this.ground, this.hit) ? { x: this.hit.x, z: this.hit.z } : null;
  }

  /**
   * A sensible first spot for a touch placement: a few meters in front of the local player.
   * @returns The world point, or null when no state has been drawn yet.
   */
  suggestGhostSpot(): { x: number; z: number } | null {
    const st = this.lastState;
    const me = st?.players.find((p) => p.id === this.localId) ?? st?.players[0];
    if (!me) return null;
    return { x: me.x + me.dirX * 3.6, z: me.z + me.dirZ * 3.6 };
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
    this.smoke?.clear();
    this.structureView?.clear();
    this.baseView?.clear();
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
    if (this.buildTool && input.consumeRightClick()) this.onBuildCancel?.();
    const building = this.buildTool !== null;
    // A click shorter than one frame still counts as a press, so building never misses a fast click.
    const pressed = input.consumePress();
    const build = building ? this.buildCommand(input.isFiring || pressed, pressed) : null;
    return {
      moveX: input.moveX,
      moveZ: input.moveZ,
      aimX: this.aimX,
      aimZ: this.aimZ,
      // While building, the mouse button places things instead of shooting.
      fire: building ? false : input.isFiring,
      selectWeapon: input.takeSelectedWeapon(),
      build,
    };
  }

  /**
   * The build command the mouse produces this frame: placing paints while held, repairing repeats while held,
   * selling reacts to one click. Uses last frame's ghost, so it is exactly what the player saw.
   * @param firing Whether the fire button is down (or was pressed this frame).
   * @param pressed Whether the button went down since the last frame (a fresh click).
   * @returns A command, or null.
   */
  private buildCommand(firing: boolean, pressed: boolean): BuildCommand | null {
    const tool = this.buildTool;
    if (!tool || !firing) return null;
    if (tool === 'repair') {
      if (this.focusId === null || this.time - this.lastRepairAt < 0.25) return null;
      this.lastRepairAt = this.time;
      return { kind: 'repair', id: this.focusId };
    }
    if (tool === 'sell') return pressed && this.focusId !== null ? { kind: 'sell', id: this.focusId } : null;
    const g = this.ghostInfo;
    return g && g.valid ? { kind: 'place', structure: tool, x: g.x, z: g.z } : null;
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
    this.lastState = state;

    // The camera follows the local player; once they are down it follows the first player still up.
    const local = state.players.find((pl) => pl.id === this.localId) ?? state.players[0];
    const p = local.hp > 0 ? local : (state.players.find((pl) => pl.hp > 0) ?? local);
    const px = p.prevX + (p.x - p.prevX) * alpha;
    const pz = p.prevZ + (p.z - p.prevZ) * alpha;

    this.lastPx = px;
    this.lastPz = pz;
    for (const e of events) this.applyEvent(e);

    // Nightmare is played at night; the switch happens once, when the run is first drawn.
    const night = DIFFICULTY[state.difficulty].night;
    if (night !== this.night) this.applyLighting(night);
    this.torch?.position.set(px, TORCH.height, pz);

    this.rig.update(px, pz, p.dirX, p.dirZ, dt);
    const f = this.rig.getFocus();
    sun.position.set(f.x + SHADOW.offsetX, SHADOW.offsetY, f.z + SHADOW.offsetZ);
    sun.target.position.set(f.x, 0, f.z);
    this.world?.update(this.time, f.x, f.z);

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
    // Buildings use soft ground shadows of their own (see `StructureShadows`).
    const soft = this.structureShadows;
    if (soft && this.structureView && this.baseView) {
      soft.begin();
      this.structureView.update(state.structures, soft, this.time, dt);
      this.baseView.update(state.base, soft, dt);
      soft.end();
    }
    shadows.end();
    tracers.update(dt);
    this.explosions?.update(dt);
    this.particles?.update(dt);
    this.smoke?.update(dt, this.rig.camera.quaternion);
    this.rocketTrails?.update(dt);
    this.floats?.update(dt);
    this.hurt?.update(dt);
    this.positionLabel(px, pz);
    this.updateAim(local, px, pz, state.barrels, paused);
    this.updateBuild(state, local, paused);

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
        if (e.player === this.localId) this.spawnKillText(e.x, e.z, e.points, e.multiplier, e.money);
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
      case 'built':
        this.puffDust(e.x, e.z, 4);
        break;
      case 'sold':
        this.puffDust(e.x, e.z, 5);
        break;
      case 'heal':
        if (this.floats && e.player === this.localId && e.amount > 0) {
          const { sx, sy } = this.toScreen(e.x, 2.2, e.z);
          this.floats.spawn(sx, sy, `+${Math.round(e.amount)} HP`, '#4cff6a', 20);
        }
        break;
      case 'loot':
        // The text appears where the loot was picked up, so you see what the auto-loot just gave you.
        if (this.floats && e.player === this.localId) {
          const { sx, sy } = this.toScreen(e.x, 2.2, e.z);
          const { text, color } = lootText(e);
          this.floats.spawn(sx, sy, text, color, 20);
        }
        break;
      case 'repaired':
        this.particles?.burst(e.x, e.z, 0, 0, 5, 3, true);
        if (this.floats && e.player === this.localId) {
          const { sx, sy } = this.toScreen(e.x, 2.2, e.z);
          this.floats.spawn(sx, sy, 'REPAIRED', '#a3e635', 18);
        }
        break;
      case 'structureHit':
        // Chips and sparks where it was struck, and a faint shudder for the big base.
        this.particles?.burst(e.x, e.z, 0, 0, e.base ? 4 : 3, 3.5, true);
        this.smoke?.emit(e.x, 0.9, e.z, 'dust');
        this.rig.kick(e.base ? 0.03 : 0.008);
        break;
      case 'structureDestroyed': {
        const big = e.structure === 'base';
        this.explosions?.spawn(e.x, e.z, big ? 7 : 2.8);
        this.particles?.burst(e.x, e.z, 0, 0, big ? EXPLOSION.embers * 2 : 12, big ? 10 : 6, true);
        this.puffDust(e.x, e.z, big ? 14 : 6);
        const dist = Math.hypot(e.x - this.lastPx, e.z - this.lastPz);
        this.rig.kick((big ? 1 : 0.3) * Math.max(0, 1 - dist / SHAKE.explosionRange));
        break;
      }
      case 'turretShot':
        tracers.spawn(e.fromX, e.fromZ, e.toX, e.toZ, 1.6);
        this.particles?.burst(e.fromX, e.fromZ, Math.sin(e.angle), Math.cos(e.angle), 2, 3, true);
        break;
      case 'rocket':
        if (this.rocketTrails && this.smoke) this.rocketTrails.spawn(e.fromX, e.fromZ, e.toX, e.toZ, this.smoke);
        break;
      case 'respawn':
        this.puffDust(e.x, e.z, 4);
        break;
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
   * @param money Defence bounty to show next to the points, if any.
   */
  private spawnKillText(x: number, z: number, points: number, multiplier: number, money?: number): void {
    const el = this.renderer?.domElement;
    if (!this.floats || !el) return;
    this.hit.set(x, 1.8, z).project(this.rig.camera);
    const sx = (this.hit.x * 0.5 + 0.5) * el.clientWidth;
    const sy = (-this.hit.y * 0.5 + 0.5) * el.clientHeight;
    const base = multiplier > 1 ? `+${points}  x${multiplier}` : `+${points}`;
    // A turret kill earns no points, so it shows only the money.
    const text = points === 0 ? `$${money ?? 0}` : money ? `${base}  $${money}` : base;
    const color = multiplier >= 4 ? '#ff6a3d' : multiplier >= 2 ? '#ffd23d' : '#ffffff';
    this.floats.spawn(sx, sy, text, color, 16 + Math.min(multiplier, 6) * 2);
  }

  /**
   * A small cloud of dust, for building, selling, respawning and rubble.
   * @param x World x.
   * @param z World z.
   * @param count Puffs.
   */
  private puffDust(x: number, z: number, count: number): void {
    for (let i = 0; i < count; i++) this.smoke?.emit(x + (Math.random() - 0.5) * 1.2, 0.3 + Math.random() * 0.5, z + (Math.random() - 0.5) * 1.2, 'dust');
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
   * Updates the build preview: the ghost block for placing tools (with its validity from the shared rules), or the
   * structure under the pointer for repair and sell.
   * @param state Game state.
   * @param local The local player.
   * @param paused True while a menu freezes the game.
   */
  private updateBuild(state: GameState, local: Player, paused: boolean): void {
    const ghost = this.buildGhost;
    if (!ghost) return;
    const tool = this.buildTool;
    if (!tool || paused || state.mode !== 'defence' || !state.base || local.hp <= 0) {
      ghost.hide();
      this.ghostInfo = null;
      this.focusId = null;
      return;
    }
    const at = this.ghostPin ?? { x: this.aimX, z: this.aimZ };
    this.focusId = null;
    this.focusShape = null;
    if (tool === 'repair' || tool === 'sell') {
      this.ghostInfo = null;
      let best = 1.2;
      for (const st of state.structures) {
        if (tool === 'sell' && st.owner !== local.id) continue;
        const d = Math.hypot(st.x - at.x, st.z - at.z) - st.radius;
        if (d < best) {
          best = d;
          this.focusId = st.id;
          this.focusShape = st;
        }
      }
    } else {
      const r = canPlace(state, local, tool, at.x, at.z);
      this.ghostInfo = r.ok
        ? { x: r.x, z: r.z, valid: true, reason: null }
        : { x: snapToGrid(at.x), z: snapToGrid(at.z), valid: false, reason: r.reason };
    }
    ghost.update(tool, this.ghostInfo, this.focusShape, Math.atan2(local.dirX, local.dirZ));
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
    if (!this.aimEnabled || paused || local.hp <= 0 || this.buildTool !== null) {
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
    this.world = null;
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
