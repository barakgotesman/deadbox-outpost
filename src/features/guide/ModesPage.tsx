import { REVIVE } from '../../../shared/config/game';
import { NET } from '../../../shared/config/net';
import { Badge, Section } from './GuideBits';

/**
 * "Game modes": what you can play today (Classic, LAN co-op) and what is planned (Defence, difficulty levels).
 * Planned things are labelled as such so the page never promises more than the game does.
 */
export function ModesPage() {
  return (
    <>
      <Section title="Classic">
        <p>
          <Badge>Playable</Badge>
        </p>
        <p>
          The core mode: one open arena, one life, and a horde that never stops growing. Move, aim and shoot, chain kills into a combo and unlock heavier guns.
          Nothing ends the run except running out of health, so the goal is simply to beat your own best score.
        </p>
        <p className="text-bone-dim">Your run is saved automatically. Quit from the pause menu and pick Continue on the main menu to carry on.</p>
      </Section>

      <Section title="LAN co-op">
        <p>
          <Badge>Playable</Badge>
        </p>
        <p>
          Up to {NET.maxPlayers} players on the same Wi-Fi or local network face the same horde. One player opens a room from the main menu (Co-op, then Open room) and
          shares the room code; everyone else chooses Join a room and types it. The host starts the match from the lobby.
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <b>Score:</b> everyone keeps their own score, kills, combo and unlocks.
          </li>
          <li>
            <b>Friendly fire:</b> off. Shots pass through teammates.
          </li>
          <li>
            <b>Revive:</b> a downed player stays on the field. A teammate standing close for {REVIVE.durationSec} seconds brings them back with part of their
            health, once per run each. If they wait too long they bleed out.
          </li>
          <li>
            <b>Difficulty:</b> more players means a bigger horde.
          </li>
          <li>
            <b>The match ends</b> when every player is down.
          </li>
        </ul>
        <p className="text-bone-dim">Internet play is not supported: everyone must be on the same local network.</p>
      </Section>

      <Section title="Defence">
        <p>
          <Badge tone="soon">Planned</Badge>
        </p>
        <p>
          An idea for a later mode: protect a base using barricades and automatic machine-gun and mortar turrets instead of roaming the arena. It is not in the
          game yet, and what exactly it will include is still undecided.
        </p>
      </Section>

      <Section title="Difficulty levels">
        <p>
          <Badge tone="soon">Planned</Badge>
        </p>
        <p>
          Beginner, Intermediate, Expert and Nightmare are planned for each map. Today there is a single difficulty that ramps up as you survive.
        </p>
      </Section>
    </>
  );
}
