import { useEffect, useMemo, useRef, useState } from 'react';
import { NET } from '../../../shared/config/net';
import type { LobbyMessage, RoomInfo } from '../../../shared/protocol/messages';
import { RemoteSession } from '../../game/session/RemoteSession';
import { fetchRoomInfo, HostClient, hostSocketUrl } from '../../net/hostClient';
import { loadPlayerName, savePlayerName } from '../../storage/profile';
import { GameScreen } from '../game/GameScreen';
import { Lobby } from '../lobby/Lobby';
import { RotatePrompt } from '../touch/RotatePrompt';

/** Whether this player opens the room (becomes the host) or joins an open one. */
export type OnlineMode = 'host' | 'join';

/** Props for {@link OnlineFlow}. */
interface OnlineFlowProps {
  mode: OnlineMode;
  onExit: () => void;
  /** True while the game must be frozen (e.g. a phone held in portrait). */
  paused: boolean;
}

/** Where the player is in the LAN flow. */
type Stage = 'form' | 'connecting' | 'lobby' | 'playing' | 'ended';

/** Seconds between room-status checks while the form is open. */
const STATUS_POLL_MS = 2000;

/**
 * Explains why the chosen action is not possible right now, or null when it is.
 * @param mode Open or join.
 * @param info Latest room status, or null while unknown.
 * @param failed True if the status request failed (no host reachable).
 */
function blocker(mode: OnlineMode, info: RoomInfo | null, failed: boolean): string | null {
  if (failed) {
    return 'No host found at this address. One player runs "npm run host:lan" on their computer, then everyone opens the address it prints.';
  }
  if (!info) return 'Looking for the host...';
  if (mode === 'host') {
    return info.hasHost ? `A room is already open (code ${info.roomCode}). Choose Join room to enter it.` : null;
  }
  if (!info.hasHost) return 'No room is open yet. Ask the host to open one, then try again.';
  if (info.phase === 'playing') return 'A match is already running. Wait for it to finish.';
  if (info.players >= info.maxPlayers) return 'The room is full.';
  return null;
}

/**
 * The whole LAN flow in one place: name and status form, connecting, lobby, the match itself, and the
 * "ended" screen. It owns the single connection to the host and closes it when the player leaves.
 * @param props Mode, exit handler and pause flag.
 */
