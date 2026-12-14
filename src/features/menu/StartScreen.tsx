import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '../../components/Button';
import { MuteButton } from '../audio/SoundControls';
import { audio } from '../../services/audio/audioEngine';
import { Panel } from '../../components/Panel';
import { Notice } from '../../components/Notice';
import { useDeviceMode } from '../../hooks/useDeviceMode';
import type { SavedRun } from '../../storage/runSave';
import { needsHomeScreenInstall } from '../../utils/fullscreen';
import { MenuBackdrop } from './MenuBackdrop';

/** Props for {@link StartScreen}. */
interface StartScreenProps {
  /** Saved run to offer for continuing, or null. */
  save: SavedRun | null;
  onPlay: () => void;
  onContinue: () => void;
  /** Open a LAN room and become its host. */
  onOpenRoom: () => void;
  /** Join a LAN room somebody else opened. */
  onJoinRoom: () => void;
}

/** Which menu overlay is open: the controls help, the co-op choice, or none. */
type Overlay = 'help' | 'coop' | null;

/**
 * A centred dialog over the menu. Escape closes it.
 * @param props Accessible label, close handler and content.
 */
function MenuDialog({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  return (
    <div
      role="dialog"
      aria-label={label}
      className="absolute inset-0 z-20 flex items-center justify-center bg-black/55 p-3"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
    >
      <Panel title={label} className="slam-in w-[min(94vw,28rem)]">
        {children}
      </Panel>
    </div>
  );
}

/**
 * Title screen: the real game running behind the logo and a short menu in a fixed order: the main
 * action (Play, or Continue with New game under it), then Co-op, then How to play. Co-op and the
 * controls open as dialogs, so the menu itself never holds more than four buttons. A phone held
 * sideways is short, so there the logo and the menu sit side by side and nothing scrolls.
 * @param props Saved run and start handlers.
 */
export function StartScreen({ save, onPlay, onContinue, onOpenRoom, onJoinRoom }: StartScreenProps) {
  const { isTouch } = useDeviceMode();
  const [overlay, setOverlay] = useState<Overlay>(null);
  useEffect(() => {
    audio.playMusic('menu');
  }, []);
  const close = (): void => setOverlay(null);
  const lines = isTouch
    ? ['Left thumb: move', 'Auto-aim and auto-fire at the nearest enemy', 'Right thumb: drag to aim yourself', 'Swipe or tap the weapon chip to switch guns (new guns unlock as your combo grows)']
    : ['WASD / arrows: move', 'Mouse: aim, hold left button to shoot', '1-4: switch weapon (new guns unlock as your combo grows)', 'Esc: pause (your run is saved automatically)'];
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

        {/* One column, one width, one order: main action, co-op, help. */}
        <nav aria-label="Main menu" className="flex w-64 flex-col items-stretch gap-3 short:w-52 short:gap-2">
          {save ? (
            <>
              <Button autoFocus variant="primary" onClick={onContinue} className="flex-col gap-0">
                Continue
                <span className="font-stat text-sm font-semibold normal-case tracking-normal">
                  {save.state.players[0].score} pts / {Math.floor(save.state.time)}s
                </span>
              </Button>
              <Button onClick={onPlay}>New game</Button>
            </>
          ) : (
            <Button autoFocus variant="primary" onClick={onPlay}>
              Play
            </Button>
          )}
          <Button onClick={() => setOverlay('coop')} aria-haspopup="dialog">
            Co-op
          </Button>
          <Button variant="quiet" onClick={() => setOverlay('help')} aria-haspopup="dialog" className="self-center">
            How to play
          </Button>
        </nav>
      </div>

      <MuteButton className="absolute right-3 top-3 z-20" />

      {needsHomeScreenInstall() && (
        <div className="absolute inset-x-0 bottom-3 z-10 flex justify-center px-3 short:hidden">
          <Notice title="Fullscreen on iPhone">Tap Share, then &quot;Add to Home Screen&quot;, and open the game from the new icon.</Notice>
        </div>
      )}

      {overlay === 'coop' && (
        <MenuDialog label="Play with friends" onClose={close}>
          <div className="flex flex-col gap-3 p-4 short:gap-2 short:p-3">
            <p className="font-stat text-lg text-bone-dim short:text-base">Up to 4 players on the same Wi-Fi or network.</p>
            <Button autoFocus variant="primary" onClick={onOpenRoom}>
              Open a room
            </Button>
            <p className="-mt-1 font-stat text-base text-bone-dim short:hidden">You host the match; friends join with your room code.</p>
            <Button onClick={onJoinRoom}>Join a room</Button>
            <p className="-mt-1 font-stat text-base text-bone-dim short:hidden">Enter the code from the host&apos;s screen.</p>
            <Button variant="quiet" onClick={close} className="self-center">
              Back
            </Button>
          </div>
        </MenuDialog>
      )}

      {overlay === 'help' && (
        <MenuDialog label="How to play" onClose={close}>
          <ul className="space-y-1 px-4 py-3 font-stat text-lg text-bone short:text-base">
            {lines.map((l) => (
              <li key={l}>{l}</li>
            ))}
            {import.meta.env.DEV && <li className="text-bone-dim">T: spawn +50 zombies (dev)</li>}
          </ul>
          <div className="flex justify-center border-t-[3px] border-black px-4 py-3 short:py-2">
            <Button autoFocus variant="primary" onClick={close}>
              Got it
            </Button>
          </div>
        </MenuDialog>
      )}
    </main>
  );
}
