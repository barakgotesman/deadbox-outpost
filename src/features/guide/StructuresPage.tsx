import { useMemo } from 'react';
import { DEFENCE, STRUCTURES, STRUCTURE_ORDER, type StructureDef, type StructureKind } from '../../../shared/config/defence';
import { Panel } from '../../components/Panel';
import { STRUCTURE_GUIDE } from './content';
import { DemoClip } from './DemoClip';
import { Figure } from './Figure';
import { Section, StatBar, StatList } from './GuideBits';
import { STRUCTURE_CAM, houseBoxes, structureBoxes } from './figures';

/**
 * Largest value of a stat across the buildable structures: the bar scale, so bars compare them against each other.
 * @param pick Reads the stat.
 * @returns The maximum (never zero, to keep divisions safe).
 */
function maxOf(pick: (d: StructureDef) => number): number {
  return Math.max(1e-6, ...STRUCTURE_ORDER.map((k) => pick(STRUCTURES[k])));
}

/** What each structure's demo clip shows, in words. */
const DEMO_CAPTION: Readonly<Record<StructureKind, string>> = {
  barricade: 'Shamblers pile up against a row of barricades and chew on them; then the player shoots over the wall.',
  mgTurret: 'A machine-gun turret mows down a steady stream of shamblers on its own. Fire this fast can make it overheat and need to cool.',
  rocketTurret: 'A rocket turret fires at clumps of shamblers; each rocket explodes and takes out the whole group.',
  spikes: 'Two columns of spike plates across the path of the shamblers: they take damage and crawl while they cross, with no one shooting.',
  mine: 'A line of mines: each one goes off under the first shambler of a clump and takes the clump with it.',
};

const MAX_COST = maxOf((d) => d.cost);
const MAX_HP = maxOf((d) => d.hp);
const MAX_RANGE = maxOf((d) => d.range);
const MAX_DPS = maxOf((d) => (d.fireInterval > 0 ? (d.damage * Math.max(1, d.blastRadius > 0 ? 3 : 1)) / d.fireInterval : 0));

/** Props for {@link StructureCard}. */
interface StructureCardProps {
  kind: StructureKind;
}

/**
 * One buildable structure: picture, advice and bars. Turrets also show their burst size and cooling time.
 * @param props Structure kind.
 */
function StructureCard({ kind }: StructureCardProps) {
  const def = STRUCTURES[kind];
  const guide = STRUCTURE_GUIDE[kind];
  const boxes = useMemo(() => structureBoxes(kind), [kind]);
  const turret = def.range > 0;
  const burst = turret ? Math.ceil(1 / def.heatPerShot) : 0;
  const coolSeconds = turret ? (1 - def.resumeHeat) / def.coolPerSecond : 0;
  const dps = turret ? (def.damage * (def.blastRadius > 0 ? 3 : 1)) / def.fireInterval : 0;
  return (
    <Panel title={def.label}>
      <div className="grid gap-4 p-4 sm:grid-cols-[minmax(0,14rem)_1fr]">
        <div className="flex items-center justify-center border-[3px] border-black bg-ink-800 p-3">
          <Figure boxes={boxes} view={STRUCTURE_CAM} label={def.label} className="h-36 w-full" groundShadow />
        </div>
        <div className="space-y-3">
          <p className="font-display text-base uppercase tracking-wide text-hazard">{guide.tagline}</p>
          <p className="font-stat text-lg leading-snug">{guide.tips}</p>
          <div className="space-y-1.5">
            <StatBar label="Cost" fraction={def.cost / MAX_COST} text={`$${def.cost}`} tone="lime" />
            <StatBar label="Toughness" fraction={def.hp / MAX_HP} text={`${def.hp} HP`} tone="hazard" />
            {turret && <StatBar label="Range" fraction={def.range / MAX_RANGE} text={`${def.range} m`} tone="sky" />}
            {turret && <StatBar label="Firepower" fraction={dps / MAX_DPS} text={kind === 'rocketTurret' ? `blast ${def.blastRadius} m` : `${(1 / def.fireInterval).toFixed(1)} shots/s`} tone="blood" />}
          </div>
          {turret && (
            <StatList
              rows={[
                ['Before overheating', kind === 'mgTurret' ? `${burst} shots` : `${burst} rockets`],
                ['Cooling time', `${coolSeconds.toFixed(1)} s`],
                ['Fires over barricades', 'Yes'],
              ]}
            />
          )}
          {!turret && <StatList rows={[['Blocks enemies', 'Yes'], ['Blocks your shots', 'No: you and turrets shoot over it']]} />}
        </div>
        <div className="sm:col-span-2">
          <DemoClip id={kind} caption={DEMO_CAPTION[kind]} />
        </div>
      </div>
    </Panel>
  );
}

/**
 * "Structures": the base and everything you can build in Defence mode, with pictures and stats read from the config, and
 * an explanation of how damage looks (there are no health bars).
 */
export function StructuresPage() {
  const house = useMemo(() => houseBoxes(), []);
  return (
    <>
      <p className="mb-5 font-stat text-lg text-bone-dim">
        These are used in Defence mode. Pictures are drawn from the same models as in the game, and the numbers come straight from the game&apos;s settings.
      </p>

      <div className="mb-5 space-y-5">
        <Panel title="The outpost (your base)">
          <div className="grid gap-4 p-4 sm:grid-cols-[minmax(0,14rem)_1fr]">
            <div className="flex items-center justify-center border-[3px] border-black bg-ink-800 p-3">
              <Figure boxes={house} view={STRUCTURE_CAM} label="The base outpost" className="h-44 w-full" groundShadow />
            </div>
            <div className="space-y-3">
              <p className="font-display text-base uppercase tracking-wide text-hazard">Lose it and the run is over.</p>
              <p className="font-stat text-lg leading-snug">{STRUCTURE_GUIDE.base.tips}</p>
              <StatList
                rows={[
                  ['Health', `${DEFENCE.base.hp}`],
                  ['Repair', 'Cannot be repaired'],
                  ['Between waves', `Recovers ${Math.round(DEFENCE.waves.baseHealFraction * 100)}% of its health`],
                ]}
              />
            </div>
            <div className="sm:col-span-2">
              <DemoClip id="base" caption="Shamblers march on the outpost and chew on it. This one starts half damaged, so you can see how the damage looks." />
            </div>
          </div>
        </Panel>
        {STRUCTURE_ORDER.map((kind) => (
          <StructureCard key={kind} kind={kind} />
        ))}
      </div>

      <Panel title="Explosive barrel" className="mb-5">
        <div className="space-y-3 p-4">
          <p className="font-stat text-lg leading-snug">
            Barrels are on the map from the start, and you can buy more in build mode. Shoot one and it blows up, hurting every enemy nearby (and you, if you stand too close).
          </p>
          <DemoClip id="barrel" caption="The player waits until a clump of shamblers reaches the barrel, then shoots it." />
        </div>
      </Panel>

      <Section title="How damage looks">
        <p>Buildings have no health bars. Look at them instead:</p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <b>Scuffed:</b> the paint darkens with soot as the damage builds up.
          </li>
          <li>
            <b>Cracked:</b> thin cracks appear, then more and bigger ones as it gets worse.
          </li>
          <li>
            <b>Smoking:</b> a building in trouble gives off smoke, light at first and then thick and black.
          </li>
          <li>
            <b>Burning:</b> flames mean it is about to go. Repair it now or lose it.
          </li>
        </ul>
        <p className="text-bone-dim">A turret that glows red and steams from its barrel is not damaged: it has overheated and is cooling down.</p>
      </Section>
    </>
  );
}
