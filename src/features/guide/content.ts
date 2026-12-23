import type { StructureKind } from '../../../shared/config/defence';
import type { EnemyKind, WeaponId } from '../../../shared/config/game';

/** Written guidance for one weapon. Numbers (damage, range, unlocks...) come from the game config, not from here. */
export interface WeaponGuide {
  /** One-line role of the gun. */
  tagline: string;
  /** How it plays and when to reach for it. */
  tips: string;
}

/** Written guidance for one enemy kind. Numbers come from the game config. */
export interface EnemyGuide {
  /** One-line role of the enemy. */
  tagline: string;
  /** What it does and how to beat it. */
  tips: string;
}

/** Guide text per weapon. */
export const WEAPON_GUIDE: Readonly<Record<WeaponId, WeaponGuide>> = {
  pistol: {
    tagline: 'Reliable and never runs dry.',
    tips: 'Accurate and unlimited, so it is perfect for picking off stragglers and keeping a combo alive when everything else is empty. A gun that runs out of ammo drops you back to the pistol automatically.',
  },
  shotgun: {
    tagline: 'A wall of pellets for crowds up close.',
    tips: 'Fires a cone of pellets that shoves enemies back. Devastating at close range, weak far away. Let a group close in, then blast. Shots stop at trees and rocks, so use cover to funnel them.',
  },
  smg: {
    tagline: 'Fast, steady and light on its feet.',
    tips: 'A stream of accurate shots that keeps you moving at nearly full speed. A great all-rounder for sprinters and for stretching a streak between bigger guns.',
  },
  minigun: {
    tagline: 'Hold the trigger and erase the horde.',
    tips: 'The highest rate of fire by far, with a huge ammo reserve, but it is heavy and slows you down. Plant yourself with a clear lane, and watch the ammo counter: kills refund plenty, missing does not.',
  },
};

/** Guide text per enemy. */
export const ENEMY_GUIDE: Readonly<Record<EnemyKind, EnemyGuide>> = {
  walker: {
    tagline: 'The horde. Slow, numerous, relentless.',
    tips: 'Harmless one at a time, deadly in a crowd. Keep moving, shoot while backing away, and never let them pin you against a rock or tree.',
  },
  runner: {
    tagline: 'Fast and fragile.',
    tips: 'Closes the gap quickly but drops after a couple of hits. Prioritise them before they reach you; a spread weapon is great when several come at once.',
  },
  heavy: {
    tagline: 'A slow wall of crates with a heavy swing.',
    tips: 'Soaks up a lot of damage, barely flinches from knockback and hits hard. Do not stand and trade: keep your distance and circle, or lure it next to an explosive barrel.',
  },
  flicker: {
    tagline: 'Blinks through the air to ambush you.',
    tips: 'Stands still and strobes just before it vanishes, then reappears close by. When you see the strobe, get ready to turn and shoot where it lands.',
  },
  lobber: {
    tagline: 'Stays back and throws acid.',
    tips: 'Keeps its distance and winds up before each throw. The projectile is slow, so sidestep it, then rush the lobber or flank it. It is weak up close.',
  },
};

/** Guide text per buildable structure, plus the base. Numbers come from the game config. */
export const STRUCTURE_GUIDE: Readonly<Record<StructureKind | 'base', EnemyGuide>> = {
  barricade: {
    tagline: 'Cheap cover that slows the horde.',
    tips: 'A low sandbag barricade. Enemies cannot walk through it, so they stop to chew on it while your turrets shoot them. It is low on purpose: you and your turrets fire right over the top. Lay a row to make a line.',
  },
  mgTurret: {
    tagline: 'A steady stream of bullets.',
    tips: 'Picks the nearest enemy in range and fires fast, but it overheats: after a burst it goes quiet and steams while it cools. Build a few so one always covers for another. Kills pay you money.',
  },
  rocketTurret: {
    tagline: 'Slow, heavy and good against crowds.',
    tips: 'Launches rockets that explode on a group, great against packed hordes and big enemies. It only has a few rockets before it must reload, so back it up with machine guns.',
  },
  spikes: {
    tagline: 'A floor trap that hurts and slows.',
    tips: 'Enemies walk straight over it and take damage every second they stand on it, and they crawl while they do. Lay plates in a line across their path to funnel and wear down a crowd. The plates wear out as they work, and you can repair or replace them. Kills pay you money.',
  },
  mine: {
    tagline: 'One big bang under the first enemy.',
    tips: 'Arms about a second after you place it, then goes off under the first enemy that comes near and hurts everything around it. It is used up when it explodes, so place a line of them where a crowd bunches up. Your own team is never hurt. Kills pay you money.',
  },
  base: {
    tagline: 'Your outpost.',
    tips: 'Zombies march on it from every side and attack anything in their way. Keep them off it with barricades and turrets. It cannot be repaired, so every hit counts; it only recovers a little between waves.',
  },
};
