import { ARENA_HALF_SIZE } from '../config/game';
import { PING } from '../config/ping';
import type { GameState, Player, PingCommand } from '../state/types';

/**
 * Handles one player's ping request for this tick. A ping becomes a `ping` event that every client turns into a
 * marker; it changes no game state except the sender's cooldown. It only means something in co-op (a lone player
 * has nobody to tell), and a player who is down may still call for help.
 * @param state Game state (an event may be added).
 * @param p The sender.
 * @param cmd Their request this tick, if any (a one-shot; the host never repeats it).
 * @param dt Tick length.
 */
export function applyPing(state: GameState, p: Player, cmd: PingCommand | null | undefined, dt: number): void {
  const wait = Math.max(0, (p.pingCooldown ?? 0) - dt);
  p.pingCooldown = wait;
  if (!cmd || wait > 0 || !p.connected || (p.hp <= 0 && !p.downed)) return;
  if (!Number.isFinite(cmd.x) || !Number.isFinite(cmd.z)) return;
  let others = 0;
  for (const o of state.players) if (o.connected && o.id !== p.id) others++;
  if (others === 0) return;
  p.pingCooldown = PING.cooldownSec;
  // The point is clamped to the arena: a client may not place a marker out in the void.
  const x = Math.max(-ARENA_HALF_SIZE, Math.min(ARENA_HALF_SIZE, cmd.x));
  const z = Math.max(-ARENA_HALF_SIZE, Math.min(ARENA_HALF_SIZE, cmd.z));
  state.events.push({ type: 'ping', player: p.id, kind: cmd.kind, x, z });
}
