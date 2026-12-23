import { RECORDS } from '../../../shared/config/records';
import type { RunRecord } from '../../../shared/engine/records';
import type { HudSnapshot } from '../../game/session/types';

/**
 * Turns the final snapshot of a local run into a high-score entry.
 * @param snap Snapshot of the finished run.
 * @param name Display name of the player (empty falls back to "Player").
 * @param now Current time in ms since the epoch.
 * @returns The run, ready for a board.
 */
export function runFromSnapshot(snap: HudSnapshot, name: string, now: number): RunRecord {
  return {
    name: name.trim().slice(0, RECORDS.nameMaxLength) || 'Player',
    score: snap.score,
    kills: snap.kills,
    seconds: Math.floor(snap.seconds),
    wave: snap.defence ? snap.defence.wave : null,
    date: now,
  };
}

/**
 * Formats a duration as m:ss.
 * @param seconds Whole or fractional seconds.
 * @returns For example `3:07`.
 */
export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/**
 * The headline for a finished run's place on its board.
 * @param rank 1-based place, or null when it did not make the board.
 * @param recorded False when the run was not eligible (scored nothing).
 * @returns Text for the banner, or null when there is nothing worth saying.
 */
export function rankHeadline(rank: number | null, recorded: boolean): string | null {
  if (!recorded) return null;
  if (rank === null) return 'Not in the top 10';
  return rank === 1 ? 'New best!' : `Rank #${rank}`;
}
