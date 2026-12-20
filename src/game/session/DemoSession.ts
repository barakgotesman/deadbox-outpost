import { MAX_CATCHUP_STEPS, MAX_FRAME_DELTA, TICK_DT } from '../../../shared/config/game';
import { step } from '../../../shared/state/step';
import { DEMO_PLAYER_HP, DEMOS, type DemoId, type DemoRun } from './demoScenarios';
import type { GameView } from './types';

/**
 * Plays one Field guide demo clip: the real simulation and the real renderer on a short scripted scene
 * that restarts when it ends. It takes no input, makes no sound and has no HUD; the demo player cannot
 * die, so the scene always plays out. Like the other sessions it runs on its own animation loop, outside React.
 */
export class DemoSession {
  private run: DemoRun;
  private time = 0;
  private rafId = 0;
  private running = false;
  private lastTime = 0;
  private accumulator = 0;

  /**
   * @param view Renderer-facing interface (the real renderer).
   * @param id Which clip to play.
   */
  constructor(
    private readonly view: GameView,
    private readonly id: DemoId,
  ) {
    this.run = DEMOS[id]();
  }

  /** Camera zoom this clip wants (the owner applies it to the renderer). */
  get zoom(): number {
    return this.run.zoom;
  }

  /** Starts the loop. A second call is ignored. */
  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.frame);
  }

  /** Stops the loop; the renderer is disposed by whoever created it. */
  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }

  /** Starts the scene over: a fresh world, and the blood and scorch marks of the last pass wiped. */
  private restart(): void {
    this.run = DEMOS[this.id]();
    this.time = 0;
    this.view.reset();
  }

  /** Advances the scene by one fixed tick. */
  private tick(): void {
    const { state } = this.run;
    step(state, this.run.tick(this.time), TICK_DT);
    this.time += TICK_DT;
    // The demo player is invulnerable: it can still be hit (the effects show) but never goes down.
    state.players[0].hp = DEMO_PLAYER_HP;
    state.players[0].downed = false;
    if (state.gameOver) state.gameOver = false;
  }

  /**
   * One animation frame: run the scene on fixed ticks, draw it interpolated, and loop when it ends.
   * @param now High-resolution timestamp in ms.
   */
  private readonly frame = (now: number): void => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.frame);
    const dt = Math.min((now - this.lastTime) / 1000, MAX_FRAME_DELTA);
    this.lastTime = now;

    this.accumulator += dt;
    let steps = 0;
    while (this.accumulator >= TICK_DT && steps < MAX_CATCHUP_STEPS) {
      this.tick();
      this.accumulator -= TICK_DT;
      steps++;
    }
    if (steps === MAX_CATCHUP_STEPS) this.accumulator = 0;

    const { state } = this.run;
    const events = [...state.events];
    state.events.length = 0;
    this.view.draw(state, this.accumulator / TICK_DT, events, dt);
    if (this.time >= this.run.seconds) this.restart();
  };
}
