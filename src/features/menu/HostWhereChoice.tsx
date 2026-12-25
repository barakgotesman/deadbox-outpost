import type { KeyboardEvent } from 'react';
import { RoomKindBadge } from '../online/RoomKindBadge';
import { roomKindInfo, type HostOption, type RoomKind } from '../online/roomKind';

/** One line on what each room type is good for, shorter than the full explanation. */
const PITCH: Readonly<Record<RoomKind, string>> = {
  cloud: 'Friends join from anywhere with your code. Runs on our server in Europe, so nobody has to keep a tab open for the others.',
  p2p: 'The game server is offline, so the room runs in your tab. Keep it open while you play.',
  lan: 'Friends on the same Wi-Fi join this computer. No internet needed.',
};

/** Props for {@link HostWhereChoice}. */
interface HostWhereChoiceProps {
  options: readonly HostOption[];
  value: RoomKind | null;
  onChange: (kind: RoomKind) => void;
}

/**
 * The Room tab of Host a game: one card per room type (Cloud or peer-to-peer, and LAN). A card this page
 * cannot use is shown disabled with the reason, so the player knows the option exists and what it needs.
 * @param props The options, the selected room type and the change handler.
 */
export function HostWhereChoice({ options, value, onChange }: HostWhereChoiceProps) {
  const usable = options.filter((o) => o.available);

  /**
   * Arrow keys move between the usable cards (radio group pattern).
   * @param e Keydown event on the group.
   */
  const onKey = (e: KeyboardEvent<HTMLDivElement>): void => {
    const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!dir || usable.length < 2) return;
    e.preventDefault();
    const i = Math.max(0, usable.findIndex((o) => o.kind === value));
    const next = usable[(i + dir + usable.length) % usable.length];
    onChange(next.kind);
    e.currentTarget.querySelector<HTMLElement>(`[data-kind="${next.kind}"]`)?.focus();
  };

  return (
    <div role="radiogroup" aria-label="Where to host" className="grid h-full gap-3 sm:grid-cols-2 short:gap-2" onKeyDown={onKey}>
      {options.map((o) => {
        const selected = o.available && o.kind === value;
        return (
          <button
            key={o.kind}
            type="button"
            role="radio"
            data-kind={o.kind}
            aria-checked={selected}
            aria-disabled={!o.available}
            tabIndex={selected || (value === null && o === usable[0]) ? 0 : -1}
            onClick={() => o.available && onChange(o.kind)}
            className={`flex flex-col gap-2 border-[3px] p-3 text-left shadow-crate transition-[transform,box-shadow] focus-visible:outline-bone short:gap-1 short:p-2 ${
              !o.available
                ? 'cursor-not-allowed border-ink-700 bg-ink-900 opacity-70 shadow-none'
                : selected
                  ? 'cursor-pointer border-hazard bg-ink-700 active:translate-y-[3px] active:shadow-crate-in'
                  : 'cursor-pointer border-black bg-ink-800 hover:border-bone-dim active:translate-y-[3px] active:shadow-crate-in'
            }`}
          >
            <span className="flex items-center gap-2">
              <RoomKindBadge kind={o.kind} />
              <span className="font-display text-base uppercase tracking-wide text-hazard">{roomKindInfo(o.kind).title}</span>
            </span>
            <span className="font-stat text-sm leading-snug text-bone">{o.available ? PITCH[o.kind] : o.reason}</span>
          </button>
        );
      })}
    </div>
  );
}
