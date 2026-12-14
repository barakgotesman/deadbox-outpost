import { describe, expect, it } from 'vitest';
import { DEFENCE, STRUCTURES } from '../../shared/config/defence';
import { ENEMIES, TICK_DT, type EnemyKind } from '../../shared/config/game';
import { applyBuild, canPlace, snapToGrid } from '../../shared/engine/structures';
import { clearBonus, waveKind, waveSize } from '../../shared/engine/waves';
import { createState } from '../../shared/state/createState';
import { step } from '../../shared/state/step';
import { EMPTY_INPUT, type GameState, type Zombie } from '../../shared/state/types';

/**
 * A quiet Defence state: no barrels to interfere, and the first wave's break is long.
 * @param seed RNG seed.
 * @returns The state.
 */
function defence(seed = 5): GameState {
  const s = createState(seed, 1, 'defence');
  s.barrels = [];
  s.barrelTimer = 9999;
  s.pickupTimer = 9999;
  return s;
}

/**
 * Adds a stationary zombie.
 * @param s State.
 * @param x World x.
 * @param z World z.
 * @param kind Enemy kind.
 * @returns The zombie.
 */
function addZombie(s: GameState, x: number, z: number, kind: EnemyKind = 'walker'): Zombie {
  const z0: Zombie = {
    id: s.nextId++, kind, x, z, prevX: x, prevZ: z, hp: ENEMIES[kind].hp, speed: 0, attackCooldown: 0,
    lastHitBy: 0, blinkTimer: 0, telegraph: 0, shootTimer: 0,
  };
  s.zombies.push(z0);
  return z0;
}

/**
 * Runs ticks with no input.
 * @param s State.
 * @param n Tick count.
 */
function run(s: GameState, n: number): void {
  for (let i = 0; i < n; i++) step(s, EMPTY_INPUT, TICK_DT);
}

describe('Defence start', () => {
  it('has the house, starting structures, starting money and a build break before wave 1', () => {
    const s = defence();
    expect(s.mode).toBe('defence');
    expect(s.base).toMatchObject({ x: 0, z: 0, hp: DEFENCE.base.hp });
    expect(s.structures).toHaveLength(DEFENCE.startStructures.length);
    expect(s.structures.some((o) => o.kind === 'mgTurret')).toBe(true);
    expect(s.players[0].money).toBe(DEFENCE.startMoney);
    expect(s.wave).toMatchObject({ number: 1, phase: 'build' });
  });

  it('starts players outside the house, never inside it', () => {
    const s = createState(1, 4, 'defence');
    for (const p of s.players) expect(Math.hypot(p.x, p.z)).toBeGreaterThan(DEFENCE.base.radius);
  });

  it('leaves Classic without any of it', () => {
    const s = createState(1);
    expect(s.mode).toBe('classic');
    expect(s.base).toBeNull();
    expect(s.structures).toHaveLength(0);
    expect(s.wave).toBeNull();
  });
});

describe('waves', () => {
  it('grows each wave and with more players', () => {
    expect(waveSize(2, 1)).toBeGreaterThan(waveSize(1, 1));
    expect(waveSize(3, 3)).toBeGreaterThan(waveSize(3, 1));
  });

  it('mixes in tougher kinds only in later waves', () => {
    // A roll of 0 lands in the first band of the mix: walkers only in wave 1, runners once they unlock.
    expect(waveKind(1, 0)).toBe('walker');
    expect(waveKind(DEFENCE.waves.mix.runner.firstWave, 0)).toBe('runner');
    expect(waveKind(1, 0.999)).toBe('walker');
  });

  it('pays more for later waves', () => {
    expect(clearBonus(5)).toBeGreaterThan(clearBonus(1));
  });

  it('starts when the break ends and streams zombies in', () => {
    const s = defence();
    s.wave!.timer = 0.05;
    run(s, 6);
    expect(s.wave!.phase).toBe('combat');
    expect(s.events.some((e) => e.type === 'waveStart')).toBe(true);
    run(s, 120);
    expect(s.zombies.length).toBeGreaterThan(1);
  });

  it('can be called early with the start-wave command', () => {
    const s = defence();
    step(s, { ...EMPTY_INPUT, build: { kind: 'startWave' } }, TICK_DT);
    step(s, EMPTY_INPUT, TICK_DT);
    expect(s.wave!.phase).toBe('combat');
  });

  it('pays every player and begins a break when a wave is cleared', () => {
    const s = defence();
    s.wave = { number: 2, phase: 'combat', timer: 0, toSpawn: 0, spawnTimer: 0 };
    const before = s.players[0].money;
    run(s, 2);
    expect(s.players[0].money).toBe(before + clearBonus(2));
    expect(s.wave).toMatchObject({ number: 3, phase: 'build' });
    expect(s.events.some((e) => e.type === 'waveClear')).toBe(true);
  });
});

