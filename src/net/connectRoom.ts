import { openBrowserHost, type BrowserHost } from './browserHost';
import { HostClient, hostSocketUrl } from './hostClient';
import { openGuestLink, type GuestLink } from './peerGuest';

/** What {@link connectRoom} needs to know. */
export interface ConnectRoomOptions {
  /** True on a static site, where rooms live in the host's browser; false when a LAN host serves the page. */
  web: boolean;
  /** Open a room (host) or join one. */
  mode: 'host' | 'join';
  /** Cleaned display name. */
  name: string;
  /** Room code to join (ignored when hosting). */
  roomCode: string;
  /** Asked after each await: true if the screen was left in the meantime, so the new resources are released. */
  cancelled: () => boolean;
}

/** An open connection plus the resources that must be released with it. */
export interface RoomConnection {
  client: HostClient;
  /** The room running in this tab (web host only). */
  browserHost: BrowserHost | null;
  /** The link to the matchmaking service (web guest only). */
  guestLink: GuestLink | null;
}

/**
 * Opens the connection to a room. On a static site the host first opens the room in this tab and a
 * guest first reaches the matchmaking service; on a LAN host both just open a WebSocket.
 * @param o Backend, mode, name, room code and cancellation check.
 * @returns The connection, or null if the screen was left before it was ready (everything is released).
 * @throws If the matchmaking service is unreachable or no free room code could be reserved.
 */
export async function connectRoom(o: ConnectRoomOptions): Promise<RoomConnection | null> {
  if (!o.web) {
    const roomCode = o.mode === 'join' ? o.roomCode : undefined;
    return { client: new HostClient(hostSocketUrl(window.location), { name: o.name, roomCode }), browserHost: null, guestLink: null };
  }
  if (o.mode === 'host') {
    const host = await openBrowserHost();
    if (o.cancelled()) {
      host.close();
      return null;
    }
    try {
      return { client: new HostClient(() => host.connectLocal(), { name: o.name }), browserHost: host, guestLink: null };
    } catch (e) {
      host.close();
      throw e;
    }
  }
  const link = await openGuestLink();
  if (o.cancelled()) {
    link.destroy();
    return null;
  }
  try {
    return { client: new HostClient(() => link.connect(o.roomCode), { name: o.name, roomCode: o.roomCode }), browserHost: null, guestLink: link };
  } catch (e) {
    link.destroy();
    throw e;
  }
}