export function OnlineFlow({ mode, onExit, paused }: OnlineFlowProps) {
  const [stage, setStage] = useState<Stage>('form');
  const [name, setName] = useState(() => loadPlayerName());
  const [roomCode, setRoomCode] = useState('');
  const [info, setInfo] = useState<RoomInfo | null>(null);
  const [infoFailed, setInfoFailed] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [lobby, setLobby] = useState<LobbyMessage | null>(null);
  const [me, setMe] = useState<{ playerId: number; isHost: boolean } | null>(null);
  const [latency, setLatency] = useState(0);
  // The connection is kept in a ref (for cleanup and handlers) and in state (so render can use it).
  const clientRef = useRef<HostClient | null>(null);
  const [client, setClient] = useState<HostClient | null>(null);
  const lastErrorRef = useRef<string | null>(null);
  const leavingRef = useRef(false);

  // While the form is open, keep checking the room so the buttons reflect reality.
  useEffect(() => {
    if (stage !== 'form') return;
    let cancelled = false;
    /** Fetches the room status once and stores it. */
    const check = (): void => {
      fetchRoomInfo()
        .then((i) => {
          if (cancelled) return;
          setInfo(i);
          setInfoFailed(false);
        })
        .catch(() => {
          if (!cancelled) setInfoFailed(true);
        });
    };
    check();
    const id = window.setInterval(check, STATUS_POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [stage]);

  // Show the round-trip time in the lobby.
  useEffect(() => {
    if (stage !== 'lobby') return;
    const id = window.setInterval(() => setLatency(clientRef.current?.latencyMs ?? 0), 1000);
    return () => window.clearInterval(id);
  }, [stage]);

  // Leaving the screen (or the page) always closes the connection.
  useEffect(
    () => () => {
      leavingRef.current = true;
      clientRef.current?.close();
    },
    [],
  );

  const names = useMemo(() => new Map((lobby?.players ?? []).map((p) => [p.id, p.name])), [lobby]);
  const blockedBy = blocker(mode, info, infoFailed);

  /** Opens the connection and wires its messages into the flow's state. */
  const connect = (): void => {
    const clean = name.trim();
    if (!clean) {
      setMessage('Enter a name first.');
      return;
    }
    setMessage(null);
    savePlayerName(clean);
    lastErrorRef.current = null;
    let created: HostClient;
    try {
      created = new HostClient(hostSocketUrl(window.location), { name: clean, roomCode: mode === 'join' ? roomCode.trim() || undefined : undefined });
    } catch {
      setMessage('Could not open a connection to the host.');
      return;
    }
    clientRef.current = created;
    setClient(created);
    setStage('connecting');
    created.onMessage((m) => {
      if (m.t === 'welcome') {
        setMe({ playerId: m.playerId, isHost: m.isHost });
      } else if (m.t === 'lobby') {
        setLobby(m);
        setStage((s) => (m.phase === 'playing' ? 'playing' : s === 'connecting' ? 'lobby' : s));
      } else if (m.t === 'error') {
        lastErrorRef.current = m.message;
      }
    });
    created.onClose((c) => {
      if (leavingRef.current) return;
      clientRef.current = null;
      setClient(null);
      const reason = lastErrorRef.current ?? (c.code === 1000 ? 'The room was closed.' : 'The connection to the host was lost.');
      setMessage(reason);
      // Refusals before joining go back to the form; losing a joined room ends the session.
      setStage((s) => (s === 'connecting' ? 'form' : 'ended'));
    });
  };

  /** Leaves the room and returns to the menu. */
  const leave = (): void => {
    leavingRef.current = true;
    clientRef.current?.close();
    clientRef.current = null;
    setClient(null);
    onExit();
  };

  if (stage === 'playing' && client && me) {
    return (
      <>
        <GameScreen
          online
          isHost={me.isHost}
          paused={paused}
          onExit={leave}
          createSession={(renderer) => new RemoteSession(renderer, client, me.playerId, names)}
        />
        {/* A phone held upright cannot play: ask for landscape (menus and the lobby work in either). */}
        {paused && <RotatePrompt />}
      </>
    );
  }

  if (stage === 'lobby' && lobby && me) {
    return (
      <Lobby
        lobby={lobby}
        localId={me.playerId}
        isHost={me.isHost}
        latencyMs={latency}
        onStart={() => clientRef.current?.send({ t: 'start' })}
        onLeave={leave}
      />
    );
  }

  if (stage === 'ended') {
    return (
      <main className="flex h-full flex-col items-center overflow-y-auto bg-gradient-to-b from-emerald-950 to-black text-white">
        <div className="m-auto flex flex-col items-center gap-5 px-4 py-6">
        <h1 className="text-4xl font-black text-red-400">DISCONNECTED</h1>
        <p role="alert" className="max-w-sm text-center text-emerald-100">
          {message ?? 'The connection ended.'}
        </p>
        <button
          autoFocus
          onClick={leave}
          className="rounded bg-amber-500 px-8 py-3 text-lg font-bold text-black hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-white"
        >
          Back to menu
        </button>
        </div>
      </main>
    );
  }

  const busy = stage === 'connecting';
  return (
    <main className="flex h-full flex-col items-center overflow-y-auto bg-gradient-to-b from-emerald-950 to-black px-4 text-white">
      <div className="m-auto flex w-full max-w-sm flex-col items-center gap-5 py-6 short:gap-3 short:py-3">
      <h1 className="text-4xl font-black tracking-widest text-amber-400 short:text-3xl">{mode === 'host' ? 'OPEN ROOM' : 'JOIN ROOM'}</h1>
      <form
        className="flex w-full max-w-sm flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!blockedBy && !busy) connect();
        }}
      >
        <label className="flex flex-col gap-1 text-sm text-emerald-200">
          Your name
          <input
            autoFocus
            value={name}
            maxLength={NET.nameMaxLength}
            onChange={(e) => setName(e.target.value)}
            placeholder="Player"
            className="rounded bg-white/10 px-3 py-2 text-lg text-white outline-offset-2 focus-visible:outline-2 focus-visible:outline-white"
          />
        </label>
        {mode === 'join' && (
          <label className="flex flex-col gap-1 text-sm text-emerald-200">
            Room code (optional)
            <input
              value={roomCode}
              maxLength={NET.roomCodeLength}
              onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
              placeholder={info?.roomCode ?? 'ABCD'}
              className="rounded bg-white/10 px-3 py-2 font-mono text-lg uppercase tracking-widest text-white outline-offset-2 focus-visible:outline-2 focus-visible:outline-white"
            />
          </label>
        )}
        <p role="status" className={`min-h-10 text-sm ${blockedBy ? 'text-amber-200' : 'text-emerald-200'}`}>
          {message ?? blockedBy ?? (mode === 'host' ? 'Ready: you will be the host.' : `Room found (${info?.players ?? 0}/${info?.maxPlayers ?? NET.maxPlayers} players).`)}
        </p>
        {mode === 'host' && !blockedBy && info && info.joinUrls.length > 0 && (
          <div className="text-sm text-emerald-100">
            <p>Friends on the same Wi-Fi open:</p>
            <ul className="mt-1 space-y-0.5">
              {info.joinUrls.map((u) => (
                <li key={u} className="select-all font-mono font-bold text-amber-300">
                  {u}
                </li>
              ))}
            </ul>
          </div>
        )}
        <button
          type="submit"
          disabled={Boolean(blockedBy) || busy}
          className="rounded bg-amber-500 px-8 py-3 text-lg font-bold text-black hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-40"
        >
          {busy ? 'Connecting...' : mode === 'host' ? 'Open room' : 'Join room'}
        </button>
        <button
          type="button"
          onClick={leave}
          className="rounded bg-white/15 px-6 py-2 font-bold hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-white"
        >
          Back
        </button>
      </form>
      </div>
    </main>
  );
}
