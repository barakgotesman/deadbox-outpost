import { BARREL_BUILD, DEFENCE, STRUCTURES } from '../../../shared/config/defence';
import { REVIVE } from '../../../shared/config/game';
import { NET } from '../../../shared/config/net';
import { Badge, Section } from './GuideBits';

/**
 * "Game modes": what you can play today (Classic, Defence, difficulty levels, LAN co-op in Classic) and what is planned
 * (Defence over LAN). Planned things are labelled as such so the page never promises more than the game does.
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

      <Section title="Defence">
        <p>
          <Badge>Playable</Badge>
        </p>
        <p>
          Hold a fortified outpost in the middle of the map. Zombies come in numbered waves and march on your base. If the base falls, the game is over, so you
          fight, earn money and build defences between and during waves. Dying does not end the run: you come back at the base after {DEFENCE.respawnSeconds} seconds.
        </p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <b>Waves:</b> each wave is bigger than the last and brings tougher enemies. Between waves there is a short build break ({DEFENCE.waves.firstBreakSeconds} s
            before the first wave, {DEFENCE.waves.breakSeconds} s after) that you can skip when you are ready.
          </li>
          <li>
            <b>Money:</b> every kill pays a bounty, and clearing a wave pays a bonus. Money is yours alone and is separate from score. Kills by your turrets pay you
            too, but only your own shooting builds your combo and unlocks guns.
          </li>
          <li>
            <b>Build:</b> barricade ${STRUCTURES.barricade.cost}, machine-gun turret ${STRUCTURES.mgTurret.cost}, rocket turret ${STRUCTURES.rocketTurret.cost}, explosive barrel ${BARREL_BUILD.cost}, spikes ${STRUCTURES.spikes.cost}, mine ${STRUCTURES.mine.cost}. Place them anywhere on the map within {DEFENCE.buildReach} m of your
            character (press <b>X</b> for build mode, <b>Z</b> for guns). Zombies sometimes drop free placements. You can repair or sell structures. See the <b>Structures</b> page for details.
          </li>
          <li>
            <b>Damage you can see:</b> buildings have no health bars. They crack, blacken and smoke as they take damage, and burn when nearly gone. The base is the one
            thing with a gauge, because losing it ends the run.
          </li>
          <li>
            <b>Start:</b> the outpost begins with a few barricades and turrets, and you start with ${DEFENCE.startMoney}.
          </li>
        </ul>
        <p className="text-bone-dim">Defence is single-player for now. Playing it over a LAN is planned.</p>
      </Section>

      <Section title="LAN co-op">
        <p>
          <Badge>Playable</Badge> <span className="text-bone-dim">Classic mode</span>
        </p>
        <p>
          Up to {NET.maxPlayers} players on the same Wi-Fi or local network face the same horde. One player opens a room from the main menu (Play, then Host a game) and
          shares the room code; everyone else chooses Join a game and types it. The host starts the match from the lobby.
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

      <Section title="Difficulty levels">
        <p>
          <Badge>Playable</Badge> <span className="text-bone-dim">Classic and Defence, single-player</span>
        </p>
        <p>
          After you pick a mode you pick a difficulty: Beginner, Intermediate, Expert or Nightmare. Intermediate is the game as it was designed. The others change how
          the horde behaves, and in Defence how generous the outpost is.
        </p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <b>Both modes:</b> zombies get tougher, faster and hit harder as the level goes up, and the horde (or each wave) gets bigger. Beginner is the opposite.
          </li>
          <li>
            <b>Classic:</b> on the harder levels the fast, heavy, teleporting and spitting zombies show up much sooner.
          </li>
          <li>
            <b>Defence:</b> harder levels also mean a weaker house, less money from kills and wave bonuses, a shorter build break, and the special zombies arriving in
            earlier waves.
          </li>
          <li>
            <b>Nightmare</b> is played at night: dim moonlight and a torch that follows you.
          </li>
          <li>
            <b>Saved runs</b> keep the level they started on. LAN co-op always plays on Intermediate for now.
          </li>
        </ul>
      </Section>
    </>
  );
}
