/**
 * How rooms are reached by default: `lan` when this page is served by a LAN host process (one room,
 * found by its address), `cloud` when this build knows a cloud room server and it answers (rooms live
 * there, joined by code), `web` otherwise: a plain static site where the host's own browser runs the
 * room and friends join by code over WebRTC. `checking` until enough is known.
 */
export type Backend = 'checking' | 'lan' | 'cloud' | 'web';

/**
 * The default backend from what is known: a LAN host serving the page wins, then a healthy cloud
 * server, then peer-to-peer rooms in the browser.
 * @param lan LAN host found (null while unknown).
 * @param cloud Cloud server up (null while unknown).
 * @returns The backend, or `checking` until the answer is certain.
 */
export function pickBackend(lan: boolean | null, cloud: boolean | null): Backend {
  if (lan === true) return 'lan';
  if (lan === null || cloud === null) return 'checking';
  return cloud ? 'cloud' : 'web';
}
