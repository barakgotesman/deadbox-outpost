/**
 * Developer URL flags, read once when the page loads (client-side navigation drops the query string, so reading
 * them later would lose them). They only work in development builds; in production every flag is false.
 *
 * - `?debug` : show the performance overlay (FPS, draw calls, entity and pool counts) over the game.
 * - `?money` : every player always has plenty of money, to test building in Defence mode.
 * - `?hurt`  : a new Defence run starts with the base and every structure badly damaged, to check the damage visuals.
 */
const params = import.meta.env.DEV && typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;

/** Developer flags taken from the URL the page was opened with. */
export const DEV_FLAGS = {
  /** Show the developer performance overlay while playing. */
  debug: params?.has('debug') ?? false,
  /** Keep every player's money topped up so nothing costs anything (Defence testing). */
  infiniteMoney: params?.has('money') ?? false,
  /** Start Defence runs with the base and structures badly damaged. */
  hurt: params?.has('hurt') ?? false,
} as const;

/** Money level kept by the `?money` flag. */
export const DEV_MONEY = 99999;
