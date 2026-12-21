import { Button } from '../../components/Button';
import { useShare } from './useShare';

/**
 * Buttons that put the room code, or a link that opens Join with the code filled in, in front of friends:
 * copy to the clipboard, or the phone's share sheet where the browser has one.
 * @param props The room code.
 */
export function ShareButtons({ code }: { code: string }) {
  const { note, copyCode, shareLink } = useShare(code);
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={() => void copyCode()}>Copy code</Button>
        <Button onClick={() => void shareLink()}>Share link</Button>
      </div>
      <p role="status" aria-live="polite" className="h-5 font-stat text-sm text-bone-dim">
        {note}
      </p>
    </div>
  );
}
