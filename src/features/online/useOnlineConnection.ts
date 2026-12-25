import { useEffect, useRef, useState } from 'react';
import { NET } from '../../../shared/config/net';
import type { LobbyMessage } from '../../../shared/protocol/messages';
import { useRoomBackend, type Backend } from '../../hooks/useRoomBackend';
import { cloudServerBase } from '../../net/cloudRooms';
import { connectRoom, type RoomConnection } from '../../net/connectRoom';
import type { HostClient } from '../../net/hostClient';
import { loadPlayerName, savePlayerName } from '../../storage/profile';
import { backendOfKind, type RoomKind } from './roomKind';
import { blocker, codeFromLink, describeClose, serverFromLink } from './roomRules';
import type { EndInfo, OnlineMode, Stage } from './types';

/** Milliseconds between room-status checks while the form is open. */
const STATUS_POLL_MS = 2000;
/** Milliseconds between latency readings shown in the lobby. */
const LATENCY_POLL_MS = 1000;

/** Resources that must be released with the connection. */
type Resources = Pick<RoomConnection, 'browserHost' | 'guestLink'>;

/**
 * Closes the room running in this tab and the link to the matchmaking service, if there are any.
 * @param r The resources to release.
 */
function releaseResources(r: Resources): void {
  r.browserHost?.close();
  r.guestLink?.destroy();
}

/** What the screens need from the online flow. */
export interface OnlineConnection {
  stage: Stage;
  /** Form fields. */
  name: string;
  setName: (name: string) => void;
  roomCode: string;
  setRoomCode: (code: string) => void;
  /** Latest problem to show on the form or the "ended" screen. */
  message: string | null;
  /** Why the chosen action is not possible on a LAN host right now, or null. */
  blockedBy: string | null;
  /** True while a join is missing its room code. */
  needsCode: boolean;
  /** Where the room lives; a `via=server` link forces the game server. */
  backend: Backend;
  /** Game server rooms only: false opens a private room, hidden from Browse rooms. */
  listed: boolean;
  setListed: (listed: boolean) => void;
  /** Join only, on a page with both a LAN host and the game server: which one the code is for. Null otherwise. */
  joinKind: 'lan' | 'cloud' | null;
  setJoinKind: (kind: 'lan' | 'cloud') => void;
  info: ReturnType<typeof useRoomBackend>['info'];
  lobby: LobbyMessage | null;
  /** This player's id and host flag, once the host welcomed them. */
  me: { playerId: number; isHost: boolean } | null;
  /** The live connection, or null. */
  client: HostClient | null;
  /** Round-trip time to the host in ms (0 while unknown). */
  latencyMs: number;
  /** Why a joined session ended, once it has. */
  endInfo: EndInfo | null;
  /** Opens the connection (host or join, depending on the mode). */
  connect: () => Promise<void>;
  /** Starts again from a fresh matchmaking link after a plain drop. */
  retry: () => void;
  /** Leaves the room and calls `onExit`. */
  leave: () => void;
}

/**
 * All the state and side effects of the online flow: backend detection, the form, opening the
 * connection, following the host's lobby messages, the lobby latency reading, the close-tab warning for
 * a browser host and teardown. The screens only render what this returns.
 * @param mode Open or join.
 * @param onExit Called after leaving.
 * @param hostKind Where the host chose to open the room (from the setup dialog); absent uses the page default.
 * @returns State and actions for the screens.
 */
