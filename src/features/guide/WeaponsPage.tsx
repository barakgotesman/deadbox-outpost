import { useMemo } from 'react';
import { UNLOCKS, WEAPONS, WEAPON_ORDER, type WeaponDef, type WeaponId } from '../../../shared/config/game';
import { weightFactor } from '../../../shared/state/step';
import { Panel } from '../../components/Panel';
import { useDeviceMode } from '../../hooks/useDeviceMode';
import { WEAPON_GUIDE } from './content';
import { Figure } from './Figure';
import { StatBar, StatList } from './GuideBits';
import { GUN_VIEW, gunBoxes } from './figures';

/**
 * Text for how a weapon is obtained.
 * @param id Weapon.
 * @returns "Starting weapon" or the combo multiplier that unlocks it.
 */
function unlockText(id: WeaponId): string {
  const u = UNLOCKS.find((x) => x.weapon === id);
  return u ? `Reach a x${u.multiplier} combo` : 'Starting weapon';
}

/**
 * Largest value of a stat across every weapon: the bar scale, so bars compare guns against each other.
 * @param pick Reads the stat from a weapon.
 * @returns The maximum (at least a tiny positive number, to keep divisions safe).
 */
function maxOf(pick: (d: WeaponDef) => number): number {
  return Math.max(1e-6, ...WEAPON_ORDER.map((id) => pick(WEAPONS[id])));
}

const MAX_RATE = maxOf((d) => 1 / d.fireInterval);
const MAX_DAMAGE = maxOf((d) => d.damage * d.pellets);
const MAX_RANGE = maxOf((d) => d.range);
const MAX_AMMO = maxOf((d) => d.maxAmmo ?? 0);
/** Spread (degrees) at which the accuracy bar reaches empty. */
const WORST_SPREAD_DEG = 45;

/** Props for {@link WeaponCard}. */
interface WeaponCardProps {
  id: WeaponId;
}

/**
 * One weapon: a picture, what it is for, and its numbers straight from the config.
 * @param props Weapon id.
 */
function WeaponCard({ id }: WeaponCardProps) {
  const { isTouch } = useDeviceMode();
  const def = WEAPONS[id];
  const guide = WEAPON_GUIDE[id];
  const boxes = useMemo(() => gunBoxes(id), [id]);
  const slot = WEAPON_ORDER.indexOf(id) + 1;
  const spreadDeg = Math.round((def.spread * 180) / Math.PI);
  return (
    <Panel title={`${slot}. ${def.label}`}>
      <div className="grid gap-4 p-4 sm:grid-cols-[minmax(0,15rem)_1fr]">
        <div className="flex items-center justify-center border-[3px] border-black bg-ink-800 p-3">
          <Figure boxes={boxes} view={GUN_VIEW} label={`${def.label} gun`} className="h-28 w-full" />
        </div>
        <div className="space-y-3">
          <p className="font-display text-base uppercase tracking-wide text-hazard">{guide.tagline}</p>
          <p className="font-stat text-lg leading-snug">{guide.tips}</p>
          <div className="space-y-1.5">
            <StatBar label="Fire rate" fraction={1 / def.fireInterval / MAX_RATE} text={`${(1 / def.fireInterval).toFixed(1)} /s`} tone="hazard" />
            <StatBar
              label="Damage"
              fraction={(def.damage * def.pellets) / MAX_DAMAGE}
              text={def.pellets > 1 ? `${def.damage} x ${def.pellets} pellets` : `${def.damage} per shot`}
              tone="blood"
            />
            <StatBar label="Range" fraction={def.range / MAX_RANGE} text={`${def.range} m`} tone="sky" />
            <StatBar
              label="Accuracy"
              fraction={1 - Math.min(1, spreadDeg / WORST_SPREAD_DEG)}
              text={spreadDeg > 0 ? `${spreadDeg}° spread` : 'Pinpoint'}
              tone="lime"
            />
            <StatBar
              label="Ammo"
              fraction={def.maxAmmo === null ? 1 : def.maxAmmo / MAX_AMMO}
              text={def.maxAmmo === null ? 'Unlimited' : `${def.startAmmo} (max ${def.maxAmmo})`}
              tone="ember"
            />
            <StatBar label="Move speed" fraction={weightFactor(id)} text={`${Math.round(weightFactor(id) * 100)}%`} tone="hazard" />
          </div>
          <StatList
            rows={[
              ['Unlock', unlockText(id)],
              [isTouch ? 'Switch' : 'Key', isTouch ? `Weapon chip ${slot}` : slot],
              ['Ammo per kill', def.ammoPerKill > 0 ? `+${def.ammoPerKill}` : '-'],
            ]}
          />
        </div>
      </div>
    </Panel>
  );
}

/**
 * "Weapons": every gun in unlock order with its picture, advice and stats.
 */
export function WeaponsPage() {
  return (
    <>
      <p className="mb-5 font-stat text-lg text-bone-dim">
        You start with the pistol. Heavier guns unlock as your combo multiplier climbs, last for the rest of the run, and are never bought with points. Pictures are
        drawn from the same parts as the guns in the game.
      </p>
      <div className="space-y-5">
        {WEAPON_ORDER.map((id) => (
          <WeaponCard key={id} id={id} />
        ))}
      </div>
    </>
  );
}
