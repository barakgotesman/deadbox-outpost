import { MAP } from '../config/game';
import { generateMap } from './mapgen';

/** The generated arena, computed once at load (pure and deterministic). */
export const ARENA = generateMap(MAP.seed);

/** Collision obstacles of the arena. */
export const OBSTACLES = ARENA.obstacles;
