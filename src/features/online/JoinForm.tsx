import { NET } from '../../../shared/config/net';
import type { RoomInfo } from '../../../shared/protocol/messages';
import { Button } from '../../components/Button';
import { Panel } from '../../components/Panel';
import type { OnlineMode } from './types';

/** Shared look of the text inputs. */
const FIELD =
  'w-full border-[3px] border-black bg-ink-950 px-3 py-2 font-stat text-2xl font-extrabold text-bone placeholder:text-bone-dim/60 focus-visible:border-hazard short:py-1 short:text-xl';

/** Props for {@link JoinForm}. */
interface JoinFormProps {
  mode: OnlineMode;
  /** True on a static site (the host's tab runs the room). */
  web: boolean;
  /** True when the room runs on the game server (offers the private-room choice). */
  cloud: boolean;
  /** False for a private room, hidden from Browse rooms. */
  listed: boolean;
  onListed: (listed: boolean) => void;
  name: string;
  onName: (name: string) => void;
  roomCode: string;
  onRoomCode: (code: string) => void;
  /** The status line under the fields. */
  status: string;
  /** True when the status line is a problem (drawn in the warning colour). */
  warn: boolean;
  /** Why the action is blocked, or null. */
  blocked: boolean;
  needsCode: boolean;
  /** True while connecting. */
  busy: boolean;
  /** Room status from a LAN host, for the join addresses. */
  info: RoomInfo | null;
  onSubmit: () => void;
  onBack: () => void;
}

/**
 * The "Open room" / "Join room" form: name, room code (join only), status line, the LAN addresses a
 * host can share, the private-room choice on the game server, and the submit and back buttons. It holds no state of its own.
 * @param props Field values, status and handlers.
 */
export function JoinForm({ mode, web, cloud, listed, onListed, name, onName, roomCode, onRoomCode, status, warn, blocked, needsCode, busy, info, onSubmit, onBack }: JoinFormProps) {
  return (
    <main className="flex h-full flex-col items-center justify-center overflow-y-auto bg-ink-950 px-4 py-4 short:py-1">
      <Panel title={mode === 'host' ? 'Open room' : 'Join room'} className="slam-in w-full max-w-3xl">
        <form
          className="grid gap-5 p-5 short:gap-3 short:p-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!blocked && !needsCode && !busy) onSubmit();
          }}
        >
          <div className="flex flex-col gap-3 short:gap-2">
            <label className="flex flex-col gap-1 font-stat text-sm font-semibold uppercase tracking-widest text-bone-dim">
              Your name
              <input autoFocus value={name} maxLength={NET.nameMaxLength} onChange={(e) => onName(e.target.value)} placeholder="Player" className={FIELD} />
            </label>
            {mode === 'join' && (
              <label className="flex flex-col gap-1 font-stat text-sm font-semibold uppercase tracking-widest text-bone-dim">
                Room code
                <input
                  required
                  autoComplete="off"
                  value={roomCode}
                  maxLength={NET.roomCodeLength}
                  onChange={(e) => onRoomCode(e.target.value.toUpperCase())}
                  placeholder="ABCD"
                  className={`${FIELD} uppercase tracking-[0.3em]`}
                />
              </label>
            )}
            <p role="status" className={`font-stat text-lg leading-tight ${warn ? 'text-hazard' : 'text-bone-dim'}`}>
              {status}
            </p>
          </div>
          <div className="flex flex-col justify-center gap-3 short:gap-2">
            {mode === 'host' && cloud && (
              <label className="flex cursor-pointer items-start gap-2 font-stat text-base leading-snug text-bone">
                <input type="checkbox" checked={!listed} onChange={(e) => onListed(!e.target.checked)} className="mt-1 size-5 accent-hazard" />
                <span>
                  Private room
                  <span className="block text-bone-dim">Hidden from Browse rooms. Only people with the code can join.</span>
                </span>
              </label>
            )}
            {mode === 'host' && web && (
              <p className="font-stat text-base text-bone-dim">
                You run the game in this tab, so keep it open. Needs about 3 Mbit/s upload for each friend you invite.
              </p>
            )}
            {mode === 'host' && !blocked && info && info.joinUrls.length > 0 && (
              <div className="font-stat text-base text-bone-dim">
                <p>Friends on the same Wi-Fi open:</p>
                <ul className="mt-1 space-y-0.5">
                  {info.joinUrls.slice(0, 2).map((u) => (
                    <li key={u} className="select-all break-all font-extrabold text-bone">
                      {u}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex flex-wrap gap-3 short:gap-2">
              <Button type="submit" variant="primary" disabled={blocked || needsCode || busy}>
                {busy ? 'Connecting...' : mode === 'host' ? 'Open room' : 'Join room'}
              </Button>
              <Button onClick={onBack}>Back</Button>
            </div>
          </div>
        </form>
      </Panel>
    </main>
  );
}
