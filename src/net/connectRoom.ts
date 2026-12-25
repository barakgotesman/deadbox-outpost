import { openBrowserHost, type BrowserHost } from './browserHost';
import { cloudServerBase, cloudSocketUrl, createCloudRoom } from './cloudRooms';
import { HostClient, hostSocketUrl } from './hostClient';
import { openGuestLink, type GuestLink } from './peerGuest';

/** What {@link connectRoom} needs to know. */
export interface ConnectRoomOptions {
  /**
   * Where the room lives: `lan` (the host that served this page), `cloud` (the configured room server)
   * or `web` (a host's browser tab, reached over WebRTC).
   */
  backend: 'lan' | 'cloud' | 'web';
  /** Cloud rooms only: false opens a private room, hidden from Browse rooms. */
  listed: boolean;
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
 * Opens the connection to a room. On a LAN host both players just open a WebSocket. On the cloud server
 * the host first asks it for a new room, then both connect to that room's socket. On a plain static
 * site the host first opens the room in this tab and a guest first reaches the matchmaking service.
 * @param o Backend, mode, name, room code and cancellation check.
 * @returns The connection, or null if the screen was left before it was ready (everything is released).
 * @throws With a sentence for the player if the room server or matchmaking service refuses or is unreachable.
 */
export async function connectRoom(o: ConnectRoomOptions): Promise<RoomConnection | null> {
  if (o.backend === 'cloud') {
    const base = cloudServerBase();
    if (!base) throw new Error('No game server is configured.');
    const code = o.mode === 'host' ? await createCloudRoom(base, o.listed) : o.roomCode.toUpperCase();
    if (o.cancelled()) return null;
    // The socket address names the room, so HostClient's reconnect-with-token reaches the same room.
    const url = cloudSocketUrl(base, code);
    return { client: new HostClient(url, { name: o.name, roomCode: code }), browserHost: null, guestLink: null };
  }
  if (o.backend === 'lan') {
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
