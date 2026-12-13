import { useDeviceMode } from '../../hooks/useDeviceMode';
import type { SavedRun } from '../../storage/runSave';
import { needsHomeScreenInstall } from '../../utils/fullscreen';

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
 * Title screen with the controls list. It scrolls when the screen is shorter than its content, and
 * shrinks its spacing on short screens, so every button stays reachable on a phone in landscape.
 * @param props Saved run and start handlers.
 */
export function StartScreen({ save, onPlay, onContinue, onOpenRoom, onJoinRoom }: StartScreenProps) {
  const { isTouch } = useDeviceMode();
  return (
    <main className="flex h-full flex-col items-center overflow-y-auto bg-gradient-to-b from-emerald-950 to-black text-white">
      {/* `m-auto` centres the content when it fits and lets it scroll from the top when it does not. */}
      <div className="m-auto flex flex-col items-center gap-6 px-4 py-6 short:gap-2.5 short:py-3">
        <h1 className="text-center text-6xl font-black tracking-widest text-amber-400 drop-shadow-[0_4px_0_rgba(0,0,0,0.6)] short:text-4xl">
          DEADBOX OUTPOST
        </h1>
        <p className="text-emerald-200 short:hidden">Classic mode - survive the horde. (POC)</p>
        {save && (
          <button
            autoFocus
            onClick={onContinue}
            className="rounded bg-emerald-500 px-10 py-3 text-xl font-bold text-black outline-offset-4 hover:bg-emerald-400 focus-visible:outline-2 focus-visible:outline-white short:py-1.5 short:text-lg"
          >
            CONTINUE
            <span className="block text-sm font-normal">
              Score {save.state.players[0].score} - {Math.floor(save.state.time)}s
            </span>
          </button>
        )}
        <button
          autoFocus={!save}
          onClick={onPlay}
          className="rounded bg-amber-500 px-10 py-3 text-xl font-bold text-black outline-offset-4 hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-white short:py-1.5 short:text-lg"
        >
          {save ? 'NEW GAME' : 'PLAY'}
        </button>
        <div className="flex gap-3">
          <button
            onClick={onOpenRoom}
            className="rounded bg-white/15 px-6 py-2 font-bold outline-offset-4 hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-white"
          >
            OPEN ROOM
          </button>
          <button
            onClick={onJoinRoom}
            className="rounded bg-white/15 px-6 py-2 font-bold outline-offset-4 hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-white"
          >
            JOIN ROOM
          </button>
        </div>
        <p className="max-w-sm text-center text-xs text-emerald-200/70 short:hidden">
          Co-op for up to 4 players on the same network (one player runs the host).
        </p>
        {needsHomeScreenInstall() && (
          <p className="max-w-xs rounded bg-white/10 px-4 py-2 text-center text-sm text-amber-200">
            Fullscreen on iPhone: tap Share, then &quot;Add to Home Screen&quot;, and open the game from the new icon.
          </p>
        )}
        {isTouch ? (
          <ul className="text-sm text-emerald-100/80 short:text-xs">
            <li>Left thumb: move</li>
            <li>Auto-aim and auto-fire at the nearest enemy</li>
            <li>Right thumb: drag to aim yourself</li>
            <li>Tap the weapon buttons to switch (new guns unlock as your combo grows)</li>
          </ul>
        ) : (
          <ul className="text-sm text-emerald-100/80">
            <li>WASD / arrows: move</li>
            <li>Mouse: aim, hold left button: shoot</li>
            <li>Esc: pause (your run is saved automatically)</li>
            <li>1-4: switch weapon (new guns unlock as your combo grows)</li>
            {import.meta.env.DEV && <li>T: spawn +50 zombies (dev)</li>}
          </ul>
        )}
      </div>
    </main>
  );
}