export function useOnlineConnection(mode: OnlineMode, onExit: () => void, hostKind?: RoomKind): OnlineConnection {
  const [stage, setStage] = useState<Stage>('form');
  const [name, setName] = useState(() => loadPlayerName());
  // A shared link opens the join form with the code already filled in.
  const [roomCode, setRoomCode] = useState(() => (mode === 'join' ? codeFromLink(window.location.search) : ''));
  const [message, setMessage] = useState<string | null>(null);
  const [lobby, setLobby] = useState<LobbyMessage | null>(null);
  const [me, setMe] = useState<{ playerId: number; isHost: boolean } | null>(null);
  const [latencyMs, setLatencyMs] = useState(0);
  const [endInfo, setEndInfo] = useState<EndInfo | null>(null);
  const [listed, setListed] = useState(true);
  const [pickedJoinKind, setJoinKind] = useState<'lan' | 'cloud'>('lan');
  // A Browse rooms link to a game-server room joins there even when a LAN host served this page.
  const [viaServer] = useState(() => mode === 'join' && serverFromLink(window.location.search) && cloudServerBase() !== null);
  // The connection is kept in a ref (for cleanup and handlers) and in state (so render can use it).
  const clientRef = useRef<HostClient | null>(null);
  const [client, setClient] = useState<HostClient | null>(null);
  const resourcesRef = useRef<Resources>({ browserHost: null, guestLink: null });
  const lastErrorRef = useRef<{ code: string; message: string } | null>(null);
  const leavingRef = useRef(false);

  // While the form is open, keep checking the room so the buttons reflect reality.
  const detected = useRoomBackend({ enabled: stage === 'form' && !viaServer, pollMs: STATUS_POLL_MS });
  const { info, infoFailed } = detected;
  // A guest on a LAN host's page can also reach the game server, so they say which one the code is for.
  const joinKind = mode === 'join' && !viaServer && detected.lan === true && detected.cloud === true ? pickedJoinKind : null;
  // Order: a Browse rooms link to the server, then the host's explicit choice, then the guest's choice, then the page default.
  const backend: Backend = viaServer
    ? 'cloud'
    : mode === 'host' && hostKind
      ? backendOfKind(hostKind)
      : joinKind ?? detected.backend;
  const web = backend === 'web';
  // On the game server and in browser-hosted rooms the code finds the room; only a LAN host has one fixed room to check.
  const byCode = web || backend === 'cloud';
  const blockedBy = byCode ? null : backend === 'checking' ? 'Looking for the host...' : blocker(mode, info, infoFailed);
  // Joining needs the room code the host sees in their lobby; hosting needs none.
  const needsCode = mode === 'join' && roomCode.trim().length < NET.roomCodeLength;

  // Show the round-trip time in the lobby.
  useEffect(() => {
    if (stage !== 'lobby') return;
    const id = window.setInterval(() => setLatencyMs(clientRef.current?.latencyMs ?? 0), LATENCY_POLL_MS);
    return () => window.clearInterval(id);
  }, [stage]);

  // A browser-hosted room lives in this tab: closing or reloading it ends the match for everyone.
  const hostingInTab = web && mode === 'host' && (stage === 'lobby' || stage === 'playing');
  useEffect(() => {
    if (!hostingInTab) return;
    /**
     * Asks the browser to confirm before the tab goes away.
     * @param e The unload event.
     */
    const warn = (e: BeforeUnloadEvent): void => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hostingInTab]);

  // Closing or reloading the tab runs no React cleanup, so say goodbye explicitly. Without this the host
  // sees a plain drop: a match would keep running through the reconnect grace (and a host's room would
  // only close after it) although the player is not coming back. A real network drop still gets the grace.
  useEffect(() => {
    /** Sends a polite `leave` before the page goes away. */
    const onPageHide = (): void => {
      leavingRef.current = true;
      clientRef.current?.close();
    };
    /**
     * A page restored from the back/forward cache still shows the room it left: start over cleanly.
     * @param e The page-show event.
     */
    const onPageShow = (e: PageTransitionEvent): void => {
      if (e.persisted) window.location.reload();
    };
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, []);

  // Leaving the screen (or the page) always closes the connection.
  useEffect(
    () => () => {
      leavingRef.current = true;
      clientRef.current?.close();
      releaseResources(resourcesRef.current);
    },
    [],
  );

  /**
   * Opens the connection and wires its messages into the flow's state.
   * @returns Resolves once the connection is set up (or the attempt failed or was cancelled).
   */
  const connect = async (): Promise<void> => {
    // The button is disabled while checking, so this only guards against a stale click.
    if (backend === 'checking') return;
    if (needsCode) {
      setMessage(`Enter the ${NET.roomCodeLength}-letter room code from your friend.`);
      return;
    }
    const clean = name.trim();
    if (!clean) {
      setMessage('Enter a name first.');
      return;
    }
    setMessage(null);
    savePlayerName(clean);
    lastErrorRef.current = null;
    setEndInfo(null);
    setStage('connecting');
    let opened: RoomConnection | null;
    try {
      opened = await connectRoom({ backend, listed, mode, name: clean, roomCode: roomCode.trim(), cancelled: () => leavingRef.current });
    } catch (e) {
      setMessage(byCode && e instanceof Error ? e.message : 'Could not open a connection to the host.');
      setStage('form');
      return;
    }
    if (!opened) return;
    resourcesRef.current = { browserHost: opened.browserHost, guestLink: opened.guestLink };
    const created = opened.client;
    clientRef.current = created;
    setClient(created);
    created.onMessage((m) => {
      if (m.t === 'welcome') {
        setMe({ playerId: m.playerId, isHost: m.isHost });
      } else if (m.t === 'lobby') {
        setLobby(m);
        setStage((s) => (m.phase === 'playing' ? 'playing' : s === 'connecting' ? 'lobby' : s));
      } else if (m.t === 'error') {
        lastErrorRef.current = { code: m.code, message: m.message };
      }
    });
    created.onClose((c) => {
      if (leavingRef.current) return;
      clientRef.current = null;
      setClient(null);
      const last = lastErrorRef.current;
      const closed = describeClose({ closeCode: c.code, errorCode: last?.code ?? null, errorMessage: last?.message ?? null, mode });
      setMessage(closed.message);
      setEndInfo(closed.endInfo);
      // Refusals before joining go back to the form; losing a joined room ends the session.
      setStage((s) => (s === 'connecting' ? 'form' : 'ended'));
    });
  };

  /** Leaves the room and returns to the menu. */
  const leave = (): void => {
    leavingRef.current = true;
    clientRef.current?.close();
    clientRef.current = null;
    releaseResources(resourcesRef.current);
    setClient(null);
    onExit();
  };

  /** Starts again from a fresh matchmaking link (the old one died with the connection). */
  const retry = (): void => {
    resourcesRef.current.guestLink?.destroy();
    resourcesRef.current = { browserHost: null, guestLink: null };
    void connect();
  };

  return { stage, name, setName, roomCode, setRoomCode, message, blockedBy, needsCode, backend, listed, setListed, joinKind, setJoinKind, info, lobby, me, client, latencyMs, endInfo, connect, retry, leave };
}
