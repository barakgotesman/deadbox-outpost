import { useMemo } from 'react';
import { ENEMIES, type EnemyKind } from '../../../shared/config/game';
import { Panel } from '../../components/Panel';
import { ENEMY_GUIDE } from './content';
import { DemoClip } from './DemoClip';
import { Figure } from './Figure';
import { StatBar, StatList } from './GuideBits';
import { ENEMY_VIEW, enemyBoxes } from './figures';

/** Enemy kinds in the order the horde introduces them. */
const ORDER: readonly EnemyKind[] = ['walker', 'runner', 'flicker', 'lobber', 'heavy'];

/**
 * Special ability line for an enemy, derived from its config.
 * @param kind Enemy kind.
 * @returns A short description, or "None" for plain melee enemies.
 */
function abilityText(kind: EnemyKind): string {
  const def = ENEMIES[kind];
  if (def.blink) return `Teleports to ${def.blink.landMin}-${def.blink.landMax} m from you; strobes for ${def.blink.telegraph} s first`;
  if (def.ranged) return `Throws a ${def.ranged.projectileDamage}-damage projectile from up to ${def.ranged.maxRange} m after a ${def.ranged.windup} s wind-up`;
  if (def.knockbackFactor < 0.5) return 'Barely moves when shot';
  return 'None';
}

/** What each enemy's demo clip shows, in words. */
const DEMO_CAPTION: Readonly<Record<EnemyKind, string>> = {
  walker: 'Shamblers walk in one by one; three pistol hits put each down.',
  runner: 'A shambler and a sprinter start side by side: the sprinter arrives long before the shambler.',
  flicker: 'A flicker strobes, vanishes, and lands right next to you, then gets shot.',
  lobber: 'A lobber stops at range and throws; the player weaves sideways to dodge, then shoots back.',
  heavy: 'A heavy soaks up pistol hit after pistol hit and barely flinches, so the player backs away while shooting.',
};

const ALL = Object.values(ENEMIES);
/** Bar scales: the strongest enemy of each stat fills its bar, so bars compare enemies against each other. */
const MAX_HP = Math.max(...ALL.map((e) => e.hp));
const MAX_SPEED = Math.max(...ALL.map((e) => e.speed));
const MAX_TOUCH = Math.max(...ALL.map((e) => e.contactDamage));
const MAX_SCORE = Math.max(...ALL.map((e) => e.killScore));

/** Props for {@link EnemyCard}. */
interface EnemyCardProps {
  kind: EnemyKind;
}

/**
 * One enemy: a picture, how to deal with it, and its numbers straight from the config.
 * @param props Enemy kind.
 */
function EnemyCard({ kind }: EnemyCardProps) {
  const def = ENEMIES[kind];
  const guide = ENEMY_GUIDE[kind];
  const boxes = useMemo(() => enemyBoxes(kind), [kind]);
  return (
    <Panel title={def.label}>
      <div className="grid gap-4 p-4 sm:grid-cols-[minmax(0,12rem)_1fr]">
        <div className="flex items-center justify-center border-[3px] border-black bg-ink-800 p-3">
          <Figure boxes={boxes} view={ENEMY_VIEW} label={`${def.label} enemy`} className="h-44 w-full" groundShadow />
        </div>
        <div className="space-y-3">
          <p className="font-display text-base uppercase tracking-wide text-hazard">{guide.tagline}</p>
          <p className="font-stat text-lg leading-snug">{guide.tips}</p>
          <div className="space-y-1.5">
            <StatBar label="Health" fraction={def.hp / MAX_HP} text={`${def.hp} hits`} tone="lime" />
            <StatBar label="Speed" fraction={def.speed / MAX_SPEED} text={`${def.speed.toFixed(1)} m/s`} tone="sky" />
            <StatBar label="Touch damage" fraction={def.contactDamage / MAX_TOUCH} text={`${def.contactDamage}`} tone="blood" />
            <StatBar label="Kill score" fraction={def.killScore / MAX_SCORE} text={`${def.killScore} pts`} tone="hazard" />
          </div>
          <StatList rows={[['Special', abilityText(kind)]]} />
        </div>
        <div className="sm:col-span-2">
          <DemoClip id={kind} caption={DEMO_CAPTION[kind]} />
        </div>
      </div>
    </Panel>
  );
}

/**
 * "Enemies": every enemy type with its picture, advice and stats.
 */
export function EnemiesPage() {
  return (
    <>
      <p className="mb-5 font-stat text-lg text-bone-dim">
        The horde starts out as plain shamblers. Faster and nastier types join in the longer you survive. Health is counted in pistol-strength hits; stronger guns
        take fewer. Pictures are drawn from the same models as in the game.
      </p>
      <div className="space-y-5">
        {ORDER.map((kind) => (
          <EnemyCard key={kind} kind={kind} />
        ))}
      </div>
    </>
  );
}
