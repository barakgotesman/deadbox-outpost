import { describe, expect, it } from 'vitest';
import { COMBO, TICK_DT, UNLOCKS, WEAPONS, ZOMBIE } from '../../shared/config/game';
import { createState } from '../../shared/state/createState';
import { step } from '../../shared/state/step';
import { EMPTY_INPUT, type GameState, type InputSnapshot } from '../../shared/state/types';

/**
 * Builds an input that fires along +X.
 * @param extra Overrides.
 */
function fireX(extra: Partial<InputSnapshot> = {}): InputSnapshot {
  return { ...EMPTY_INPUT, aimX: 50, aimZ: 0, fire: true, ...extra };
}

/**
 * Adds a stationary zombie.
 * @param s State to mutate.
 * @param id Zombie id.
 * @param x World x.
 * @param z World z.
 * @param hp Hit points.
 */
function addZombie(s: GameState, id: number, x: number, z: number, hp: number = ZOMBIE.hp): void {
  s.zombies.push({ id, kind: 'walker', x, z, prevX: x, prevZ: z, hp, speed: 0, attackCooldown: 0 });
}

describe('weapons', () => {
  it('locked weapons cannot be selected', () => {
    const s = createState(1);
    step(s, { ...EMPTY_INPUT, selectWeapon: 'shotgun' }, TICK_DT);
    expect(s.player.weapon).toBe('pistol');
  });

  it('reaching the combo milestone unlocks and equips the shotgun with starting ammo', () => {
    const s = createState(1);
    const milestone = UNLOCKS[0];
    // Pre-load a streak one kill short of the milestone, then score the final kill.
    s.combo.streak = COMBO.killsPerStep * (milestone.multiplier - 1);
    s.combo.timer = COMBO.window;
    s.player.dirX = 1;
    s.player.dirZ = 0;
    addZombie(s, 50, 4, 0, 1);
    step(s, fireX(), TICK_DT);
    expect(s.unlocked).toContain(milestone.weapon);
    expect(s.player.weapon).toBe(milestone.weapon);
    // Starting ammo plus the refund for the kill that unlocked it is capped by maxAmmo.
    expect(s.player.ammo.shotgun).toBeGreaterThanOrEqual(WEAPONS.shotgun.startAmmo ?? 0);
    expect(s.events.some((e) => e.type === 'unlock')).toBe(true);
  });

  it('shotgun fires a pellet spread, uses ammo and is deterministic', () => {
    /** Creates a state with the shotgun equipped and a small ammo supply. */
    const make = (): GameState => {
      const s = createState(9);
      s.unlocked.push('shotgun');
      s.player.weapon = 'shotgun';
      s.player.ammo.shotgun = 5;
      return s;
    };
    const a = make();
    const b = make();
    step(a, fireX(), TICK_DT);
    step(b, fireX(), TICK_DT);
    const shots = a.events.filter((e) => e.type === 'shot');
    expect(shots).toHaveLength(WEAPONS.shotgun.pellets);
    expect(shots.filter((e) => e.type === 'shot' && e.first)).toHaveLength(1);
    expect(a.player.ammo.shotgun).toBe(4);
    expect(JSON.stringify(a.events)).toBe(JSON.stringify(b.events));
  });

  it('shotgun damages a close zombie with several pellets', () => {
    const s = createState(2);
    s.unlocked.push('shotgun');
    s.player.weapon = 'shotgun';
    s.player.ammo.shotgun = 5;
    s.player.dirX = 1;
    s.player.dirZ = 0;
    addZombie(s, 77, 2, 0, 100);
    step(s, fireX(), TICK_DT);
    const z = s.zombies.find((q) => q.id === 77);
    expect(z).toBeDefined();
    expect(100 - (z?.hp ?? 100)).toBeGreaterThan(2);
  });

  it('an empty shotgun falls back to the pistol', () => {
    const s = createState(3);
    s.unlocked.push('shotgun');
    s.player.weapon = 'shotgun';
    s.player.ammo.shotgun = 0;
    step(s, fireX(), TICK_DT);
    expect(s.player.weapon).toBe('pistol');
  });

  it('knocks a hit zombie back along the shot', () => {
    const s = createState(4);
    s.player.dirX = 1;
    s.player.dirZ = 0;
    addZombie(s, 5, 6, 0, 50);
    step(s, fireX(), TICK_DT);
    expect(s.zombies.find((z) => z.id === 5)?.x).toBeGreaterThan(6);
  });
});
