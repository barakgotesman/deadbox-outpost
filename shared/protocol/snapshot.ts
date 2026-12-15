import { ENEMY_KIND_ORDER, type SnapshotMessage } from './messages';
import type { GameEvent, GameState } from '../state/types';

/**
 * Rounds to centimetres: smaller messages, and far more precision than anyone can see.
 * @param v Value in meters (or any unit).
 */
function r2(v: number): number {
  return Math.round(v * 100) / 100;
}

/**
 * Builds a full authoritative snapshot of the world for clients.
 * @param state Current game state (not mutated).
 * @param events Gameplay events since the previous snapshot.
 * @param away Ids of players who are not sending input right now.
 */
export function encodeSnapshot(state: GameState, events: readonly GameEvent[], away: ReadonlySet<number> = new Set()): SnapshotMessage {
  return {
    t: 'snap',
    tick: state.tick,
    time: r2(state.time),
    over: state.gameOver,
    players: state.players.map((p) => ({
      id: p.id,
      connected: p.connected,
      hp: p.hp,
      x: r2(p.x),
      z: r2(p.z),
      dirX: r2(p.dirX),
      dirZ: r2(p.dirZ),
      weapon: p.weapon,
      ammo: { ...p.ammo },
      score: p.score,
      kills: p.kills,
      combo: { streak: p.combo.streak, timer: r2(p.combo.timer), multiplier: p.combo.multiplier },
      unlocked: [...p.unlocked],
      downed: p.downed,
      bleed: r2(p.bleed),
      revive: r2(p.reviveProgress),
      revivesLeft: p.revivesLeft,
      away: away.has(p.id),
    })),
    // `charge` is the blink / throw wind-up time left, which drives the strobe and the arms-up pose.
    zombies: state.zombies.map((z) => [z.id, ENEMY_KIND_ORDER.indexOf(z.kind), r2(z.x), r2(z.z), z.hp, r2(z.telegraph)]),
    projectiles: state.projectiles.map((p) => [p.id, r2(p.x), r2(p.z), r2(p.vx), r2(p.vz), p.radius]),
    barrels: state.barrels.map((b) => ({ id: b.id, x: r2(b.x), z: r2(b.z), hp: b.hp, fuse: r2(b.fuse) })),
    pickups: state.pickups.map((p) => ({
      id: p.id,
      x: r2(p.x),
      z: r2(p.z),
      life: r2(p.life),
      ...(p.kind ? { kind: p.kind } : {}),
      ...(p.value !== undefined ? { value: p.value } : {}),
      ...(p.item ? { item: p.item } : {}),
    })),
    events: events.map((e) => ({ ...e })),
  };
}
