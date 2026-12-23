import { useCallback, useEffect, useState, type RefObject } from 'react';
import { PING, type PingKind } from '../../../shared/config/ping';
import type { GameSession, GameView } from '../../game/session/types';
import type { TouchInput } from '../../game/touch/TouchInput';

/** What the ping button shows and does. */
export interface PingMode {
  /** True while waiting for the player to tap the map. */
  armed: boolean;
  /** The kind the next tap will send. */
  kind: PingKind;
  /** Picks the kind for the next tap. */
  setKind: (kind: PingKind) => void;
  /** Arms the mode (a downed player starts on "help"), or cancels it when already armed. */
  toggle: (downed: boolean) => void;
}

/**
 * The touch way to ping: press the ping button, optionally pick a kind, then tap the map. The tap is turned into a
 * world point by the view and sent by the session. The mode cancels itself after a few seconds.
 * @param touch The touch pad input.
 * @param viewRef The renderer (converts a screen point to the ground).
 * @param sessionRef The session that sends the ping.
 * @param enabled False while pinging makes no sense (menus, game over, no teammates), which also cancels it.
 * @returns The mode state and its controls.
 */
export function usePingMode(
  touch: TouchInput,
  viewRef: RefObject<GameView | null>,
  sessionRef: RefObject<GameSession | null>,
  enabled: boolean,
): PingMode {
  const [armed, setArmed] = useState(false);
  const [kind, setKind] = useState<PingKind>('here');
  const active = armed && enabled;

  useEffect(() => {
    if (!active) return;
    touch.setTapHandler((x, y) => {
      const point = viewRef.current?.screenToGround?.(x, y);
      if (point) sessionRef.current?.ping?.({ kind, x: point.x, z: point.z });
      setArmed(false);
    });
    const timer = window.setTimeout(() => setArmed(false), PING.armedSec * 1000);
    return () => {
      touch.setTapHandler(null);
      window.clearTimeout(timer);
    };
  }, [active, kind, touch, viewRef, sessionRef]);

  const toggle = useCallback(
    (downed: boolean): void => {
      if (!armed) setKind(downed ? 'help' : 'here');
      setArmed(!armed);
    },
    [armed],
  );

  return { armed: active, kind, setKind, toggle };
}
