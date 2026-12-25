import { useMemo } from 'react';
import { RemoteSession } from '../../game/session/RemoteSession';
import { GameScreen } from '../game/GameScreen';
import { Lobby } from '../lobby/Lobby';
import { RotatePrompt } from '../touch/RotatePrompt';
import { EndedScreen } from './EndedScreen';
import { JoinForm } from './JoinForm';
import { roomKindOf } from './roomKind';
import { formStatus } from './roomRules';
import type { OnlineMode, RoomSetup } from './types';
import { useOnlineConnection } from './useOnlineConnection';

/** Props for {@link OnlineFlow}. */
interface OnlineFlowProps {
  /** Mode and difficulty chosen in the setup dialog (host only; absent when the page was opened directly). */
  setup?: RoomSetup;
  mode: OnlineMode;
  onExit: () => void;
  /** True while the game must be frozen (e.g. a phone held in portrait). */
  paused: boolean;
}

/**
 * The online flow's screen switch: form, lobby, the match, or the "ended" screen. All state and side
 * effects live in {@link useOnlineConnection}; this component only picks what to render.
 * @param props Mode, exit handler, pause flag and the host's setup.
 */
export function OnlineFlow({ mode, onExit, paused, setup }: OnlineFlowProps) {
  const conn = useOnlineConnection(mode, onExit, setup?.roomKind);
  const { stage, lobby, me, client } = conn;
  const kind = roomKindOf(conn.backend);
  const names = useMemo(() => new Map((lobby?.players ?? []).map((p) => [p.id, p.name])), [lobby]);

  if (stage === 'playing' && client && me) {
    return (
      <>
        <GameScreen
          online
          isHost={me.isHost}
          paused={paused}
          onExit={conn.leave}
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
        initialMode={setup?.mode}
        initialDifficulty={setup?.difficulty}
        lobby={lobby}
        localId={me.playerId}
        isHost={me.isHost}
        latencyMs={conn.latencyMs}
        roomKind={kind}
        onStart={(startMode, startDifficulty) => client?.send({ t: 'start', mode: startMode, difficulty: startDifficulty })}
        onLeave={conn.leave}
      />
    );
  }

  if (stage === 'ended') {
    return <EndedScreen endInfo={conn.endInfo} message={conn.message} onRetry={conn.retry} onLeave={conn.leave} />;
  }

  const web = conn.backend === 'web';
  const cloud = conn.backend === 'cloud';
  const status = formStatus({ mode, byCode: web || cloud, cloud, message: conn.message, blockedBy: conn.blockedBy, needsCode: conn.needsCode, info: conn.info });
  return (
    <JoinForm
      mode={mode}
      kind={kind}
      joinKind={conn.joinKind}
      onJoinKind={conn.setJoinKind}
      cloud={cloud}
      listed={conn.listed}
      onListed={conn.setListed}
      name={conn.name}
      onName={conn.setName}
      roomCode={conn.roomCode}
      onRoomCode={conn.setRoomCode}
      status={status}
      warn={Boolean(conn.message || conn.blockedBy)}
      blocked={Boolean(conn.blockedBy)}
      needsCode={conn.needsCode}
      busy={stage === 'connecting'}
      info={conn.info}
      onSubmit={() => void conn.connect()}
      onBack={conn.leave}
    />
  );
}
