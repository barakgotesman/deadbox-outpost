import { COMBO, PLAYER, WEAPONS, WEAPON_ORDER, type WeaponId } from '../../../shared/config/game';
import type { GameState, Player } from '../../../shared/state/types';
import type { HudSnapshot, ScoreRow } from './types';

/**
 * Ammo label for a weapon.
 * @param p The player.
 * @param id Weapon.
 */
function ammoText(p: Player, id: WeaponId): string {
  return WEAPONS[id].startAmmo === null ? 'INF' : String(Math.max(0, Math.round(p.ammo[id])));
}

/**
 * Ammo as a fraction of the weapon cap.
 * @param p The player.
 * @param id Weapon.
 * @returns 0..1, or null when the weapon has infinite ammo.
 */
function ammoFraction(p: Player, id: WeaponId): number | null {
  const max = WEAPONS[id].maxAmmo;
  return max === null ? null : Math.min(1, p.ammo[id] / max);
}

/**
 * The player a downed player watches: the first one still up (the camera follows the same rule).
 * @param state Game state.
 * @param localId The downed player's id.
 */
export function spectateTarget(state: GameState, localId: number): Player | null {
  const me = state.players.find((p) => p.id === localId);
  if (me && me.hp > 0) return me;
  return state.players.find((p) => p.hp > 0) ?? null;
}

/**
 * Builds the small, presentation-friendly snapshot the React HUD renders. Used by both the local
 * session (reading its own simulation) and the remote session (reading the latest host snapshot).
 * @param state Game state to read (not mutated).
 * @param localId Id of the player this screen belongs to.
 * @param nameOf Display name of a player id.
 * @param notice Banner text to show, or null.
 * @param link Network state of this screen's own connection (always fine in a local game).
 * @param waitingFor Teammate who is away, or null.
 */
export function buildHudSnapshot(
  state: GameState,
  localId: number,
  nameOf: (id: number) => string,
  notice: string | null,
  link: HudSnapshot['link'] = 'ok',
  waitingFor: HudSnapshot['waitingFor'] = null,
): HudSnapshot {
  const me = state.players.find((p) => p.id === localId) ?? state.players[0];
  const localAlive = me.hp > 0;
  const watched = localAlive ? null : spectateTarget(state, me.id);
  const scoreboard: ScoreRow[] = state.players
    // Empty slots (never joined) are not shown; players who left stay listed with their score.
    .filter((p) => p.connected || p.score > 0 || p.kills > 0)
    .map((p) => ({
      id: p.id,
      name: nameOf(p.id),
      score: p.score,
      kills: p.kills,
      hp: p.hp,
      maxHp: PLAYER.maxHp,
      alive: p.hp > 0,
      connected: p.connected,
      isLocal: p.id === me.id,
    }));
  return {
    score: me.score,
    kills: me.kills,
    multiplier: me.combo.multiplier,
    streak: me.combo.streak,
    comboFraction: Math.min(1, me.combo.timer / COMBO.window),
    hp: me.hp,
    maxHp: PLAYER.maxHp,
    weapon: WEAPONS[me.weapon].label,
    ammo: ammoText(me, me.weapon),
    slots: WEAPON_ORDER.map((id, i) => ({
      id,
      key: i + 1,
      label: WEAPONS[id].label,
      unlocked: me.unlocked.includes(id),
      active: me.weapon === id,
      ammo: ammoText(me, id),
      ammoFraction: ammoFraction(me, id),
    })),
    notice,
    gameOver: state.gameOver,
    seconds: state.time,
    localId: me.id,
    localAlive,
    spectating: watched ? nameOf(watched.id) : null,
    bleedSeconds: me.downed ? Math.ceil(me.bleed) : 0,
    reviveProgress: me.downed ? me.reviveProgress : 0,
    scoreboard,
    waitingFor,
    link,
  };
}
