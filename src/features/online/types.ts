import type { Difficulty } from '../../../shared/config/difficulty';
import type { GameMode } from '../../../shared/state/types';
import type { RoomKind } from './roomKind';

/** Whether this player opens the room (becomes the host) or joins an open one. */
export type OnlineMode = 'host' | 'join';

/** The mode and difficulty the host chose in the setup dialog; the lobby starts from it. */
export interface RoomSetup {
  mode: GameMode;
  difficulty: Difficulty;
  /** Where the host chose to open the room; absent when the page was opened directly (the page default is used). */
  roomKind?: RoomKind;
}

/** Where the player is in the online flow. */
export type Stage = 'form' | 'connecting' | 'lobby' | 'playing' | 'ended';

/** Why a joined session ended, for the "Disconnected" screen; `retry` offers a guest another go. */
export interface EndInfo {
  title: string;
  retry: boolean;
}
