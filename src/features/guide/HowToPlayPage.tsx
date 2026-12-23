import { DEFENCE, STRUCTURES, TRAPS } from '../../../shared/config/defence';
import { AUTO_AIM, BARRELS, COMBO, PICKUPS, PLAYER, REVIVE, UNLOCKS, WEAPONS } from '../../../shared/config/game';
import { useDeviceMode } from '../../hooks/useDeviceMode';
import { Key, Section, type GuideDevice } from './GuideBits';

/** Props for the per-device sections. */
interface DeviceProps {
  device: GuideDevice;
}

/**
 * Movement, shooting, weapon switching and pausing, written for the chosen device.
 * @param props Device to describe.
 */
function Controls({ device }: DeviceProps) {
  if (device === 'touch') {
    return (
      <ul className="list-disc space-y-1.5 pl-5">
        <li>
          <b>Left thumb:</b> drag anywhere on the left side to move with a floating stick.
        </li>
        <li>
          <b>Shooting is automatic.</b> The game aims at the nearest enemy and fires on its own.
        </li>
        <li>
          <b>Right thumb:</b> drag on the right side to aim yourself instead; you fire where the stick points while it is held.
        </li>
        <li>
          <b>Weapons:</b> tap a weapon chip or swipe it to switch once the gun is unlocked.
        </li>
        <li>
          <b>Pause:</b> tap the <b>II</b> button in the top corner. Your run is saved automatically.
        </li>
        <li>Landscape only: turn your phone sideways, or the game pauses behind a rotate prompt.</li>
      </ul>
    );
  }
  return (
    <ul className="space-y-1.5">
      <li>
        <Key>W</Key>
        <Key>A</Key>
        <Key>S</Key>
        <Key>D</Key> or the arrow keys: move.
      </li>
      <li>
        <b>Mouse:</b> aim. Hold the <Key>Left button</Key> to shoot.
      </li>
      <li>
        <Key>1</Key>
        <Key>2</Key>
        <Key>3</Key>
        <Key>4</Key>: switch weapon (once unlocked).
      </li>
      <li>
        <Key>Esc</Key>: pause. Your run is saved automatically, so you can quit and Continue later.
      </li>
    </ul>
  );
}

/**
 * How to build in Defence mode, written for the chosen device: hotkeys and mouse, or the touch build tray.
 * @param props Device to describe.
 */
function Building({ device }: DeviceProps) {
  if (device === 'touch') {
    return (
      <ul className="list-disc space-y-1.5 pl-5">
        <li>
          Tap the <b>Build</b> button (bottom right). A tray of buildings opens along the bottom and a green preview appears just in front of you.
        </li>
        <li>
          Pick a building. <b>Drag on the right half of the screen</b> to move the preview; it floats above your finger so you can see it. It turns red where it cannot go.
        </li>
        <li>
          Tap <b>Place</b> to build it. Your left thumb can still walk, so you can go to the spot you want first. <b>Cancel</b> closes the tray.
        </li>
        <li>
          <b>Repair</b> and <b>Sell</b> work the same way: choose the tool, drag the ring onto a building, tap the button.
        </li>
        <li>
          During the build break a <b>Start now</b> button at the top skips the wait.
        </li>
      </ul>
    );
  }
  return (
    <ul className="space-y-1.5">
      <li>
        <Key>X</Key>: build mode (or click <b>Build</b>). <Key>Z</Key>: back to guns. <Key>Esc</Key> or the right mouse button also leave build mode.
      </li>
      <li>
        <Key>1</Key>
        <Key>2</Key>
        <Key>3</Key>
        <Key>4</Key>
        <Key>5</Key>
        <Key>6</Key>: choose a barricade, machine-gun turret, rocket turret, explosive barrel, spike trap or mine. A green preview follows the mouse; it turns red where it cannot go.
      </li>
      <li>
        <Key>Left button</Key>: place it anywhere on the map within reach of your character. Free placements won from loot are used first. Hold and drag to lay a whole row of barricades, spikes or mines.
      </li>
      <li>
        <Key>R</Key>: repair tool. <Key>V</Key>: sell tool. Click the building you point at.
      </li>
      <li>
        <Key>G</Key>: start the next wave now, during a build break.
      </li>
    </ul>
  );
}

/**
 * How aiming works with a mouse (a guide line) or on a touch screen (auto-aim and the aim stick).
 * @param props Device to describe.
 */
function Aiming({ device }: DeviceProps) {
  if (device === 'touch') {
    return (
      <>
        <p>
          You do not have to aim. Any enemy within {AUTO_AIM.range} m is targeted automatically: your character turns to the nearest one and shoots. When nothing is in
          range you hold fire and keep facing the way you last aimed.
        </p>
        <p>
          To choose the target yourself, drag the right stick. While it is held it overrides auto-aim and you fire in the direction it points, which is how you hit a
          far-away enemy or a barrel on purpose. Shots are instant and stop at trees, rocks and barrels, so keep clear of cover when you want a clean shot.
        </p>
      </>
    );
  }
  return (
    <p>
      Shots are instant, not slow bullets. A line from your gun shows exactly how far the shot reaches: it ends at your weapon&apos;s range, and where a tree, rock or
      barrel is in the way it stops and turns orange. The pistol reaches {WEAPONS.pistol.range} m and the shotgun {WEAPONS.shotgun.range} m. Anything behind cover is
      safe from you, so step around obstacles to get a clear line.
    </p>
  );
}

