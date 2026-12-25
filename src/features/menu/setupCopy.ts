/** How the player wants to play: alone, hosting a room for friends, joining a friend's room by code, or picking one from the room list. */
export type PlayKind = 'solo' | 'host' | 'join' | 'browse';

/** A tab of the game options step: where to host (host only), the mode, and the difficulty. */
export type OptionsTab = 'room' | 'mode' | 'difficulty';

/**
 * The tabs of the options step for a way of playing.
 * @param kind Solo or host.
 * @returns Host: Room, Mode, Difficulty. Solo: Mode, Difficulty.
 */
export function optionsTabs(kind: PlayKind): OptionsTab[] {
  return kind === 'host' ? ['room', 'mode', 'difficulty'] : ['mode', 'difficulty'];
}

/**
 * Hosting asks the player to look at every tab before creating the room, so nobody opens a room with a
 * mode or difficulty they never saw. Solo play can start at once.
 * @param kind Solo or host.
 * @param seen Tabs the player has opened.
 * @returns The tabs still to look at (empty when the room can be created).
 */
export function unseenTabs(kind: PlayKind, seen: ReadonlySet<OptionsTab>): OptionsTab[] {
  if (kind !== 'host') return [];
  return optionsTabs(kind).filter((t) => !seen.has(t));
}

/** Tab names as written in the footer hint. */
const TAB_NAME: Readonly<Record<OptionsTab, string>> = { room: 'Room', mode: 'Mode', difficulty: 'Difficulty' };

/**
 * The footer hint while some tabs are still unseen.
 * @param unseen Tabs still to look at.
 * @returns For example `Check Mode and Difficulty to continue.`
 */
export function unseenHint(unseen: readonly OptionsTab[]): string {
  const names = unseen.map((t) => TAB_NAME[t]);
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : (names[0] ?? '');
  return `Check ${list} to continue.`;
}


/** One way of playing as shown on the first step: its name and what choosing it does. */
export interface WayToPlay {
  id: PlayKind;
  title: string;
  /** One sentence on what choosing it does. */
  text: string;
}

/** The ways to play, in the order they are shown. */
export const WAYS_TO_PLAY: readonly WayToPlay[] = [
  { id: 'solo', title: 'Play alone', text: 'Just you against the horde.' },
  { id: 'host', title: 'Host a game', text: 'Open a room for friends, online or on your Wi-Fi. You get a 4-letter code to share.' },
  { id: 'join', title: 'Join a game', text: 'A friend gave you a 4-letter code? Type it in.' },
  { id: 'browse', title: 'Browse rooms', text: 'See the open games, their ping, and jump in.' },
];

/**
 * Title of the second step, so the player always knows which way they chose.
 * @param kind The chosen way of playing (never `join` or `browse`, which have no second step).
 * @returns Dialog title.
 */
export function optionsTitle(kind: PlayKind): string {
  return kind === 'host' ? 'Host a game' : 'Play alone';
}

/**
 * Text on the button that starts the chosen game.
 * @param kind The chosen way of playing.
 * @returns Button label.
 */
export function startLabel(kind: PlayKind): string {
  return kind === 'host' ? 'Create room' : 'Play';
}
