import { describe, expect, it } from 'vitest';
import { DEFENCE } from '../../shared/config/defence';
import { DEFAULT_DIFFICULTY, DIFFICULTY, DIFFICULTY_ORDER, parseDifficulty, type Difficulty } from '../../shared/config/difficulty';
import { ENEMIES, PLAYER, TICK_DT } from '../../shared/config/game';
import { clearBonus, waveKind, waveSize } from '../../shared/engine/waves';
import { createState } from '../../shared/state/createState';
import { step } from '../../shared/state/step';
import { EMPTY_INPUT, type GameMode, type GameState, type Zombie } from '../../shared/state/types';

/**
 * A quiet run: no barrels or health boxes to interfere, and immortal players so the horde can be counted.
 * @param mode Game mode.
 * @param difficulty Difficulty level.
 * @param seed RNG seed.
 * @returns The state.
 */
function quiet(mode: GameMode, difficulty: Difficulty, seed = 8): GameState {
  const s = createState(seed, 1, mode, difficulty);
  s.barrels = [];
  s.barrelTimer = 9999;
  s.pickupTimer = 9999;
  return s;
}

/**
 * Runs ticks with no input.
 * @param s State.
 * @param n Tick count.
 */
function run(s: GameState, n: number): void {
  for (let i = 0; i < n; i++) step(s, EMPTY_INPUT, TICK_DT);
}

/**
 * Adds a motionless zombie with plenty of hit points.
 * @param s State.
 * @param x World x.
 * @param z World z.
 * @returns The zombie.
 */
function addDummy(s: GameState, x: number, z: number): Zombie {
  const dummy: Zombie = {
    id: s.nextId++, kind: 'walker', x, z, prevX: x, prevZ: z, hp: 1e6, speed: 0, attackCooldown: 0,
    lastHitBy: 0, blinkTimer: 0, telegraph: 0, shootTimer: 0,
  };
  s.zombies.push(dummy);
  return dummy;
}

describe('difficulty table', () => {
  it('lists the four levels easiest first, and Intermediate changes nothing', () => {
    expect(DIFFICULTY_ORDER).toEqual(['beginner', 'intermediate', 'expert', 'nightmare']);
    expect(DEFAULT_DIFFICULTY).toBe('intermediate');
    expect(DIFFICULTY.intermediate).toMatchObject({
      enemyHp: 1, enemySpeed: 1, enemyDamage: 1, crowd: 1, specialStart: 1, specialWaveShift: 0, money: 1, breakTime: 1, baseHp: 1,
    });
  });

  it('gets harder at every step', () => {
    const harder: (keyof typeof DIFFICULTY.beginner)[] = ['enemyHp', 'enemySpeed', 'enemyDamage', 'crowd'];
    const easier: (keyof typeof DIFFICULTY.beginner)[] = ['specialStart', 'specialWaveShift', 'money', 'breakTime', 'baseHp'];
    for (let i = 1; i < DIFFICULTY_ORDER.length; i++) {
      const lo = DIFFICULTY[DIFFICULTY_ORDER[i - 1]];
      const hi = DIFFICULTY[DIFFICULTY_ORDER[i]];
      for (const k of harder) expect(hi[k], k).toBeGreaterThan(lo[k] as number);
      for (const k of easier) expect(hi[k], k).toBeLessThan(lo[k] as number);
    }
  });

  it('plays only Nightmare at night', () => {
    expect(DIFFICULTY_ORDER.filter((d) => DIFFICULTY[d].night)).toEqual(['nightmare']);
  });

  it('turns unknown values into the default level', () => {
    expect(parseDifficulty('nightmare')).toBe('nightmare');
    expect(parseDifficulty('impossible')).toBe(DEFAULT_DIFFICULTY);
    expect(parseDifficulty(undefined)).toBe(DEFAULT_DIFFICULTY);
    expect(parseDifficulty(3)).toBe(DEFAULT_DIFFICULTY);
  });
});

