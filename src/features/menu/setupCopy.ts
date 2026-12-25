/** How the player wants to play: alone, hosting a room for friends, joining a friend's room by code, or picking one from the room list. */
export type PlayKind = 'solo' | 'host' | 'join' | 'browse';

/**
 * Where online rooms live for this page: `lan` (a LAN host serves it), `cloud` (the game server),
 * `web` (the host's browser tab), or null while still checking.
 */
export type RoomPlace = 'lan' | 'cloud' | 'web' | null;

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
  { id: 'host', title: 'Host a game', text: 'Start a game for friends. You get a 4-letter code to share.' },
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

/**
 * The line under the second step explaining what happens next.
 * @param kind The chosen way of playing.
 * @param place Where rooms live for this page, or null while unknown.
 * @param replacesSave True when a new solo game replaces a saved run.
 * @returns Help text.
 */
export function nextStepHint(kind: PlayKind, place: RoomPlace, replacesSave: boolean): string {
  if (kind === 'host') {
    if (place === 'lan') return 'You get a 4-letter code. Friends on your Wi-Fi open this computer’s address, press "Join a game" and type it.';
    if (place === 'cloud') return 'Your room runs on the game server. Friends open this site and type your 4-letter code, or find it in Browse rooms.';
    return 'You get a 4-letter code. Friends open this site, press "Join a game" and type it. Keep this tab open.';
  }
  return replacesSave ? 'Starting a new game replaces your saved run.' : 'Pick a mode and how hard it should be.';
}
