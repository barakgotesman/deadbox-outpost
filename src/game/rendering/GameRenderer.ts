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
import { CROWD_CAPACITY, LIGHTING, PLAYER_COLORS, SHADOW, TORCH } from '../../../shared/config/render';
import { resolveAim } from '../../../shared/engine/aim';
import { OBSTACLES } from '../../../shared/engine/arena';
import type { Circle } from '../../../shared/engine/collision';
import { PING } from '../../../shared/config/ping';
import type { GameEvent, GameState, InputSnapshot, Player, Barrel, PingCommand } from '../../../shared/state/types';
import { AimGuide } from './aimGuide';
import { BaseView } from './baseView';
import { BuildGhost, RocketTrails } from './buildGhost';
import { BuildMode } from './buildMode';
import { EventEffects } from './eventFx';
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
import { ProjectileView } from './projectiles';
import { Disposables } from './disposables';
import { BlobShadows, BloodDecals, Particles, Tracers } from './effects';
import { followTarget } from './cameraTarget';
import { DamageArcs } from './damageArcs';
import { EdgeMarkers, type MarkerTarget } from './edgeMarkers';
import { PingMarkers } from './pingMarkers';
import { PingWheel } from './pingWheel';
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
  private arcs: DamageArcs | null = null;
  /** Icons on the screen border pointing at teammates who are out of view. */
  private markers: EdgeMarkers | null = null;
  /** Teammates' pings, and the wheel for choosing a ping type (desktop). */
  private pings: PingMarkers | null = null;
  private wheel: PingWheel | null = null;
  /** World point the wheel was opened on; the ping goes there however far the pointer moves to choose. */
  private wheelX = 0;
  private wheelZ = 0;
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
  /** Defence: the active build tool, the placement preview and the build command a click produces. */
  private readonly build = new BuildMode();
  /** Turns gameplay events into visual effects; created in `mount` once the views exist. */
  private eventFx: EventEffects | null = null;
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
      this.arcs = new DamageArcs(this.fxLayer);
      this.markers = new EdgeMarkers(this.fxLayer);
      this.pings = new PingMarkers(this.fxLayer);
      this.wheel = new PingWheel(this.fxLayer);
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
    this.eventFx = new EventEffects({
      decals: this.decals,
      tracers: this.tracers,
      particles: this.particles,
      explosions: this.explosions,
      smoke: this.smoke,
      rocketTrails: this.rocketTrails,
      floats: this.floats,
      hurt: this.hurt,
      arcs: this.arcs,
      pings: this.pings,
      crowd: this.crowd,
      rig: this.rig,
      rigs: this.rigs,
      focus: { localId: () => this.localId, x: () => this.lastPx, z: () => this.lastPz },
      toScreen: (x, y, z) => this.toScreen(x, y, z),
    });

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
    this.build.setTool(tool);
    if (this.input) this.input.blockWeaponKeys = tool !== null;
    if (!tool) this.buildGhost?.hide();
  }

  /**
   * Pins the placement ghost to a world point (touch placement); null makes it follow the mouse again.
   * @param point World point, or null.
   */
  setGhostAt(point: { x: number; z: number } | null): void {
    this.build.setPin(point);
  }

  /**
   * Where the placement ghost is and whether a structure could go there, as of the last frame.
   * @returns The ghost, or null when no placing tool is active.
   */
  getGhost(): GhostInfo | null {
    return this.build.getGhost();
  }

  /**
   * The structure the repair or sell tool points at, as of the last frame.
   * @returns Its id, or null.
   */
  getFocus(): number | null {
    return this.build.getFocus();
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
    this.crowd?.clear();
    this.arcs?.clear();
    this.pings?.clear();
    this.eventFx?.reset();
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
    if (this.build.active && input.consumeRightClick()) this.onBuildCancel?.();
    const building = this.build.active !== null;
    const ping = this.pingInput(input, rect);
    // A click shorter than one frame still counts as a press, so building never misses a fast click.
    const pressed = input.consumePress();
    const build = building ? this.build.command(input.isFiring || pressed, pressed, this.time) : null;
    return {
      moveX: input.moveX,
      moveZ: input.moveZ,
      aimX: this.aimX,
      aimZ: this.aimZ,
      // While building, the mouse button places things instead of shooting.
      fire: building || this.wheel?.isOpen ? false : input.isFiring,
      selectWeapon: input.takeSelectedWeapon(),
      build,
      ping,
    };
  }

  /**
   * Turns the ping key into a ping: a quick tap marks the spot under the pointer, holding it opens the type wheel
   * and releasing sends the choice at the spot the wheel was opened on. Only co-op matches use it.
   * @param input The device state.
   * @param rect The canvas rectangle in client px.
   * @returns The ping to send this frame, or null.
   */
  private pingInput(input: InputController, rect: DOMRect): PingCommand | null {
    const players = this.lastState?.players ?? [];
    const coop = players.filter((pl) => pl.connected).length > 1;
    const held = input.pingHeldMs();
    const wheel = this.wheel;
    if (coop && wheel && held !== null && held >= PING.holdSec * 1000 && !wheel.isOpen) {
      const p = input.pointer;
      wheel.show(p.x - rect.left, p.y - rect.top, p.x, p.y);
      this.wheelX = this.aimX;
      this.wheelZ = this.aimZ;
    }
    if (wheel?.isOpen) wheel.aim(input.pointer.x, input.pointer.y);
    const released = input.consumePingRelease();
    if (released === null) return null;
    if (wheel?.isOpen) {
      const kind = wheel.close();
      return coop && kind ? { kind, x: this.wheelX, z: this.wheelZ } : null;
    }
    if (!coop) return null;
    // A player who is down calls for help by default.
    const me = players.find((pl) => pl.id === this.localId);
    const kind = me && me.hp <= 0 && me.downed ? 'help' : 'here';
    return { kind, x: this.aimX, z: this.aimZ };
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

    // The camera follows the local player, also while down (so it stays on their body); only a player who is
    // out for good follows the first teammate still up.
    const local = state.players.find((pl) => pl.id === this.localId) ?? state.players[0];
    const p = followTarget(state, this.localId);
    const px = p.prevX + (p.x - p.prevX) * alpha;
    const pz = p.prevZ + (p.z - p.prevZ) * alpha;

    this.lastPx = px;
    this.lastPz = pz;
    if (this.eventFx) for (const e of events) this.eventFx.apply(e);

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
    const markerTargets: MarkerTarget[] = [];
    for (const pl of state.players) {
      const rig = this.rigFor(pl.id);
      const alive = pl.hp > 0;
      // A downed player stays on the field, curled up, until revived or bled out.
      rig.setVisible(alive || pl.downed);
      rig.setDowned(pl.downed && !alive, pl.reviveProgress, pl.bleed / REVIVE.bleedOutSec);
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
        markerTargets.push({ id: pl.id, ...this.toScreen(x, 1, z), downed: !alive, distance: Math.hypot(x - px, z - pz) });
      }
    }
    this.nameTags?.update(tags, this.names);
    if (this.container) {
      const w = this.container.clientWidth;
      const h = this.container.clientHeight;
      this.markers?.update(markerTargets, w, h, this.names);
      this.pings?.update(this.time, (x, y, z) => this.toScreen(x, y, z), w, h);
    }
    crowd.update(state.zombies, alpha, this.time, px, pz);
    this.barrelView?.update(state.barrels, shadows, this.time);
    this.projectiles?.update(state.projectiles, alpha, this.time);
    this.pickups?.update(state.pickups, this.time);
    // Buildings use soft ground shadows of their own (see `StructureShadows`).
    const soft = this.structureShadows;
    if (soft && this.structureView && this.baseView) {
      soft.begin();
      this.structureView.update(state.structures, state.traps, soft, this.time, dt);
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
    this.arcs?.update(dt);
    this.positionLabel(px, pz);
    this.updateAim(local, px, pz, state.barrels, paused);
    if (this.buildGhost) this.build.update(state, local, { x: this.aimX, z: this.aimZ }, paused, this.buildGhost);

    renderer.render(this.scene, this.rig.camera);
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
    if (!this.aimEnabled || paused || local.hp <= 0 || this.build.active !== null) {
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
    this.arcs?.dispose();
    this.arcs = null;
    this.markers?.dispose();
    this.markers = null;
    this.pings?.dispose();
    this.pings = null;
    this.wheel?.dispose();
    this.wheel = null;
    this.nameTags?.dispose();
    this.nameTags = null;
    this.rigs.clear();
    this.floats = null;
    this.hurt = null;
    this.eventFx = null;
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
