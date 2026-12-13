import { useDeviceMode } from '../../hooks/useDeviceMode';

/** Props for {@link StartScreen}. */
interface StartScreenProps {
  onPlay: () => void;
}

/**
 * Title screen with the controls list.
 * @param props Start handler.
 */
export function StartScreen({ onPlay }: StartScreenProps) {
  const { isTouch } = useDeviceMode();
  return (
    <main className="flex h-full flex-col items-center justify-center gap-6 bg-gradient-to-b from-emerald-950 to-black text-white">
      <h1 className="text-6xl font-black tracking-widest text-amber-400 drop-shadow-[0_4px_0_rgba(0,0,0,0.6)]">
        DEADBOX OUTPOST
      </h1>
      <p className="text-emerald-200">Classic mode - survive the horde. (POC)</p>
      <button
        autoFocus
        onClick={onPlay}
        className="rounded bg-amber-500 px-10 py-3 text-xl font-bold text-black outline-offset-4 hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-white"
      >
        PLAY
      </button>
      {isTouch ? (
        <ul className="text-sm text-emerald-100/80">
          <li>Left thumb: move</li>
          <li>Auto-aim and auto-fire at the nearest enemy</li>
          <li>Right thumb: drag to aim yourself</li>
          <li>Tap the weapon buttons to switch (new guns unlock as your combo grows)</li>
        </ul>
      ) : (
        <ul className="text-sm text-emerald-100/80">
          <li>WASD / arrows: move</li>
          <li>Mouse: aim, hold left button: shoot</li>
          <li>1-4: switch weapon (new guns unlock as your combo grows)</li>
          {import.meta.env.DEV && <li>T: spawn +50 zombies (dev)</li>}
        </ul>
      )}
    </main>
  );
}
