import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button } from '../../components/Button';
import { MuteButton } from '../audio/SoundControls';
import { audio } from '../../services/audio/audioEngine';
import { Panel } from '../../components/Panel';
import { Notice } from '../../components/Notice';
import { DEFAULT_DIFFICULTY, DIFFICULTY, DIFFICULTY_ORDER, type Difficulty } from '../../../shared/config/difficulty';
import type { GameMode } from '../../../shared/state/types';
import type { SavedRun } from '../../storage/runSave';
import { Figure } from '../guide/Figure';
import { ENEMY_VIEW, STRUCTURE_CAM, enemyBoxes, houseBoxes } from '../guide/figures';
import { needsHomeScreenInstall } from '../../utils/fullscreen';
import { MenuBackdrop } from './MenuBackdrop';

/** Props for {@link StartScreen}. */
interface StartScreenProps {
  /** Saved run to offer for continuing, or null. */
  save: SavedRun | null;
  /** Start a new run in the chosen mode and difficulty (replaces any saved run). */
  onPlay: (mode: GameMode, difficulty: Difficulty) => void;
  onContinue: () => void;
  /** Open a LAN room and become its host. */
  onOpenRoom: () => void;
  /** Join a LAN room somebody else opened. */
  onJoinRoom: () => void;
  /** Open the field guide (how to play, modes, weapons, enemies). */
  onGuide: () => void;
}

/** Which menu overlay is open: the mode choice, the difficulty choice that follows it, the co-op choice, or none. */
type Overlay = 'mode' | 'difficulty' | 'coop' | null;

/**
 * A centred dialog over the menu. Escape closes it.
 * @param props Accessible label, close handler and content.
 */
function MenuDialog({ label, onClose, children, wide = false }: { label: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div
      role="dialog"
      aria-label={label}
      className="absolute inset-0 z-20 flex items-center justify-center bg-black/55 p-3"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
    >
      <Panel title={label} className={`slam-in ${wide ? 'w-[min(94vw,38rem)]' : 'w-[min(94vw,28rem)]'}`}>
        {children}
      </Panel>
    </div>
  );
}

/** The two modes as shown on the mode cards. */
const MODE_CARDS: readonly { mode: GameMode; title: string; text: string }[] = [
  { mode: 'classic', title: 'Classic', text: 'Open arena. Shoot, dodge and chain kills into a combo. One life.' },
  { mode: 'defence', title: 'Defence', text: 'Hold your outpost against waves. Earn money, build barricades and turrets.' },
];

/** Props for {@link ModeCard}. */
interface ModeCardProps {
  mode: GameMode;
  title: string;
  text: string;
  autoFocus: boolean;
  onPick: (mode: GameMode) => void;
}

/**
 * One mode choice: a picture of the mode, its name and a line about it.
 * @param props Mode info and the pick handler.
 */
function ModeCard({ mode, title, text, autoFocus, onPick }: ModeCardProps) {
  const boxes = useMemo(() => (mode === 'defence' ? houseBoxes() : enemyBoxes('walker')), [mode]);
  return (
    <button
      autoFocus={autoFocus}
      onClick={() => onPick(mode)}
      className="flex flex-1 cursor-pointer flex-col items-center gap-2 border-[3px] border-black bg-ink-800 p-3 text-center shadow-crate transition-[transform,box-shadow] hover:border-hazard active:translate-y-[3px] active:shadow-crate-in short:gap-1 short:p-2"
    >
      <Figure boxes={boxes} view={mode === 'defence' ? STRUCTURE_CAM : ENEMY_VIEW} label="" className="h-24 w-full short:h-14" groundShadow />
      <span className="font-display text-xl uppercase tracking-wide text-hazard short:text-base">{title}</span>
      <span className="font-stat text-base leading-snug text-bone short:text-sm">{text}</span>
    </button>
  );
}

/**
 * Title screen: the real game running behind the logo and a short menu in a fixed order: the main
 * action (Play, or Continue with New game under it), then Co-op, then How to play. Co-op and the
 * controls open as dialogs, so the menu itself never holds more than four buttons. A phone held
 * sideways is short, so there the logo and the menu sit side by side and nothing scrolls.
 * @param props Saved run and start handlers.
 */
export function StartScreen({ save, onPlay, onContinue, onOpenRoom, onJoinRoom, onGuide }: StartScreenProps) {
  const [overlay, setOverlay] = useState<Overlay>(null);
  /** The mode picked in the first dialog, waiting for a difficulty. */
  const [pickedMode, setPickedMode] = useState<GameMode>('classic');
  useEffect(() => {
    audio.playMusic('menu');
  }, []);
  const close = (): void => setOverlay(null);
  /**
   * Remembers the picked mode and asks for a difficulty.
   * @param mode Chosen mode.
   */
  const pick = (mode: GameMode): void => {
    setPickedMode(mode);
    setOverlay('difficulty');
  };
  /**
   * Starts a new run in the picked mode at the chosen difficulty.
   * @param difficulty Chosen level.
   */
  const start = (difficulty: Difficulty): void => {
    setOverlay(null);
    onPlay(pickedMode, difficulty);
  };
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
                  {save.state.mode === 'defence' ? `Defence - wave ${save.state.wave?.number ?? 1}` : `${save.state.players[0].score} pts / ${Math.floor(save.state.time)}s`}
                  {` - ${DIFFICULTY[save.state.difficulty].label}`}
                </span>
              </Button>
              <Button onClick={() => setOverlay('mode')} aria-haspopup="dialog">
                New game
              </Button>
            </>
          ) : (
            <Button autoFocus variant="primary" onClick={() => setOverlay('mode')} aria-haspopup="dialog">
              Play
            </Button>
          )}
          <Button onClick={() => setOverlay('coop')} aria-haspopup="dialog">
            Co-op
          </Button>
          <Button variant="quiet" onClick={onGuide} className="self-center">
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

      {overlay === 'mode' && (
        <MenuDialog label="Choose a mode" onClose={close} wide>
          <div className="flex flex-col gap-3 p-4 short:gap-2 short:p-3">
            <div className="flex gap-3 short:gap-2">
              {MODE_CARDS.map((c, i) => (
                <ModeCard key={c.mode} {...c} autoFocus={i === 0} onPick={pick} />
              ))}
            </div>
            {save && <p className="text-center font-stat text-base text-bone-dim short:hidden">Starting a new game replaces your saved run.</p>}
            <Button variant="quiet" onClick={close} className="self-center">
              Back
            </Button>
          </div>
        </MenuDialog>
      )}

      {overlay === 'difficulty' && (
        <MenuDialog label="Choose a difficulty" onClose={() => setOverlay('mode')}>
          <div className="flex flex-col gap-3 p-4 short:gap-2 short:p-3">
            {DIFFICULTY_ORDER.map((d) => (
              <Button
                key={d}
                autoFocus={d === DEFAULT_DIFFICULTY}
                variant={d === DEFAULT_DIFFICULTY ? 'primary' : 'secondary'}
                onClick={() => start(d)}
                className="flex-col gap-0 !whitespace-normal"
              >
                {DIFFICULTY[d].label}
                <span className="text-center font-stat text-sm font-semibold normal-case tracking-normal short:hidden">{DIFFICULTY[d].blurb}</span>
              </Button>
            ))}
            <Button variant="quiet" onClick={() => setOverlay('mode')} className="self-center">
              Back
            </Button>
          </div>
        </MenuDialog>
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
    </main>
  );
}
