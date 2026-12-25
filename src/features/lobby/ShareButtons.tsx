import { TextButton } from '../../components/TextButton';
import { useShare } from './useShare';

/**
 * Two quiet text links that put the room code, or a link that opens Join with the code filled in, in front
 * of friends: copy to the clipboard, or the phone's share sheet where the browser has one.
 * @param props The room code.
 */
export function ShareButtons({ code }: { code: string }) {
  const { note, copyCode, shareLink } = useShare(code);
  return (
    <div className="flex flex-col items-center gap-0.5">
      <div className="flex items-center gap-3">
        <TextButton onClick={() => void copyCode()}>Copy code</TextButton>
        <span className="text-bone-dim" aria-hidden="true">
          ·
        </span>
        <TextButton onClick={() => void shareLink()}>Share link</TextButton>
      </div>
      <p role="status" aria-live="polite" className="h-5 font-stat text-sm text-bone-dim">
        {note}
      </p>
    </div>
  );
}
