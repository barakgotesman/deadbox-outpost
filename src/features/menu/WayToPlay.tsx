import { Button } from '../../components/Button';
import { WAYS_TO_PLAY, type PlayKind } from './setupCopy';

/** Props for {@link WayToPlayStep}. */
interface WayToPlayProps {
  onChoose: (kind: PlayKind) => void;
  onClose: () => void;
}

/**
 * First step of New game: three big choices, each with a sentence on what it does. Choosing one moves on at once.
 * @param props Choice and close handlers.
 */
export function WayToPlayStep({ onChoose, onClose }: WayToPlayProps) {
  return (
    <div className="flex flex-col gap-3 p-4 short:gap-2 short:p-3">
      <p className="font-stat text-base leading-snug text-bone-dim short:hidden">How do you want to play?</p>
      <div className="flex flex-col gap-3 short:flex-row short:gap-2">
        {WAYS_TO_PLAY.map((way, i) => (
          <button
            key={way.id}
            type="button"
            autoFocus={i === 0}
            onClick={() => onChoose(way.id)}
            className="flex cursor-pointer flex-col gap-1 border-[3px] border-black bg-ink-800 p-3 text-left shadow-crate transition-[transform,box-shadow] hover:border-hazard focus-visible:outline-bone active:translate-y-[3px] active:shadow-crate-in short:flex-1 short:p-2"
          >
            <span className="font-display text-xl uppercase tracking-wide text-hazard short:text-base">{way.title}</span>
            <span className="font-stat text-base leading-snug text-bone short:text-sm">{way.text}</span>
          </button>
        ))}
      </div>
      <div className="flex justify-center">
        <Button variant="quiet" onClick={onClose}>
          Back
        </Button>
      </div>
    </div>
  );
}
