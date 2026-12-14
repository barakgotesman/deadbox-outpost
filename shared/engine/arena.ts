import { MAP } from '../config/game';
import { generateMap } from './mapgen';

/** The generated arena, computed once at load (pure and deterministic). */
export const ARENA = generateMap(MAP.seed);

/** Collision obstacles of the arena: the scattered trees and rocks plus the rock outcrops along its edge. */
export const OBSTACLES = [...ARENA.obstacles, ...ARENA.outcrops];
