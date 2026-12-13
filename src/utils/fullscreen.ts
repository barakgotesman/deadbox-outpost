/** Safari (desktop and iPad) still exposes the Fullscreen API under a webkit prefix on some versions. */
type FullscreenElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };
type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};
/** Screen orientation lock is missing from some TypeScript DOM typings, so describe it here. */
type LockableOrientation = ScreenOrientation & { lock?: (orientation: 'landscape') => Promise<void> };

/**
 * True when the page can enter fullscreen. iPhone Safari has no Fullscreen API for ordinary pages
 * (only for video), so this is false there; the player must use "Add to Home Screen" instead.
 */
export function canFullscreen(): boolean {
  const el = document.documentElement as FullscreenElement;
  return typeof el.requestFullscreen === 'function' || typeof el.webkitRequestFullscreen === 'function';
}

/** True while the page is fullscreen (standard or webkit-prefixed). */
export function isFullscreen(): boolean {
  const doc = document as FullscreenDocument;
  return Boolean(document.fullscreenElement ?? doc.webkitFullscreenElement);
}

/**
 * Enters fullscreen, falling back to the webkit-prefixed call for Safari. Must run inside a user gesture.
 * Also tries a landscape lock, which is best-effort (unsupported on iOS and desktop).
 * @returns True if fullscreen was entered, false if it is unsupported or was denied.
 */
export async function enterFullscreen(): Promise<boolean> {
  const el = document.documentElement as FullscreenElement;
  try {
    if (el.requestFullscreen) await el.requestFullscreen();
    else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
    else return false;
  } catch (e) {
    console.warn('Fullscreen was denied', e);
    return false;
  }
  try {
    await (screen.orientation as LockableOrientation | undefined)?.lock?.('landscape');
  } catch {
    // Orientation lock is optional; the player can still rotate by hand.
  }
  return true;
}

/**
 * True on an iPhone or iPad browser tab that is not yet running as an installed home-screen app.
 * Those browsers cannot enter fullscreen from a page, so the UI should suggest installing instead.
 */
export function needsHomeScreenInstall(): boolean {
  const ua = navigator.userAgent;
  // iPadOS 13+ reports itself as a Mac, so detect it by touch support.
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return ios && !standalone && !canFullscreen();
}

/** Leaves fullscreen (standard or webkit-prefixed). */
export async function exitFullscreen(): Promise<void> {
  const doc = document as FullscreenDocument;
  try {
    if (document.exitFullscreen) await document.exitFullscreen();
    else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
  } catch (e) {
    console.warn('Could not leave fullscreen', e);
  }
}

/** Toggles fullscreen; call from a click or key handler. */
export async function toggleFullscreen(): Promise<void> {
  if (isFullscreen()) await exitFullscreen();
  else await enterFullscreen();
}
