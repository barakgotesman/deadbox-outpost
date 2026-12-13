import { useState } from 'react';
import { Button } from '../../components/Button';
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

/**
 * Title screen: the real game running behind the logo, one dominant action, a smaller co-op row and a
 * controls panel that opens on demand. A phone held sideways is short, so there the logo and the buttons
 * sit side by side and everything fits without scrolling; the help is an overlay, never inline content.
 * @param props Saved run and start handlers.
 */
export function StartScreen({ save, onPlay, onContinue, onOpenRoom, onJoinRoom }: StartScreenProps) {
  const { isTouch } = useDeviceMode();
  const [helpOpen, setHelpOpen] = useState(false);
  const lines = isTouch
    ? ['Left thumb: move', 'Auto-aim and auto-fire at the nearest enemy', 'Right thumb: drag to aim yourself', 'Swipe or tap the weapon chip to switch guns (new guns unlock as your combo grows)']
    : ['WASD / arrows: move', 'Mouse: aim, hold left button to shoot', '1-4: switch weapon (new guns unlock as your combo grows)', 'Esc: pause (your run is saved automatically)'];
  return (
    <main className="relative h-full overflow-y-auto bg-ink-950">
      <MenuBackdrop />
      {/* Keeps the menu readable over the bright world: darker toward the edges and under the logo. */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(10,13,10,0.35)_0%,rgba(10,13,10,0.8)_100%)]" aria-hidden="true" />
      {/* Portrait and desktop: logo over buttons. Short (landscape phone): logo left, buttons right. */}
      <div className="relative z-10 flex min-h-full flex-col items-center justify-center gap-7 px-4 py-8 short:flex-row short:gap-6 short:px-5 short:py-2">
        <h1 className="slam-in text-center font-display uppercase leading-[0.9] text-hazard text-outline [filter:drop-shadow(0_7px_0_#000)] short:[filter:drop-shadow(0_5px_0_#000)]">
          <span className="block text-[clamp(3rem,10vw,6rem)] short:text-[clamp(2rem,8vw,3.5rem)]">Deadbox</span>
          <span className="block text-[clamp(1.75rem,5.4vw,3.2rem)] tracking-[0.18em] text-bone short:text-[clamp(1.1rem,4.4vw,1.75rem)]">Outpost</span>
        </h1>

        <div className="flex flex-col items-center gap-4 short:gap-2">
          {save ? (
            <div className="flex flex-wrap items-center justify-center gap-4 short:gap-2">
              <Button autoFocus variant="primary" onClick={onContinue}>
                Continue
                <span className="font-stat text-base font-semibold normal-case tracking-normal short:hidden">
                  {save.state.players[0].score} pts / {Math.floor(save.state.time)}s
                </span>
              </Button>
              <Button onClick={onPlay}>New game</Button>
            </div>
          ) : (
            <Button autoFocus variant="primary" onClick={onPlay}>
              Play
            </Button>
          )}
          <div className="flex gap-3 short:gap-2">
            <Button onClick={onOpenRoom}>Open room</Button>
            <Button onClick={onJoinRoom}>Join room</Button>
          </div>
          <p className="max-w-xs text-center font-stat text-base text-bone text-outline short:hidden">Co-op for up to 4 players on the same network.</p>
          <Button variant="quiet" onClick={() => setHelpOpen(true)} aria-haspopup="dialog">
            How to play
          </Button>
        </div>
      </div>

      {needsHomeScreenInstall() && (
        <div className="absolute inset-x-0 bottom-3 z-10 flex justify-center px-3 short:hidden">
          <Notice title="Fullscreen on iPhone">Tap Share, then &quot;Add to Home Screen&quot;, and open the game from the new icon.</Notice>
        </div>
      )}

      {helpOpen && (
        <div
          role="dialog"
          aria-label="How to play"
          className="absolute inset-0 z-20 flex items-center justify-center bg-black/55 p-3"
          onKeyDown={(e) => {
            if (e.key === 'Escape') setHelpOpen(false);
          }}
        >
          <Panel title="How to play" className="slam-in w-[min(94vw,30rem)]">
            <ul className="space-y-1 px-4 py-3 font-stat text-lg text-bone short:text-base">
              {lines.map((l) => (
                <li key={l}>{l}</li>
              ))}
              {import.meta.env.DEV && <li className="text-bone-dim">T: spawn +50 zombies (dev)</li>}
            </ul>
            <div className="flex justify-center border-t-[3px] border-black px-4 py-3 short:py-2">
              <Button autoFocus variant="primary" onClick={() => setHelpOpen(false)}>
                Got it
              </Button>
            </div>
          </Panel>
        </div>
      )}
    </main>
  );
}
