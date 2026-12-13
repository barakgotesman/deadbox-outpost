import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { WEAPON_ORDER, type WeaponId } from '../../../shared/config/game';
import { cycleWeapon } from '../../../shared/engine/weaponCycle';
import type { HudSnapshot, WeaponSlot } from '../../game/session/LocalSession';
import { GunIcon } from './GunIcon';

/** Horizontal drag (px) that counts as a swipe. */
const SWIPE_DISTANCE = 28;
/** Movement (px) below which a press-and-release counts as a tap. */
const TAP_SLOP = 10;

/** Props for {@link WeaponBar}. */
interface WeaponBarProps {
  snap: HudSnapshot;
  /** Called to equip a weapon. When provided (touch play) the bar becomes one compact swipe/tap chip. */
  onSelect?: (id: WeaponId) => void;
}

/**
 * Ammo label for a slot.
 * @param slot Weapon slot.
 */
function ammoLabel(slot: WeaponSlot): string {
  return slot.ammoFraction === null ? '∞' : slot.ammo;
}

/**
 * One desktop weapon card: gun image, slot key and ammo. Locked guns show a dark silhouette.
 * @param props The slot to show.
 */
function WeaponCard({ slot }: { slot: WeaponSlot }) {
  const low = slot.ammoFraction !== null && slot.ammoFraction < 0.2;
  return (
    <div
      className={[
        'relative flex h-[62px] w-[88px] flex-col items-center rounded-lg border-2 px-2 pb-1 pt-1.5',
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
          <span className={`font-mono text-xs font-black ${low ? 'text-red-400' : 'text-white'}`}>{ammoLabel(slot)}</span>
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
    </div>
  );
}

/**
 * Touch weapon switcher: a single small chip that shows only the gun in hand. Swipe it left or right
 * (or tap it) to change guns; dots underneath show how many are unlocked. This keeps the screen free.
 * @param props Snapshot and select handler.
 */
function CompactSwitcher({ snap, onSelect }: { snap: HudSnapshot; onSelect: (id: WeaponId) => void }) {
  const startX = useRef<number | null>(null);
  const swiped = useRef(false);
  const active = snap.slots.find((s) => s.active) ?? snap.slots[0];
  const unlocked = snap.slots.filter((s) => s.unlocked).map((s) => s.id);
  const low = active.ammoFraction !== null && active.ammoFraction < 0.2;

  /**
   * Switches weapon.
   * @param direction +1 for the next gun, -1 for the previous one.
   */
  const go = (direction: 1 | -1): void => {
    onSelect(cycleWeapon(WEAPON_ORDER, unlocked, active.id, direction));
  };

  /**
   * Starts tracking a press.
   * @param e Pointer event.
   */
  const onPointerDown = (e: ReactPointerEvent): void => {
    startX.current = e.clientX;
    swiped.current = false;
    // Keep receiving moves if the finger slides off the chip.
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  /**
   * Switches once per drag as soon as it is long enough, so the gun changes under the finger.
   * @param e Pointer event.
   */
  const onPointerMove = (e: ReactPointerEvent): void => {
    if (startX.current === null || swiped.current) return;
    const dx = e.clientX - startX.current;
    if (Math.abs(dx) < SWIPE_DISTANCE) return;
    swiped.current = true;
    // Swiping left pages to the next gun, right to the previous one.
    go(dx < 0 ? 1 : -1);
  };

  /**
   * Ends the gesture; a press that barely moved is a tap and goes to the next gun.
   * @param e Pointer event.
   */
  const onPointerUp = (e: ReactPointerEvent): void => {
    if (startX.current !== null && !swiped.current && Math.abs(e.clientX - startX.current) < TAP_SLOP) go(1);
    startX.current = null;
  };

  return (
    // The padding enlarges the touch area well beyond the visible chip so swipes are easy to land.
    <div
      role="button"
      aria-label={`${active.label}, ${ammoLabel(active)} ammo. Swipe or tap to change weapon`}
      className="absolute bottom-0 left-1/2 z-20 -translate-x-1/2 px-6 pb-2 pt-4"
      style={{ touchAction: 'none' }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        startX.current = null;
      }}
    >
      <div className="flex w-[92px] flex-col items-center rounded-lg border-2 border-amber-300/80 bg-black/70 px-2 pb-1 pt-1">
        <GunIcon weapon={active.id} className="h-7 w-full" />
        <span className={`font-mono text-xs font-black leading-tight ${low ? 'text-red-400' : 'text-white'}`}>
          {ammoLabel(active)}
        </span>
      </div>
      <div className="mt-1 flex justify-center gap-1.5" aria-hidden="true">
        {snap.slots.map((s) => (
          <span
            key={s.id}
            className={[
              'h-1.5 w-1.5 rounded-full',
              s.active ? 'bg-amber-300' : s.unlocked ? 'bg-white/60' : 'bg-white/20',
            ].join(' ')}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * Weapon HUD. Desktop: a row of display-only gun cards (keys 1-4 switch). Touch: one compact chip
 * with the held gun that you swipe or tap to change.
 * @param props Snapshot and optional select handler (given on touch devices).
 */
export function WeaponBar({ snap, onSelect }: WeaponBarProps) {
  if (onSelect) return <CompactSwitcher snap={snap} onSelect={onSelect} />;
  return (
    <div className="pointer-events-none absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 gap-2">
      {snap.slots.map((slot) => (
        <WeaponCard key={slot.id} slot={slot} />
      ))}
    </div>
  );
}
