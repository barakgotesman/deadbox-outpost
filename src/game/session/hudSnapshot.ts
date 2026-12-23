import { BARREL_BUILD, BUILD_ORDER, DEFENCE, STRUCTURES } from '../../../shared/config/defence';
import { COMBO, PLAYER, WEAPONS, WEAPON_ORDER, type WeaponId } from '../../../shared/config/game';
import type { GameState, Player } from '../../../shared/state/types';
import { LOCAL_NET } from './netStatus';
import type { DefenceHud, HudSnapshot, ScoreRow } from './types';

/** Online-only extras for the HUD snapshot; a local game passes none. */
export interface HudExtras {
  /** This screen's own link to the host. */
  net?: HudSnapshot['net'];
  /** Teammate who is away, or null. */
  waitingFor?: HudSnapshot['waitingFor'];
  /** Recent join / leave notes. */
  presence?: HudSnapshot['presence'];
  /** Scoreboard status of a teammate (idle or dropped). */
  presenceOf?: (id: number) => ScoreRow['presence'];
  /** Defence: enemies hit the base recently (drives the warning). */
  baseUnderAttack?: boolean;
}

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
 * Defence-only HUD data: wave progress, base condition and what the local player can afford to build.
 * @param state Game state (Defence).
 * @param me The local player.
 * @param baseUnderAttack Whether enemies hit the base recently.
 * @returns The Defence HUD block, or null in Classic.
 */
function defenceHud(state: GameState, me: Player, baseUnderAttack: boolean): DefenceHud | null {
  if (state.mode !== 'defence' || !state.wave || !state.base) return null;
  return {
    wave: state.wave.number,
    phase: state.wave.phase,
    countdown: state.wave.phase === 'build' ? Math.max(0, Math.ceil(state.wave.timer)) : 0,
    remaining: state.wave.phase === 'combat' ? state.wave.toSpawn + state.zombies.length : 0,
    baseFraction: Math.max(0, Math.min(1, state.base.hp / state.base.maxHp)),
    baseUnderAttack,
    respawnSeconds: me.hp > 0 ? 0 : Math.max(1, Math.ceil(me.respawnTimer || DEFENCE.respawnSeconds)),
    options: BUILD_ORDER.map((kind) => {
      const def = kind === 'barrel' ? BARREL_BUILD : STRUCTURES[kind];
      const stock = me.buildStock?.[kind] ?? 0;
      return { kind, label: def.label, cost: def.cost, stock, affordable: stock > 0 || me.money >= def.cost };
    }),
  };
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
 * @param extras Online-only and Defence-only extras.
 */
export function buildHudSnapshot(
  state: GameState,
  localId: number,
  nameOf: (id: number) => string,
  notice: string | null,
  extras: HudExtras = {},
): HudSnapshot {
  const me = state.players.find((p) => p.id === localId) ?? state.players[0];
  const localAlive = me.hp > 0;
  // A downed player stays on their own body; only one who is out for good watches a teammate.
  const watched = localAlive || me.downed ? null : spectateTarget(state, me.id);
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
      presence: extras.presenceOf?.(p.id) ?? 'here',
    }));
  return {
    mode: state.mode,
    difficulty: state.difficulty,
    money: me.money,
    defence: defenceHud(state, me, extras.baseUnderAttack ?? false),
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
    localDowned: me.downed && !localAlive,
    spectating: watched ? nameOf(watched.id) : null,
    bleedSeconds: me.downed ? Math.ceil(me.bleed) : 0,
    reviveProgress: me.downed ? me.reviveProgress : 0,
    scoreboard,
    waitingFor: extras.waitingFor ?? null,
    net: extras.net ?? LOCAL_NET,
    presence: extras.presence ?? [],
  };
}
