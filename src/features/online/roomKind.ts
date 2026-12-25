/** Where a room runs, as the player should understand it. */
export type RoomKind = 'lan' | 'cloud' | 'p2p';

/** How a room type is shown: a short badge, a title and one sentence on what it means for the players. */
export interface RoomKindInfo {
  /** Short badge text, for example `CLOUD`. */
  badge: string;
  /** Name of the room type, for example `Cloud room`. */
  title: string;
  /** What it means: who can join and what the host must do. */
  detail: string;
}

/** Copy for each room type. */
const INFO: Readonly<Record<RoomKind, RoomKindInfo>> = {
  lan: {
    badge: 'LAN',
    title: 'LAN room',
    detail: 'Runs on the host computer on this network. Only players on the same Wi-Fi can join.',
  },
  cloud: {
    badge: 'Cloud',
    title: 'Cloud room',
    detail: 'Runs on the game server in Europe. Friends can join from anywhere with the code, and nobody has to keep a tab open for the others.',
  },
  p2p: {
    badge: 'P2P',
    title: 'Peer-to-peer room',
    detail: 'Runs in the host’s browser tab. The host must keep the tab open, and some networks block the connection.',
  },
};

/**
 * Maps the page's backend to the room type shown to players.
 * @param backend Where rooms live for this page (`checking` while unknown).
 * @returns The room type, or null while still checking.
 */
export function roomKindOf(backend: 'checking' | 'lan' | 'cloud' | 'web'): RoomKind | null {
  if (backend === 'checking') return null;
  return backend === 'web' ? 'p2p' : backend;
}

/** One choice on the "Where to host" step. */
export interface HostOption {
  kind: RoomKind;
  /** False when this page cannot host that kind of room right now. */
  available: boolean;
  /** Why it is not available (shown on the disabled card), or null. */
  reason: string | null;
}

/**
 * The two ways to host, as offered when the player chooses Host a game. Cloud becomes peer-to-peer when
 * the game server is missing or down (rooms then run in the host's tab). LAN needs the LAN host app,
 * which a web page cannot start, so it is only available on a page that a LAN host serves.
 * @param lan LAN host serving this page (null while unknown).
 * @param cloud Game server up (null while unknown).
 * @returns The cloud (or peer-to-peer) option, then the LAN option.
 */
export function hostOptions(lan: boolean | null, cloud: boolean | null): HostOption[] {
  const online: HostOption = cloud === false ? { kind: 'p2p', available: true, reason: null } : { kind: 'cloud', available: cloud === true, reason: cloud === null ? 'Checking the game server...' : null };
  const local: HostOption =
    lan === true
      ? { kind: 'lan', available: true, reason: null }
      : {
          kind: 'lan',
          available: false,
          reason: lan === null ? 'Looking for a LAN host...' : 'Needs the LAN host app: run "Host LAN game.bat" (or npm run host) on one computer, then open the address it prints.',
        };
  return [online, local];
}

/**
 * The option to preselect: the first available one.
 * @param options The host options.
 * @returns Its room type, or null when none is available yet.
 */
export function defaultHostKind(options: readonly HostOption[]): RoomKind | null {
  return options.find((o) => o.available)?.kind ?? null;
}

/**
 * Turns a chosen room type back into the backend that runs it.
 * @param kind The room type.
 * @returns The backend name used by the connection code.
 */
export function backendOfKind(kind: RoomKind): 'lan' | 'cloud' | 'web' {
  return kind === 'p2p' ? 'web' : kind;
}

/**
 * The badge, title and explanation for a room type.
 * @param kind The room type.
 * @returns Its copy.
 */
export function roomKindInfo(kind: RoomKind): RoomKindInfo {
  return INFO[kind];
}
