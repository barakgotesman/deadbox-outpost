/** Quick pings: a short-lived marker one player drops for their teammates. */

/** The kinds of ping, in the order the wheel lists them (clockwise from the top). */
export const PING_KINDS = ['here', 'danger', 'help'] as const;
export type PingKind = (typeof PING_KINDS)[number];

/** Ping rules and look. */
export const PING = {
  /** Seconds before the same player can ping again (also the host's spam limit). */
  cooldownSec: 0.8,
  /** Seconds a ping stays up, and how many of them it spends fading out. */
  lifeSec: 6,
  fadeSec: 1,
  /** Desktop: seconds the key is held before the type wheel opens (a quicker tap sends "here"). */
  holdSec: 0.25,
  /** Wheel: the pointer must move this far (px) from the centre to choose a type. */
  wheelDeadzone: 28,
  /** Touch: seconds the "tap where" mode waits before it cancels itself. */
  armedSec: 4,
  /** Phone vibration (ms) when a teammate pings. */
  vibrateMs: 40,
} as const;

/** Label shown for each kind (wheel, touch buttons). */
export const PING_LABEL: Readonly<Record<PingKind, string>> = {
  here: 'Look here',
  danger: 'Danger',
  help: 'Help',
};
