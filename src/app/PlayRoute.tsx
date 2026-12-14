import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { GameScreen } from '../features/game/GameScreen';
import { RotatePrompt } from '../features/touch/RotatePrompt';
import { LocalSession } from '../game/session/LocalSession';
import { parseDifficulty, type Difficulty } from '../../shared/config/difficulty';
import type { GameMode } from '../../shared/state/types';
import { loadRun } from '../storage/runSave';

/** Props for {@link PlayRoute}. */
interface PlayRouteProps {
  /** True while a touch device is held in portrait: the game is paused under the rotate prompt. */
  blocked: boolean;
}

/**
 * The local game route. It resumes the autosaved run if there is one; the menu's Play button passes
 * `fresh` (and the chosen `mode` and `difficulty`) to start over. The flag is dropped from history once read, so reloading the page continues the
 * autosave instead of throwing the run away.
 * @param props Rotate-prompt flag.
 */
export function PlayRoute({ blocked }: PlayRouteProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const [{ fresh, mode, difficulty }] = useState(() => {
    const st = location.state as { fresh?: boolean; mode?: GameMode; difficulty?: Difficulty } | null;
    return {
      fresh: st?.fresh === true,
      mode: st?.mode === 'defence' ? ('defence' as const) : ('classic' as const),
      difficulty: parseDifficulty(st?.difficulty),
    };
  });

  useEffect(() => {
    if (fresh) navigate('/play', { replace: true, state: null });
  }, [fresh, navigate]);

  return (
    <>
      <GameScreen
        // Saved data is validated by loadRun; null (none or invalid) falls back to a fresh run.
        createSession={(renderer) => new LocalSession(renderer, undefined, fresh ? null : (loadRun()?.state ?? null), mode, difficulty)}
        onExit={() => navigate('/')}
        paused={blocked}
      />
      {blocked && <RotatePrompt />}
    </>
  );
}
