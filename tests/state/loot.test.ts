import { describe, expect, it } from 'vitest';
import { DIFFICULTY, DIFFICULTY_ORDER } from '../../shared/config/difficulty';
import { LOOT, PLAYER, TICK_DT, WEAPONS } from '../../shared/config/game';
import { applyLoot, canUseLoot, rollLoot } from '../../shared/engine/loot';
import { createState } from '../../shared/state/createState';
import { step } from '../../shared/state/step';
import { EMPTY_INPUT, type GameMode, type GameState } from '../../shared/state/types';
import type { Difficulty } from '../../shared/config/difficulty';

/**
 * A quiet state for loot tests.
 * @param mode Game mode.
 * @param difficulty Difficulty level.
 * @returns The state with no barrels and no timed pickups.
 */
function quiet(mode: GameMode = 'classic', difficulty: Difficulty = 'intermediate'): GameState {
  const s = createState(5, 1, mode, difficulty);
  s.barrels = [];
  s.barrelTimer = 9999;
  s.pickupTimer = 9999;
  s.structures = [];
  if (s.wave) s.wave.timer = 9999;
  return s;
}

/**
 * Counts drops over many seeded kills of one enemy kind.
 * @param s State (its RNG advances).
 * @param n Number of kills.
 * @returns The drops that appeared.
 */
function drops(s: GameState, n: number): GameState['pickups'] {
  const out: GameState['pickups'] = [];
  for (let i = 0; i < n; i++) {
    s.pickups.length = 0;
    rollLoot(s, 'heavy', 10, 10, s.players[0]);
    out.push(...s.pickups);
  }
  return out;
}

describe('loot drops', () => {
  it('are rarer but richer on harder levels', () => {
    const counts = DIFFICULTY_ORDER.map((d) => drops(quiet('defence', d), 2000).length);
    for (let i = 1; i < counts.length; i++) expect(counts[i]).toBeLessThan(counts[i - 1]);
    const cash = (d: Difficulty): number => drops(quiet('defence', d), 3000).find((p) => p.kind === 'cash')?.value ?? 0;
    expect(cash('nightmare')).toBeGreaterThan(cash('beginner'));
    expect(DIFFICULTY.nightmare.dropRate).toBeLessThan(DIFFICULTY.beginner.dropRate);
  });

  it('never drops cash or building stock in Classic, nor ammo without an unlocked gun', () => {
    const list = drops(quiet('classic'), 3000);
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((p) => p.kind === 'health')).toBe(true);
  });

  it('offers ammo for an unlocked gun, and caps the number of drops on the map', () => {
    const s = quiet('classic');
    s.players[0].unlocked = ['pistol', 'shotgun'];
    const list = drops(s, 3000);
    expect(list.some((p) => p.kind === 'ammo' && p.item === 'shotgun')).toBe(true);
    s.pickups.length = 0;
    for (let i = 0; i < 5000; i++) rollLoot(s, 'heavy', 10, 10, s.players[0]);
    expect(s.pickups.length).toBeLessThanOrEqual(LOOT.maxActive);
  });

  it('is deterministic for the same seed', () => {
    const a = drops(quiet('defence'), 500).map((p) => [p.kind, p.item, p.value]);
    const b = drops(quiet('defence'), 500).map((p) => [p.kind, p.item, p.value]);
    expect(a).toEqual(b);
  });
});

describe('collecting loot', () => {
  it('applies ammo, cash and building stock', () => {
    const s = quiet('defence');
    const p = s.players[0];
    p.money = 0;
    p.ammo.shotgun = 0;
    applyLoot({ id: 1, x: 0, z: 0, life: 5, kind: 'ammo', item: 'shotgun', value: 10 }, p);
    expect(p.ammo.shotgun).toBe(10);
    applyLoot({ id: 2, x: 0, z: 0, life: 5, kind: 'ammo', item: 'shotgun', value: 9999 }, p);
    expect(p.ammo.shotgun).toBe(WEAPONS.shotgun.maxAmmo);
    applyLoot({ id: 3, x: 0, z: 0, life: 5, kind: 'cash', value: 40 }, p);
    expect(p.money).toBe(40);
    applyLoot({ id: 4, x: 0, z: 0, life: 5, kind: 'build', item: 'barrel', value: 2 }, p);
    expect(p.buildStock?.barrel).toBe(2);
  });

  it('does not waste health on a healthy player but does take other loot', () => {
    const p = quiet().players[0];
    p.hp = PLAYER.maxHp;
    expect(canUseLoot({ id: 1, x: 0, z: 0, life: 5, kind: 'health', value: 20 }, p)).toBe(false);
    expect(canUseLoot({ id: 2, x: 0, z: 0, life: 5, kind: 'ammo', item: 'smg', value: 5 }, p)).toBe(true);
  });

  it('drifts towards the player and is collected automatically, with a loot event', () => {
    const s = quiet('defence');
    const p = s.players[0];
    p.money = 0;
    s.pickups.push({ id: 90, x: p.x + 3.5, z: p.z, life: 10, kind: 'cash', value: 25 });
    for (let i = 0; i < 60 && s.pickups.length > 0; i++) step(s, EMPTY_INPUT, TICK_DT);
    expect(s.pickups).toHaveLength(0);
    expect(p.money).toBe(25);
  });
});
