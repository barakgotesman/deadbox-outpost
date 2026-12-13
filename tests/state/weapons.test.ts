import { describe, expect, it } from 'vitest';
import { COMBO, PLAYER, TICK_DT, UNLOCKS, WEAPONS, WEAPON_ORDER, ZOMBIE } from '../../shared/config/game';
import { createState } from '../../shared/state/createState';
import { step, weightFactor } from '../../shared/state/step';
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
  s.zombies.push({ id, kind: 'walker', x, z, prevX: x, prevZ: z, hp, speed: 0, attackCooldown: 0, blinkTimer: 0, telegraph: 0, shootTimer: 0, lastHitBy: 0 });
}

describe('weapons', () => {
  it('locked weapons cannot be selected', () => {
    const s = createState(1);
    step(s, { ...EMPTY_INPUT, selectWeapon: 'shotgun' }, TICK_DT);
    expect(s.players[0].weapon).toBe('pistol');
  });

  it('reaching the combo milestone unlocks and equips the shotgun with starting ammo', () => {
    const s = createState(1);
    const milestone = UNLOCKS[0];
    // Pre-load a streak one kill short of the milestone, then score the final kill.
    s.players[0].combo.streak = COMBO.killsPerStep * (milestone.multiplier - 1);
    s.players[0].combo.timer = COMBO.window;
    s.players[0].dirX = 1;
    s.players[0].dirZ = 0;
    addZombie(s, 50, 4, 0, 1);
    step(s, fireX(), TICK_DT);
    expect(s.players[0].unlocked).toContain(milestone.weapon);
    expect(s.players[0].weapon).toBe(milestone.weapon);
    // Starting ammo plus the refund for the kill that unlocked it is capped by maxAmmo.
    expect(s.players[0].ammo.shotgun).toBeGreaterThanOrEqual(WEAPONS.shotgun.startAmmo ?? 0);
    expect(s.events.some((e) => e.type === 'unlock')).toBe(true);
  });

  it('shotgun fires a pellet spread, uses ammo and is deterministic', () => {
    /** Creates a state with the shotgun equipped and a small ammo supply. */
    const make = (): GameState => {
      const s = createState(9);
      s.players[0].unlocked.push('shotgun');
      s.players[0].weapon = 'shotgun';
      s.players[0].ammo.shotgun = 5;
      return s;
    };
    const a = make();
    const b = make();
    step(a, fireX(), TICK_DT);
    step(b, fireX(), TICK_DT);
    const shots = a.events.filter((e) => e.type === 'shot');
    expect(shots).toHaveLength(WEAPONS.shotgun.pellets);
    expect(shots.filter((e) => e.type === 'shot' && e.first)).toHaveLength(1);
    expect(a.players[0].ammo.shotgun).toBe(4);
    expect(JSON.stringify(a.events)).toBe(JSON.stringify(b.events));
  });

  it('shotgun damages a close zombie with several pellets', () => {
    const s = createState(2);
    s.players[0].unlocked.push('shotgun');
    s.players[0].weapon = 'shotgun';
    s.players[0].ammo.shotgun = 5;
    s.players[0].dirX = 1;
    s.players[0].dirZ = 0;
    addZombie(s, 77, 2, 0, 100);
    step(s, fireX(), TICK_DT);
    const z = s.zombies.find((q) => q.id === 77);
    expect(z).toBeDefined();
    expect(100 - (z?.hp ?? 100)).toBeGreaterThan(2);
  });

  it('an empty shotgun falls back to the pistol', () => {
    const s = createState(3);
    s.players[0].unlocked.push('shotgun');
    s.players[0].weapon = 'shotgun';
    s.players[0].ammo.shotgun = 0;
    step(s, fireX(), TICK_DT);
    expect(s.players[0].weapon).toBe('pistol');
  });

  it('knocks a hit zombie back along the shot', () => {
    const s = createState(4);
    s.players[0].dirX = 1;
    s.players[0].dirZ = 0;
    addZombie(s, 5, 6, 0, 50);
    step(s, fireX(), TICK_DT);
    expect(s.zombies.find((z) => z.id === 5)?.x).toBeGreaterThan(6);
  });
});

