import { useEffect, useMemo, useRef, useState } from 'react';
import { NET } from '../../../shared/config/net';
import type { LobbyMessage, RoomInfo } from '../../../shared/protocol/messages';
import { RemoteSession } from '../../game/session/RemoteSession';
import { fetchRoomInfo, HostClient, hostSocketUrl } from '../../net/hostClient';
import { loadPlayerName, savePlayerName } from '../../storage/profile';
import { Button } from '../../components/Button';
import { Panel } from '../../components/Panel';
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
  // Joining needs the room code the host sees in their lobby; hosting needs none.
  const needsCode = mode === 'join' && roomCode.trim().length < NET.roomCodeLength;

  /** Opens the connection and wires its messages into the flow's state. */
  const connect = (): void => {
    if (needsCode) {
      setMessage('Enter the room code shown on the host screen.');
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
    let created: HostClient;
    try {
      created = new HostClient(hostSocketUrl(window.location), { name: clean, roomCode: mode === 'join' ? roomCode.trim() : undefined });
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
      <main className="flex h-full flex-col items-center justify-center overflow-y-auto bg-ink-950 px-4">
        <Panel striped title="Disconnected" className="slam-in w-full max-w-md">
          <div className="flex flex-col items-center gap-4 p-5 short:gap-2 short:p-3">
            <p role="alert" className="text-center font-stat text-xl text-bone">
              {message ?? 'The connection ended.'}
            </p>
            <Button autoFocus variant="primary" onClick={leave}>
              Back to menu
            </Button>
          </div>
        </Panel>
      </main>
    );
  }

  const busy = stage === 'connecting';
  const status = message ?? blockedBy ?? (needsCode ? 'Enter the room code shown on the host screen.' : mode === 'host' ? 'Ready: you will be the host.' : `Room found (${info?.players ?? 0}/${info?.maxPlayers ?? NET.maxPlayers} players).`);
  const field =
    'w-full border-[3px] border-black bg-ink-950 px-3 py-2 font-stat text-2xl font-extrabold text-bone placeholder:text-bone-dim/60 focus-visible:border-hazard short:py-1 short:text-xl';
  return (
    <main className="flex h-full flex-col items-center justify-center overflow-y-auto bg-ink-950 px-4 py-4 short:py-1">
      <Panel title={mode === 'host' ? 'Open room' : 'Join room'} className="slam-in w-full max-w-3xl">
        <form
          className="grid gap-5 p-5 short:gap-3 short:p-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!blockedBy && !needsCode && !busy) connect();
          }}
        >
          <div className="flex flex-col gap-3 short:gap-2">
            <label className="flex flex-col gap-1 font-stat text-sm font-semibold uppercase tracking-widest text-bone-dim">
              Your name
              <input autoFocus value={name} maxLength={NET.nameMaxLength} onChange={(e) => setName(e.target.value)} placeholder="Player" className={field} />
            </label>
            {mode === 'join' && (
              <label className="flex flex-col gap-1 font-stat text-sm font-semibold uppercase tracking-widest text-bone-dim">
                Room code
                <input
                  required
                  autoComplete="off"
                  value={roomCode}
                  maxLength={NET.roomCodeLength}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                  placeholder="ABCD"
                  className={`${field} uppercase tracking-[0.3em]`}
                />
              </label>
            )}
            <p role="status" className={`font-stat text-lg leading-tight ${message || blockedBy ? 'text-hazard' : 'text-bone-dim'}`}>
              {status}
            </p>
          </div>
          <div className="flex flex-col justify-center gap-3 short:gap-2">
            {mode === 'host' && !blockedBy && info && info.joinUrls.length > 0 && (
              <div className="font-stat text-base text-bone-dim">
                <p>Friends on the same Wi-Fi open:</p>
                <ul className="mt-1 space-y-0.5">
                  {info.joinUrls.slice(0, 2).map((u) => (
                    <li key={u} className="select-all break-all font-extrabold text-bone">
                      {u}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex flex-wrap gap-3 short:gap-2">
              <Button type="submit" variant="primary" disabled={Boolean(blockedBy) || needsCode || busy}>
                {busy ? 'Connecting...' : mode === 'host' ? 'Open room' : 'Join room'}
              </Button>
              <Button onClick={leave}>Back</Button>
            </div>
          </div>
        </form>
      </Panel>
    </main>
  );
}
