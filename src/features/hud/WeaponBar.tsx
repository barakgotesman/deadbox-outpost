import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { WEAPON_ORDER, type WeaponId } from '../../../shared/config/game';
import { cycleWeapon } from '../../../shared/engine/weaponCycle';
import type { HudSnapshot, WeaponSlot } from '../../game/session/LocalSession';
import { GunIcon } from './GunIcon';

/** Horizontal drag (px) that counts as a swipe over the bar. */
const SWIPE_DISTANCE = 36;

/** Props for {@link WeaponBar}. */
interface WeaponBarProps {
  snap: HudSnapshot;
  /** Called to equip a weapon (tap or swipe). When omitted the bar is a plain, non-interactive display. */
  onSelect?: (id: WeaponId) => void;
}

/** Props for {@link WeaponCard}. */
interface WeaponCardProps {
  slot: WeaponSlot;
  interactive: boolean;
  onSelect?: (id: WeaponId) => void;
}

/**
 * One weapon card: the gun's 2D image, its slot key and its ammo. Locked guns show a dark silhouette.
 * @param props Slot data and handlers.
 */
function WeaponCard({ slot, interactive, onSelect }: WeaponCardProps) {
  const low = slot.ammoFraction !== null && slot.ammoFraction < 0.2;
  return (
    <button
      type="button"
      // aria-disabled (not `disabled`) so a swipe that starts on a locked card still reaches the bar.
      aria-disabled={!interactive || !slot.unlocked}
      onClick={() => {
        if (interactive && slot.unlocked) onSelect?.(slot.id);
      }}
      aria-label={`${slot.label}${slot.unlocked ? '' : ' (locked)'}`}
      aria-pressed={slot.active}
      className={[
        'relative flex flex-col items-center rounded-lg border-2 px-2 pb-1 pt-1.5 transition-transform',
        interactive ? 'h-[76px] w-[104px]' : 'h-[62px] w-[88px]',
        slot.active
          ? 'scale-105 border-amber-300 bg-black/75 shadow-[0_0_14px_rgba(251,191,36,0.55)]'
          : 'border-white/20 bg-black/45',
        slot.unlocked ? '' : 'opacity-60',
      ].join(' ')}
    >
      <span className="absolute left-1.5 top-0.5 font-mono text-[10px] font-bold text-white/70">{slot.key}</span>
      <GunIcon weapon={slot.id} silhouette={!slot.unlocked} className="h-8 w-full" />
      {slot.unlocked ? (
        <>
          <span className={`font-mono text-xs font-black ${low ? 'text-red-400' : 'text-white'}`}>
            {slot.ammoFraction === null ? '∞' : slot.ammo}
          </span>
          {slot.ammoFraction !== null && (
            <span className="mt-0.5 h-1 w-full overflow-hidden rounded bg-white/20">
              <span
                className={`block h-full ${low ? 'bg-red-500' : 'bg-amber-300'}`}
                style={{ width: `${Math.round(slot.ammoFraction * 100)}%` }}
              />
            </span>
          )}
        </>
      ) : (
        <span className="font-mono text-[10px] font-bold text-white/60">LOCKED</span>
      )}
    </button>
  );
}

/**
 * Bottom-centre weapon bar of gun cards. On touch devices the cards are large tap targets and the
 * whole bar can be swiped left or right to cycle through the unlocked guns.
 * @param props Snapshot and optional select handler.
 */
export function WeaponBar({ snap, onSelect }: WeaponBarProps) {
  const interactive = onSelect !== undefined;
  const swipeStart = useRef<number | null>(null);
  const swiped = useRef(false);

  /**
   * Remembers where a swipe may start.
   * @param e Pointer event.
   */
  const onPointerDown = (e: ReactPointerEvent): void => {
    swipeStart.current = e.clientX;
    swiped.current = false;
  };

  /**
   * Cycles the weapon once the finger has dragged far enough sideways.
   * @param e Pointer event.
   */
  const onPointerMove = (e: ReactPointerEvent): void => {
    if (!onSelect || swipeStart.current === null || swiped.current) return;
    const dx = e.clientX - swipeStart.current;
    if (Math.abs(dx) < SWIPE_DISTANCE) return;
    swiped.current = true;
    const unlocked = snap.slots.filter((s) => s.unlocked).map((s) => s.id);
    const current = snap.slots.find((s) => s.active)?.id ?? 'pistol';
    // Swiping left goes to the next gun, right to the previous one (like paging a carousel).
    onSelect(cycleWeapon(WEAPON_ORDER, unlocked, current, dx < 0 ? 1 : -1));
  };

  /** Ends a swipe gesture. */
  const onPointerEnd = (): void => {
    swipeStart.current = null;
  };

  /**
   * Stops the tap that ends a swipe from also selecting the card under the finger.
   * @param e Click event captured before it reaches a card.
   */
  const onClickCapture = (e: { stopPropagation: () => void }): void => {
    if (swiped.current) {
      e.stopPropagation();
      swiped.current = false;
    }
  };

  return (
    <div
      className={`absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 gap-2 ${interactive ? '' : 'pointer-events-none'}`}
      style={{ touchAction: 'none' }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onClickCapture={onClickCapture}
    >
      {snap.slots.map((slot) => (
        <WeaponCard key={slot.id} slot={slot} interactive={interactive} onSelect={onSelect} />
      ))}
    </div>
  );
}
