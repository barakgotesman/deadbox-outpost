/** High-score board tuning. */

/** How many runs each board (one per mode and difficulty) keeps. */
export const RECORDS = {
  /** Entries kept per board; a run below the last place is dropped. */
  maxEntries: 10,
  /** Longest name stored with an entry (matches the LAN display name limit). */
  nameMaxLength: 16,
} as const;
