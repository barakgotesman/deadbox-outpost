import { useMemo } from 'react';
import { BUILD_ORDER, type BuildKind } from '../../../shared/config/defence';
import type { BuildOption, BuildTool } from '../../game/session/types';
import { Figure } from '../guide/Figure';
import { STRUCTURE_CAM, structureBoxes } from '../guide/figures';

/** Props for {@link StructureIcon}. */
interface StructureIconProps {
  kind: BuildKind;
  className?: string;
}

/**
 * Small picture of a structure, drawn from the same parts as the 3D model.
 * @param props Kind and sizing classes.
 */
export function StructureIcon({ kind, className }: StructureIconProps) {
  const boxes = useMemo(() => structureBoxes(kind), [kind]);
  return <Figure boxes={boxes} view={STRUCTURE_CAM} label="" className={className} groundShadow />;
}

/** Props for {@link BuildBar}. */
interface BuildBarProps {
  options: readonly BuildOption[];
  tool: BuildTool;
  onTool: (tool: BuildTool) => void;
}

/** Props for {@link ToolButton}. */
interface ToolButtonProps {
  label: string;
  hotkey: string;
  active: boolean;
  onClick: () => void;
}

/**
 * A small tool button (repair, sell, done) with its hotkey.
 * @param props Label, key, active state and handler.
 */
function ToolButton({ label, hotkey, active, onClick }: ToolButtonProps) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`cursor-pointer border-[3px] px-3 py-1.5 font-display text-sm uppercase tracking-wide shadow-crate active:translate-y-0.5 ${
        active ? 'border-black bg-hazard text-ink-950' : 'border-black bg-ink-900 text-bone hover:border-hazard hover:text-hazard'
      }`}
    >
      <span className="mr-1.5 border-2 border-black bg-ink-700 px-1 text-xs text-hazard">{hotkey}</span>
      {label}
    </button>
  );
}

/**
 * Desktop build bar, shown while build mode is on (replaces the weapon bar): one card per building (structures and barrels) with its
 * hotkey and price, plus repair, sell and done. Unaffordable structures show their price in red.
 * @param props Build options, active tool and handler.
 */
export function BuildBar({ options, tool, onTool }: BuildBarProps) {
  return (
    <div className="absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-end gap-2.5" role="toolbar" aria-label="Build menu">
      {options.map((o, i) => {
        const selected = tool === o.kind;
        return (
          <button
            key={o.kind}
            onClick={() => onTool(o.kind)}
            aria-pressed={selected}
            className={`relative flex w-[112px] cursor-pointer flex-col items-center border-[3px] px-2 pb-1.5 pt-3 shadow-crate active:translate-y-0.5 ${
              selected ? 'border-hazard bg-ink-800' : 'border-black bg-ink-900/95 hover:border-bone-dim'
            }`}
          >
            <span className="absolute left-1 top-1 border-2 border-black bg-ink-700 px-1 font-display text-xs text-hazard">{i + 1}</span>
            <StructureIcon kind={o.kind} className="h-14 w-full" />
            <span className="mt-1 font-display text-xs uppercase leading-tight tracking-wide text-bone">{o.label}</span>
            {o.stock > 0 ? (
              <span className="font-stat text-lg font-extrabold leading-tight text-hazard">FREE x{o.stock}</span>
            ) : (
              <span className={`font-stat text-lg font-extrabold leading-tight ${o.affordable ? 'text-lime' : 'text-blood'}`}>${o.cost}</span>
            )}
          </button>
        );
      })}
      <div className="flex flex-col gap-1.5">
        <ToolButton label="Repair" hotkey="R" active={tool === 'repair'} onClick={() => onTool(tool === 'repair' ? null : 'repair')} />
        <ToolButton label="Sell" hotkey="V" active={tool === 'sell'} onClick={() => onTool(tool === 'sell' ? null : 'sell')} />
        <ToolButton label="Guns" hotkey="Z" active={false} onClick={() => onTool(null)} />
      </div>
    </div>
  );
}

/** Order of the building hotkeys (1-4), exported so the screen's key handler matches the bar. */
export const BUILD_HOTKEYS: readonly BuildKind[] = BUILD_ORDER;
