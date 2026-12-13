import { z } from 'zod';
import { NET } from '../../shared/config/net';

/** localStorage key of the player's profile. Bump `PROFILE_VERSION` when the shape changes. */
const PROFILE_KEY = 'deadbox-outpost.profile';
const PROFILE_VERSION = 1;

const profileSchema = z.object({
  version: z.literal(PROFILE_VERSION),
  name: z.string().max(NET.nameMaxLength * 4),
});

/**
 * Loads the display name used in LAN rooms. Missing, corrupt or unreadable data gives an empty name.
 * @returns The saved name, or an empty string.
 */
export function loadPlayerName(): string {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return '';
    const parsed = profileSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data.name : '';
  } catch (e) {
    console.warn('Could not read the profile', e);
    return '';
  }
}

/**
 * Remembers the display name for next time. Failures (private mode, quota) are logged, not thrown.
 * @param name Name to keep (trimmed and cut to the allowed length).
 */
export function savePlayerName(name: string): void {
  try {
    const clean = name.trim().slice(0, NET.nameMaxLength);
    localStorage.setItem(PROFILE_KEY, JSON.stringify({ version: PROFILE_VERSION, name: clean }));
  } catch (e) {
    console.warn('Could not save the profile', e);
  }
}
