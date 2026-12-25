import { useEffect, useState } from 'react';
import type { RoomInfo } from '../../shared/protocol/messages';
import { checkCloudServer, cloudServerBase } from '../net/cloudRooms';
import { fetchRoomInfo } from '../net/hostClient';
import { pickBackend, type Backend } from './backendRules';

export type { Backend } from './backendRules';

/**
 * Asks the configured cloud room server whether it is up.
 * @returns True when it answers healthy, false when it is missing or unreachable.
 */
async function cloudIsUp(): Promise<boolean> {
  const base = cloudServerBase();
  if (!base) return false;
  try {
    await checkCloudServer(base);
    return true;
  } catch (e) {
    console.warn('Game server unavailable:', e instanceof Error ? e.message : e);
    return false;
  }
}

/** Options for {@link useRoomBackend}. */
export interface RoomBackendOptions {
  /** Check only while true (the join form is open, or the title screen is showing). */
  enabled: boolean;
  /** Milliseconds between LAN host checks; 0 checks once. */
  pollMs: number;
}

/** What the page learned about where rooms live. */
export interface RoomBackendState {
  /** The default place for rooms (LAN first, then cloud, then peer-to-peer). */
  backend: Backend;
  /** True when a LAN host serves this page, false when not, null while unknown. */
  lan: boolean | null;
  /** True when the cloud room server answers, false when it is missing or down, null while unknown. */
  cloud: boolean | null;
  /** Latest room status from a LAN host, or null. */
  info: RoomInfo | null;
  /** True if the latest status request failed. */
  infoFailed: boolean;
}

/**
 * Finds out where rooms can live. A LAN host process serving this page answers `/api/room` (polled, so
 * the buttons follow its room); the cloud room server is checked once. A LAN host that answered once
 * and then stops keeps the page on LAN (showing the "no host" notice) instead of switching backends.
 * @param options Whether to check and how often.
 * @returns The default backend, what is available, and the latest LAN room status.
 */
export function useRoomBackend({ enabled, pollMs }: RoomBackendOptions): RoomBackendState {
  const [lan, setLan] = useState<boolean | null>(null);
  const [cloud, setCloud] = useState<boolean | null>(null);
  const [info, setInfo] = useState<RoomInfo | null>(null);
  const [infoFailed, setInfoFailed] = useState(false);
  // A static site has nothing more to say after its first miss, so polling stops there.
  const noLanHost = lan === false;

  useEffect(() => {
    if (!enabled || cloud !== null) return;
    let cancelled = false;
    void cloudIsUp().then((up) => {
      if (!cancelled) setCloud(up);
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, cloud]);

  useEffect(() => {
    if (!enabled || noLanHost) return;
    let cancelled = false;
    let lanSeen = false;
    /** Fetches the LAN room status once and stores it. */
    const check = (): void => {
      fetchRoomInfo()
        .then((i) => {
          if (cancelled) return;
          lanSeen = true;
          setInfo(i);
          setInfoFailed(false);
          setLan(true);
        })
        .catch(() => {
          if (cancelled) return;
          setInfoFailed(true);
          // A LAN host that stops answering stays a LAN host; only a first miss means "no LAN host here".
          if (!lanSeen) setLan((prev) => (prev === null ? false : prev));
        });
    };
    check();
    if (pollMs <= 0) {
      return () => {
        cancelled = true;
      };
    }
    const id = window.setInterval(check, pollMs);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [enabled, noLanHost, pollMs]);

  return { backend: pickBackend(lan, cloud), lan, cloud, info, infoFailed };
}
