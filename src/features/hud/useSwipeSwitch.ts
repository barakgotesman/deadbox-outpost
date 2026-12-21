import { useRef, type PointerEvent as ReactPointerEvent } from 'react';

/** Horizontal drag (px) that counts as a swipe. */
const SWIPE_DISTANCE = 28;
/** A press that moves less than this (px) is a tap. */
const TAP_SLOP = 10;

/** Pointer handlers to spread on the swipeable element. */
export interface SwipeHandlers {
  onPointerDown: (e: ReactPointerEvent) => void;
  onPointerMove: (e: ReactPointerEvent) => void;
  onPointerUp: (e: ReactPointerEvent) => void;
  onPointerCancel: () => void;
}

/**
 * Turns pointer gestures into "next" and "previous" steps: swiping left pages forward, swiping right pages
 * back, and a tap goes forward. A step fires as soon as the drag is long enough, so the change happens under
 * the finger, and only once per drag.
 * @param onStep Called with +1 (next) or -1 (previous).
 * @returns Pointer handlers for the element.
 */
export function useSwipeSwitch(onStep: (direction: 1 | -1) => void): SwipeHandlers {
  const startX = useRef<number | null>(null);
  const swiped = useRef(false);
  return {
    onPointerDown: (e) => {
      startX.current = e.clientX;
      swiped.current = false;
      // Keep receiving moves if the finger slides off the element.
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e) => {
      if (startX.current === null || swiped.current) return;
      const dx = e.clientX - startX.current;
      if (Math.abs(dx) < SWIPE_DISTANCE) return;
      swiped.current = true;
      onStep(dx < 0 ? 1 : -1);
    },
    onPointerUp: (e) => {
      if (startX.current !== null && !swiped.current && Math.abs(e.clientX - startX.current) < TAP_SLOP) onStep(1);
      startX.current = null;
    },
    onPointerCancel: () => {
      startX.current = null;
    },
  };
}
