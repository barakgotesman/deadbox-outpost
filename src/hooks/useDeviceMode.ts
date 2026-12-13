import { useEffect, useState } from 'react';

/** What kind of device and orientation the game is running on. */
export interface DeviceMode {
  /** True on touch-first devices (phones, tablets): coarse pointer and touch points. */
  isTouch: boolean;
  /** True while the viewport is taller than it is wide. */
  isPortrait: boolean;
}

/**
 * Reads the current device mode from the browser.
 * @returns Current mode (a desktop default when `window` is unavailable).
 */
function readMode(): DeviceMode {
  if (typeof window === 'undefined') return { isTouch: false, isPortrait: false };
  // Dev-only escape hatch (`?touch=1`) so touch controls can be tried with a mouse on a desktop.
  const forced = import.meta.env.DEV && new URLSearchParams(window.location.search).has('touch');
  return {
    isTouch: forced || (window.matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0),
    isPortrait: window.innerHeight > window.innerWidth,
  };
}

/**
 * Tracks touch capability and screen orientation, updating on rotate and resize.
 * Used by the app shell (rotate gate) and the game screen (touch controls), so it lives in hooks/.
 * @returns The live device mode.
 */
export function useDeviceMode(): DeviceMode {
  const [mode, setMode] = useState<DeviceMode>(readMode);

  useEffect(() => {
    /** Re-reads the mode and only updates state when it changed. */
    const update = (): void => {
      const next = readMode();
      setMode((prev) => (prev.isTouch === next.isTouch && prev.isPortrait === next.isPortrait ? prev : next));
    };
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  return mode;
}