describe('Classic difficulty', () => {
  it('defaults to Intermediate, which plays exactly like an explicit Intermediate run', () => {
    const a = createState(42);
    const b = createState(42, 1, 'classic', 'intermediate');
    expect(a.difficulty).toBe('intermediate');
    for (let i = 0; i < 300; i++) {
      step(a, EMPTY_INPUT, TICK_DT);
      step(b, EMPTY_INPUT, TICK_DT);
    }
    expect(b).toEqual(a);
  });

  it('keeps a bigger horde alive on harder levels', () => {
    /**
     * Idles a minute into a run and counts the horde.
     * @param d Difficulty level.
     */
    const horde = (d: Difficulty): number => {
      const s = quiet('classic', d);
      s.time = 60;
      s.players[0].hp = 1e6;
      run(s, 200);
      return s.zombies.length;
    };
    const counts = DIFFICULTY_ORDER.map(horde);
    for (let i = 1; i < counts.length; i++) expect(counts[i]).toBeGreaterThan(counts[i - 1]);
  });

  it('spawns tougher and faster zombies on harder levels', () => {
    for (const d of DIFFICULTY_ORDER) {
      const s = quiet('classic', d);
      s.players[0].hp = 1e6;
      // Early in the run only walkers appear, so every zombie has the walker's base stats.
      run(s, 90);
      expect(s.zombies.length).toBeGreaterThan(0);
      const dc = DIFFICULTY[d];
      for (const z of s.zombies) {
        expect(z.kind).toBe('walker');
        expect(z.hp).toBe(Math.max(1, Math.round(ENEMIES.walker.hp * dc.enemyHp)));
        expect(z.speed).toBeGreaterThanOrEqual((ENEMIES.walker.speed - ENEMIES.walker.speedVariance) * dc.enemySpeed - 1e-9);
        expect(z.speed).toBeLessThanOrEqual((ENEMIES.walker.speed + ENEMIES.walker.speedVariance) * dc.enemySpeed + 1e-9);
      }
    }
  });

  it('hits harder on harder levels', () => {
    for (const d of DIFFICULTY_ORDER) {
      const s = quiet('classic', d);
      // Right at the player's edge: close enough to bite on the first tick, and it never moves.
      addDummy(s, 0.9, 0);
      step(s, EMPTY_INPUT, TICK_DT);
      expect(s.players[0].hp).toBeCloseTo(PLAYER.maxHp - ENEMIES.walker.contactDamage * DIFFICULTY[d].enemyDamage, 6);
    }
  });

  it('brings the nastier kinds in later on Beginner and sooner on Nightmare', () => {
    /**
     * Counts the specials among the horde after a stretch of play at a fixed run time.
     * @param d Difficulty level.
     * @param time Run time to start from.
     */
    const specials = (d: Difficulty, time: number): number => {
      const s = quiet('classic', d);
      s.time = time;
      s.players[0].hp = 1e6;
      run(s, 300);
      return s.zombies.filter((z) => z.kind !== 'walker').length;
    };
    // Runners wait 24 s on Beginner (15 s x 1.6), and nothing else arrives before 40 s x 1.6.
    expect(specials('beginner', 20)).toBe(0);
    expect(specials('nightmare', 60)).toBeGreaterThan(0);
  });
});

describe('Defence difficulty', () => {
  it('scales the house, the starting money and the first break', () => {
    for (const d of DIFFICULTY_ORDER) {
      const s = quiet('defence', d);
      const dc = DIFFICULTY[d];
      expect(s.difficulty).toBe(d);
      expect(s.base?.maxHp).toBe(Math.round(DEFENCE.base.hp * dc.baseHp));
      expect(s.base?.hp).toBe(s.base?.maxHp);
      expect(s.players[0].money).toBe(Math.round(DEFENCE.startMoney * dc.money));
      expect(s.wave?.timer).toBeCloseTo(DEFENCE.waves.firstBreakSeconds * dc.breakTime, 6);
    }
  });

  it('makes waves bigger on harder levels', () => {
    const sizes = DIFFICULTY_ORDER.map((d) => waveSize(3, 1, d));
    for (let i = 1; i < sizes.length; i++) expect(sizes[i]).toBeGreaterThan(sizes[i - 1]);
    expect(waveSize(3, 1)).toBe(waveSize(3, 1, 'intermediate'));
    expect(waveSize(1, 1, 'beginner')).toBe(Math.floor(DEFENCE.waves.baseCount * DIFFICULTY.beginner.crowd));
  });

  it('shifts when each special kind first appears, but never before wave 1', () => {
    const first = DEFENCE.waves.mix.runner.firstWave;
    // The roll 0 always lands in the first band, so this asks "can a runner appear yet?".
    expect(waveKind(first, 0, 'beginner')).toBe('walker');
    expect(waveKind(first + DIFFICULTY.beginner.specialWaveShift, 0, 'beginner')).toBe('runner');
    expect(waveKind(first, 0, 'intermediate')).toBe('runner');
    expect(waveKind(first - 1, 0, 'intermediate')).toBe('walker');
    expect(waveKind(first - 1, 0, 'expert')).toBe('runner');
    // Nightmare moves the first runner wave to wave 0, which clamps to wave 1.
    expect(waveKind(1, 0, 'nightmare')).toBe('runner');
  });

  it('pays clear bonuses and kill bounties in proportion to the money factor', () => {
    expect(clearBonus(4)).toBe(clearBonus(4, 'intermediate'));
    for (const d of DIFFICULTY_ORDER) {
      expect(clearBonus(4, d)).toBe(Math.round((DEFENCE.waves.clearBonusBase + DEFENCE.waves.clearBonusPerWave * 3) * DIFFICULTY[d].money));
      const s = quiet('defence', d);
      const before = s.players[0].money;
      const dead = addDummy(s, 30, 30);
      dead.hp = 0;
      step(s, EMPTY_INPUT, TICK_DT);
      expect(s.players[0].money - before).toBe(Math.round(ENEMIES.walker.bounty * DIFFICULTY[d].money));
    }
  });

  it('chews through the house faster on harder levels', () => {
    for (const d of DIFFICULTY_ORDER) {
      const s = quiet('defence', d);
      // The player is far away, so the zombie marches on the house; it stands against the wall and bites once.
      s.players[0].x = 30;
      s.players[0].z = 30;
      addDummy(s, DEFENCE.base.radius + ENEMIES.walker.radius + 0.1, 0);
      const before = s.base!.hp;
      step(s, EMPTY_INPUT, TICK_DT);
      expect(before - s.base!.hp).toBeCloseTo(ENEMIES.walker.contactDamage * DIFFICULTY[d].enemyDamage * DEFENCE.structureDamageFactor, 6);
    }
  });
});