/**
 * "How to play": the goal, the controls and aiming for the device being used (keyboard and mouse, or touch, detected
 * live so it follows a rotate or a resize), combos and unlocks, and the map's helpers and hazards. Numbers come from the
 * game config.
 */
export function HowToPlayPage() {
  const { isTouch } = useDeviceMode();
  const device: GuideDevice = isTouch ? 'touch' : 'desktop';
  return (
    <>
      <p className="mb-5 font-stat text-lg text-bone-dim">Showing the instructions for {device === 'touch' ? 'phones and tablets' : 'keyboard and mouse'}.</p>

      <Section title="The goal">
        <p>
          Survive. Zombies pour in from the edges of the arena and the horde grows the longer you last. You have one life and {PLAYER.maxHp} health: when it reaches
          zero the run is over. Shoot to score, chain kills into a combo, and unlock heavier guns as you go.
        </p>
      </Section>

      <Section title="Controls">
        <Controls device={device} />
      </Section>

      <Section title="Aiming">
        <Aiming device={device} />
      </Section>

      <Section title="Combos and unlocks">
        <p>
          Each kill within {COMBO.window} seconds of the last keeps your streak going. Every {COMBO.killsPerStep} kills in a streak raises your multiplier by one, up to
          x{COMBO.maxMultiplier}, and every kill is worth more at a higher multiplier. Let the timer run out and the streak resets, so keep the pressure on.
        </p>
        <p>Points are only a score; you never spend them. Your combo multiplier is what earns new weapons, for the rest of the run:</p>
        <ul className="space-y-1">
          {UNLOCKS.map((u) => (
            <li key={u.weapon}>
              <b className="text-hazard">x{u.multiplier}</b> combo: <b>{WEAPONS[u.weapon].label}</b>
            </li>
          ))}
        </ul>
        <p className="text-bone-dim">The pistol is always yours. A gun with no ammo falls back to the pistol, and kills earn ammo back.</p>
      </Section>

      <Section title="On the map">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <b>Health boxes</b> appear now and then. Walk over one for +{PICKUPS.healAmount} health. They vanish after {PICKUPS.lifetime} seconds and blink when they
            are about to go.
          </li>
          <li>
            <b>Loot</b> sometimes drops from dead zombies: ammo for your guns, health, and in Defence also cash and free buildings. It drifts to you and is picked up
            automatically, with a floating note of what you got. Harder difficulties drop less often but give richer loot.
          </li>
          <li>
            <b>Explosive barrels</b> blow up after {BARRELS.hp} hits and clear a {BARRELS.blastRadius} m radius, chaining into nearby barrels. Lure a crowd (or a big
            enemy) next to one and shoot it, but stay out of the blast yourself: it hurts you too.
          </li>
          <li>
            <b>Trees and rocks</b> block both movement and shots. Use them to funnel enemies, and avoid getting cornered against them.
          </li>
        </ul>
      </Section>

      <Section title="Defence mode">
        <p>
          In Defence you hold an outpost against numbered waves. Kills pay money, and you spend it on buildings. If the base is destroyed the game is over; if you die
          you come back at the base after {DEFENCE.respawnSeconds} seconds. Money is yours alone, and you start with ${DEFENCE.startMoney}.
        </p>
        <Building device={device} />
        <ul className="list-disc space-y-1.5 pl-5 text-bone-dim">
          <li>
            Barricades are low, so turrets standing behind them (and you) shoot right over the top. Enemies have to chew through them.
          </li>
          <li>
            Turrets overheat. A machine gun fires about {Math.ceil(1 / STRUCTURES.mgTurret.heatPerShot)} shots, then goes quiet and steams while it cools; a rocket turret
            fires {Math.ceil(1 / STRUCTURES.rocketTurret.heatPerShot)} rockets and then has to reload. Several turrets cover for each other.
          </li>
          <li>
            <b>Traps</b> are flat and walked over, so they never block you or the enemies. <b>Spikes</b> (${STRUCTURES.spikes.cost}) hurt and slow every enemy standing on them
            and wear out as they work. A <b>mine</b> (${STRUCTURES.mine.cost}) arms after {TRAPS.mine.armSeconds} seconds, then goes off under the first enemy that comes near and hurts the
            whole crowd; it is used up. Lay them in a line across the path to funnel and wear down a horde. Your team is never hurt by them, and their kills pay you money.
          </li>
          <li>Buildings show damage as cracks, soot and smoke instead of health bars. You can repair them for money, but the base cannot be repaired.</li>
        </ul>
      </Section>

      <Section title="Playing with friends">
        <p>
          On the same Wi-Fi or network, up to four players can fight the same horde, on any mix of computers and phones. If a teammate goes down, a friend can stand
          next to them for {REVIVE.durationSec} seconds to bring them back once per run. See <b>Game modes</b> for the rules.
        </p>
        <p className="text-bone-dim">
          A teammate who is out of view gets an icon on the edge of your screen pointing at them. <b>Ping</b> to point things out: tap <Key>Q</Key> (or the middle mouse
          button) to mark the spot under your cursor, hold it to choose Look here, Danger or Help. On a phone, press the <b>Ping</b> button, then tap the map.
        </p>
      </Section>
    </>
  );
}
