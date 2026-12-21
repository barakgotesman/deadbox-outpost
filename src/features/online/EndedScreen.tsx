import { Button } from '../../components/Button';
import { Panel } from '../../components/Panel';
import type { EndInfo } from './types';

/** Props for {@link EndedScreen}. */
interface EndedScreenProps {
  /** Why the session ended; null shows a generic title. */
  endInfo: EndInfo | null;
  message: string | null;
  /** Starts again from a fresh connection (only offered when `endInfo.retry`). */
  onRetry: () => void;
  onLeave: () => void;
}

/**
 * The "Disconnected" screen: says why the session ended, offers a rejoin after a plain connection drop,
 * and always a way back to the menu.
 * @param props Why it ended and the two actions.
 */
export function EndedScreen({ endInfo, message, onRetry, onLeave }: EndedScreenProps) {
  const canRetry = endInfo?.retry ?? false;
  return (
    <main className="flex h-full flex-col items-center justify-center overflow-y-auto bg-ink-950 px-4">
      <Panel striped title={endInfo?.title ?? 'Disconnected'} className="slam-in w-full max-w-md">
        <div className="flex flex-col items-center gap-4 p-5 short:gap-2 short:p-3">
          <p role="alert" className="text-center font-stat text-xl text-bone">
            {message ?? 'The connection ended.'}
          </p>
          {canRetry && (
            <Button autoFocus variant="primary" onClick={onRetry}>
              Try to rejoin
            </Button>
          )}
          <Button autoFocus={!canRetry} variant={canRetry ? 'secondary' : 'primary'} onClick={onLeave}>
            Back to menu
          </Button>
        </div>
      </Panel>
    </main>
  );
}