describe('muzzle and new guns', () => {
  it('shots start at the barrel tip, offset to the gun side', () => {
    const s = createState(1);
    s.players[0].dirX = 1;
    s.players[0].dirZ = 0;
    step(s, fireX(), TICK_DT);
    const shot = s.events.find((e) => e.type === 'shot');
    expect(shot?.type === 'shot' ? shot.fromX : NaN).toBeCloseTo(WEAPONS.pistol.muzzle.forward);
    // Facing +X, the character's right hand is toward -Z.
    expect(shot?.type === 'shot' ? shot.fromZ : NaN).toBeCloseTo(-WEAPONS.pistol.muzzle.side);
  });

  it('bullets converge on the aim point from the muzzle, so a point-blank target is hit', () => {
    const s = createState(2);
    s.players[0].dirX = 1;
    s.players[0].dirZ = 0;
    addZombie(s, 3, 1.6, 0, 50);
    step(s, { ...EMPTY_INPUT, aimX: 1.6, aimZ: 0, fire: true }, TICK_DT);
    expect(s.zombies.find((z) => z.id === 3)?.hp).toBeLessThan(50);
  });

  it('single-bullet guns apply spread deterministically', () => {
    /** Creates a state with the SMG equipped and plenty of ammo. */
    const make = (): GameState => {
      const s = createState(11);
      s.players[0].unlocked.push('smg');
      s.players[0].weapon = 'smg';
      s.players[0].ammo.smg = 50;
      return s;
    };
    const a = make();
    const b = make();
    const angles: number[] = [];
    for (let i = 0; i < 20; i++) {
      for (const s of [a, b]) {
        s.players[0].fireCooldown = 0;
        step(s, fireX(), TICK_DT);
      }
      const ev = a.events.filter((e) => e.type === 'shot').pop();
      if (ev?.type === 'shot') angles.push(Math.atan2(ev.toZ - ev.fromZ, ev.toX - ev.fromX));
    }
    expect(JSON.stringify(a.events)).toBe(JSON.stringify(b.events));
    expect(new Set(angles.map((v) => v.toFixed(4))).size).toBeGreaterThan(5);
  });

  it('fires faster with the smg and minigun than the pistol, and uses ammo', () => {
    expect(WEAPONS.smg.fireInterval).toBeLessThan(WEAPONS.pistol.fireInterval);
    expect(WEAPONS.minigun.fireInterval).toBeLessThan(WEAPONS.smg.fireInterval);
    const s = createState(5);
    s.players[0].unlocked.push('minigun');
    s.players[0].weapon = 'minigun';
    s.players[0].ammo.minigun = 10;
    step(s, fireX(), TICK_DT);
    expect(s.players[0].ammo.minigun).toBe(9);
  });

  it('unlock milestones rise with weapon power', () => {
    const order = UNLOCKS.map((u) => u.weapon);
    expect(order).toEqual(['shotgun', 'smg', 'minigun']);
    const mult = UNLOCKS.map((u) => u.multiplier);
    expect([...mult].sort((x, y) => x - y)).toEqual(mult);
  });

  it('every weapon has a muzzle in front of the player and a slot', () => {
    for (const id of WEAPON_ORDER) {
      expect(WEAPONS[id].muzzle.forward).toBeGreaterThan(0.4);
      expect(WEAPONS[id].muzzle.height).toBeGreaterThan(0.5);
    }
  });
});

describe('recoil push and weight', () => {
  /**
   * Equips a weapon with ammo and aims +X.
   * @param s State to mutate.
   * @param id Weapon to hold.
   */
  function equip(s: GameState, id: 'pistol' | 'shotgun' | 'smg' | 'minigun'): void {
    if (!s.players[0].unlocked.includes(id)) s.players[0].unlocked.push(id);
    s.players[0].weapon = id;
    s.players[0].ammo[id] = 100;
    s.players[0].dirX = 1;
    s.players[0].dirZ = 0;
  }

  /**
   * Fires once, then lets the recoil play out and returns how far the player slid along X.
   * @param id Weapon to fire.
   */
  function slideAfterShot(id: 'pistol' | 'shotgun' | 'smg' | 'minigun'): number {
    const s = createState(1);
    equip(s, id);
    step(s, fireX(), TICK_DT);
    for (let i = 0; i < 90; i++) step(s, { ...EMPTY_INPUT, aimX: 50, aimZ: 0 }, TICK_DT);
    return s.players[0].x;
  }

  it('firing shoves the player backward, further for heavier-recoil guns', () => {
    const pistol = slideAfterShot('pistol');
    const shotgun = slideAfterShot('shotgun');
    expect(pistol).toBeLessThan(0);
    expect(shotgun).toBeLessThan(pistol);
    // The total slide matches the configured push distance (within the first-tick step).
    expect(-shotgun).toBeCloseTo(WEAPONS.shotgun.recoilPush, 1);
  });

  it('recoil fades out instead of drifting forever', () => {
    const s = createState(2);
    equip(s, 'shotgun');
    step(s, fireX(), TICK_DT);
    for (let i = 0; i < 120; i++) step(s, { ...EMPTY_INPUT, aimX: 50, aimZ: 0 }, TICK_DT);
    expect(Math.hypot(s.players[0].kickX, s.players[0].kickZ)).toBeLessThan(1e-3);
  });

  it('recoil cannot push the player through the arena wall', () => {
    const s = createState(3);
    equip(s, 'shotgun');
    s.players[0].x = -39.5;
    for (let i = 0; i < 30; i++) {
      s.players[0].fireCooldown = 0;
      step(s, fireX(), TICK_DT);
    }
    expect(s.players[0].x).toBeGreaterThanOrEqual(-40 + PLAYER.radius - 1e-9);
  });

  it('heavier guns slow walking, with a floor', () => {
    expect(weightFactor('pistol')).toBeGreaterThan(weightFactor('shotgun'));
    expect(weightFactor('shotgun')).toBeGreaterThan(weightFactor('minigun'));
    for (const id of WEAPON_ORDER) {
      expect(weightFactor(id)).toBeGreaterThanOrEqual(PLAYER.minSpeedFactor);
      expect(weightFactor(id)).toBeLessThanOrEqual(1);
    }
    /**
     * Distance walked in one second holding a weapon.
     * @param id Weapon to hold.
     */
    const run = (id: 'pistol' | 'minigun'): number => {
      const s = createState(4);
      equip(s, id);
      step(s, { ...EMPTY_INPUT, moveZ: 1, aimX: 0, aimZ: 50 }, 1);
      return s.players[0].z;
    };
    expect(run('minigun')).toBeLessThan(run('pistol'));
  });
});