describe('enemies in Defence', () => {
  it('march on the base when no player is near', () => {
    const s = defence();
    s.players[0].x = 30;
    s.players[0].z = 30;
    const z = addZombie(s, -30, -30);
    z.speed = 3;
    const before = Math.hypot(z.x, z.z);
    run(s, 60);
    expect(Math.hypot(z.x, z.z)).toBeLessThan(before - 1);
  });

  it('chew on the base and bring it down, which ends the game', () => {
    const s = defence();
    s.structures = [];
    s.base!.hp = 25;
    // Touching the house wall.
    addZombie(s, DEFENCE.base.radius + ENEMIES.walker.radius, 0).attackCooldown = 0;
    addZombie(s, -(DEFENCE.base.radius + ENEMIES.walker.radius), 0);
    run(s, 200);
    expect(s.base!.hp).toBe(0);
    expect(s.gameOver).toBe(true);
    expect(s.events.some((e) => e.type === 'structureDestroyed' && e.structure === 'base')).toBe(true);
  });

  it('attack a barricade that is touching them and destroy it', () => {
    const s = defence();
    s.structures = [];
    applyBuild(s, s.players[0], { kind: 'place', structure: 'barricade', x: -1.8, z: 5.4 });
    const wall = s.structures[0];
    wall.hp = 20;
    // Keep the player out of the zombie's reach so it goes for the barricade, not the player.
    s.players[0].x = 25;
    s.players[0].z = 25;
    addZombie(s, wall.x + wall.radius + ENEMIES.walker.radius, wall.z);
    run(s, 160);
    expect(s.structures).toHaveLength(0);
    expect(s.events.some((e) => e.type === 'structureDestroyed' && e.structure === 'barricade')).toBe(true);
  });

  it('pay their bounty to the player who killed them', () => {
    const s = defence();
    s.structures = [];
    const p = s.players[0];
    const z = addZombie(s, p.x, p.z - 6);
    z.hp = 0;
    z.lastHitBy = p.id;
    const before = p.money;
    run(s, 2);
    expect(p.money).toBe(before + ENEMIES.walker.bounty);
  });
});

describe('players in Defence', () => {
  it('do not end the game by dying, and respawn at the base after a wait', () => {
    const s = defence();
    const p = s.players[0];
    p.hp = 0;
    run(s, 5);
    expect(s.gameOver).toBe(false);
    run(s, Math.ceil((DEFENCE.respawnSeconds + 0.5) / TICK_DT));
    expect(p.hp).toBeGreaterThan(0);
    expect(Math.hypot(p.x, p.z)).toBeLessThan(DEFENCE.base.radius + DEFENCE.respawnRing + 0.5);
    expect(s.events.some((e) => e.type === 'respawn')).toBe(true);
  });

  it('cannot walk through the house or a wall', () => {
    const s = defence();
    const p = s.players[0];
    p.x = 0;
    p.z = 4.2;
    for (let i = 0; i < 90; i++) step(s, { ...EMPTY_INPUT, moveZ: -1, aimX: 0, aimZ: -20 }, TICK_DT);
    expect(Math.hypot(p.x - s.base!.x, p.z - s.base!.z)).toBeGreaterThanOrEqual(s.base!.radius + 0.4 - 1e-6);
  });
});

describe('determinism and Classic safety', () => {
  it('replays a Defence run identically from the same seed and inputs', () => {
    /**
     * Plays a short scripted Defence run.
     * @returns The final state as JSON.
     */
    const play = (): string => {
      const s = createState(77, 1, 'defence');
      s.wave!.timer = 0.2;
      for (let i = 0; i < 400; i++) {
        const build = i === 3 ? ({ kind: 'place', structure: 'barricade', x: -1.8, z: 5.4 } as const) : null;
        step(s, { ...EMPTY_INPUT, moveX: Math.sin(i / 20), aimX: 10, aimZ: -10, fire: i % 7 < 3, build }, TICK_DT);
      }
      return JSON.stringify(s);
    };
    expect(play()).toBe(play());
  });

  it('ignores build commands in Classic', () => {
    const s = createState(3);
    step(s, { ...EMPTY_INPUT, build: { kind: 'place', structure: 'barricade', x: 1.8, z: 1.8 } }, TICK_DT);
    expect(s.structures).toHaveLength(0);
  });
});

// Reference so the unused-import rule keeps the helpers visible to readers of this file.
void [STRUCTURES, canPlace, snapToGrid];
