import { useEffect, useState } from 'react';
import { Button } from '../../components/Button';
import { MuteButton } from '../audio/SoundControls';
import { audio } from '../../services/audio/audioEngine';
import { Notice } from '../../components/Notice';
import { SiteFooter } from '../../components/SiteFooter';
import { DIFFICULTY, type Difficulty } from '../../../shared/config/difficulty';
import type { GameMode } from '../../../shared/state/types';
import { fetchRoomInfo } from '../../net/hostClient';
import type { SavedRun } from '../../storage/runSave';
import { needsHomeScreenInstall } from '../../utils/fullscreen';
import { MenuBackdrop } from './MenuBackdrop';
import { SetupDialog } from './SetupDialog';

/** Props for {@link StartScreen}. */
interface StartScreenProps {
  /** Saved run to offer for continuing, or null. */
  save: SavedRun | null;
  /** Start a new run in the chosen mode and difficulty (replaces any saved run). */
  onPlay: (mode: GameMode, difficulty: Difficulty) => void;
  onContinue: () => void;
  /** Open a room in the chosen mode and difficulty and become its host. */
  onOpenRoom: (mode: GameMode, difficulty: Difficulty) => void;
  /** Join a room somebody else opened. */
  onJoinRoom: () => void;
  /** Open the field guide (how to play, modes, weapons, enemies). */
  onGuide: () => void;
}

/**
 * Title screen: the real game running behind the logo and a short menu in a fixed order: the main
 * action (Play, or Continue with New game under it), then How to play. Every way of starting a game
 * (single player, host a room, join a room, with mode and difficulty) lives in one setup dialog.
 * A phone held sideways is short, so there the logo and the menu sit side by side and nothing scrolls.
 * @param props Saved run and start handlers.
 */
export function StartScreen({ save, onPlay, onContinue, onOpenRoom, onJoinRoom, onGuide }: StartScreenProps) {
  const [setupOpen, setSetupOpen] = useState(false);
  /** True when a LAN host serves this page, false on a static site, null until the check answers. */
  const [lan, setLan] = useState<boolean | null>(null);
  useEffect(() => {
    audio.playMusic('menu');
  }, []);
  // Only the wording of the "Host a room" hint depends on this, so a failed check is a normal answer.
  useEffect(() => {
    let cancelled = false;
    fetchRoomInfo()
      .then(() => !cancelled && setLan(true))
      .catch(() => !cancelled && setLan(false));
    return () => {
      cancelled = true;
    };
  }, []);
  return (
    <main className="relative h-full overflow-y-auto bg-ink-950">
      <MenuBackdrop />
      {/* Keeps the menu readable over the bright world: darker toward the edges and under the logo. */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(10,13,10,0.35)_0%,rgba(10,13,10,0.8)_100%)]" aria-hidden="true" />
      {/* Portrait and desktop: logo over menu. Short (landscape phone): logo left, menu right. */}
      <div className="relative z-10 flex min-h-full flex-col items-center justify-center gap-8 px-4 py-8 short:flex-row short:gap-8 short:px-5 short:py-2">
        <h1 className="slam-in text-center font-display uppercase leading-[0.9] text-hazard text-outline [filter:drop-shadow(0_7px_0_#000)] short:[filter:drop-shadow(0_5px_0_#000)]">
          <span className="block text-[clamp(3rem,10vw,6rem)] short:text-[clamp(2rem,8vw,3.5rem)]">Deadbox</span>
          <span className="block text-[clamp(1.75rem,5.4vw,3.2rem)] tracking-[0.18em] text-bone short:text-[clamp(1.1rem,4.4vw,1.75rem)]">Outpost</span>
        </h1>

        {/* One column, one width, one order: main action, new game, help. */}
        <nav aria-label="Main menu" className="flex w-64 flex-col items-stretch gap-3 short:w-52 short:gap-2">
          {save ? (
            <>
              <Button autoFocus variant="primary" onClick={onContinue} className="flex-col gap-0">
                Continue
                <span className="font-stat text-sm font-semibold normal-case tracking-normal">
                  {save.state.mode === 'defence' ? `Defence - wave ${save.state.wave?.number ?? 1}` : `${save.state.players[0].score} pts / ${Math.floor(save.state.time)}s`}
                  {` - ${DIFFICULTY[save.state.difficulty].label}`}
                </span>
              </Button>
              <Button onClick={() => setSetupOpen(true)} aria-haspopup="dialog">
                New game
              </Button>
            </>
          ) : (
            <Button autoFocus variant="primary" onClick={() => setSetupOpen(true)} aria-haspopup="dialog">
              Play
            </Button>
          )}
          <Button variant="quiet" onClick={onGuide} className="self-center">
            How to play
          </Button>
        </nav>
      </div>

      <MuteButton className="absolute right-3 top-3 z-20" />

      {/* Fixed to the bottom of the menu, over the dimmed world; on a short landscape phone it stays one small line. */}
      <SiteFooter className="absolute inset-x-0 bottom-0 z-10 bg-ink-950/80 py-1.5 short:py-0.5 short:text-xs" />

      {needsHomeScreenInstall() && (
        <div className="absolute inset-x-0 bottom-10 z-10 flex justify-center px-3 short:hidden">
          <Notice title="Fullscreen on iPhone">Tap Share, then &quot;Add to Home Screen&quot;, and open the game from the new icon.</Notice>
        </div>
      )}

      {setupOpen && (
        <SetupDialog
          replacesSave={save !== null}
          lan={lan}
          onPlaySolo={onPlay}
          onOpenRoom={onOpenRoom}
          onJoinRoom={onJoinRoom}
          onClose={() => setSetupOpen(false)}
        />
      )}
    </main>
  );
}
