import { useEffect, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import type { BuildCommand } from '../../../shared/state/types';
import type { BuildOption, BuildTool, GameView, GhostInfo, HudSnapshot } from '../../game/session/types';
import { StructureIcon } from '../hud/BuildBar';

/** How far above the finger (px) the ghost is held while dragging, so the thumb never hides it. */
const DRAG_LIFT = 90;
/** How often (ms) the tray re-reads the ghost's validity from the renderer. */
const POLL_MS = 120;

/** Short player-facing reason for a refused placement. */
const REASONS: Readonly<Record<string, string>> = {
  far: 'Too far',
  blocked: 'Blocked',
  money: 'Need more money',
  limit: 'Too many buildings',
  dead: 'You are down',
};

/** What the tray needs from the game screen. */
interface BuildTrayProps {
  snap: HudSnapshot;
  tool: BuildTool;
  onTool: (tool: BuildTool) => void;
  /** The renderer, for ghost position, validity and screen-to-ground conversion. */
  viewRef: RefObject<GameView | null>;
  /** Sends a build command to the session. */
  onBuild: (cmd: BuildCommand) => void;
}

/**
 * Polls the renderer for the ghost and the focused structure while a tool is active (a few times a second is plenty
 * for a button's enabled state).
 * @param viewRef The renderer.
 * @param active Whether a tool is active.
 * @returns The latest ghost and focus id.
 */
function useGhostPoll(viewRef: RefObject<GameView | null>, active: boolean): { ghost: GhostInfo | null; focus: number | null } {
  const [state, setState] = useState<{ ghost: GhostInfo | null; focus: number | null }>({ ghost: null, focus: null });
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => {
      const v = viewRef.current;
      if (!v) return;
      const ghost = v.getGhost?.() ?? null;
      const focus = v.getFocus?.() ?? null;
      setState((prev) =>
        prev.focus === focus && prev.ghost?.x === ghost?.x && prev.ghost?.z === ghost?.z && prev.ghost?.valid === ghost?.valid && prev.ghost?.reason === ghost?.reason
          ? prev
          : { ghost, focus },
      );
    }, POLL_MS);
    return () => window.clearInterval(id);
  }, [viewRef, active]);
  return state;
}

/** Props for {@link DragLayer}. */
interface DragLayerProps {
  viewRef: RefObject<GameView | null>;
}

/**
 * Covers the right half of the screen while building: dragging a finger moves the placement ghost, held above the
 * finger so it stays visible. The left half stays free so the left thumb can keep walking.
 * @param props The renderer.
 */
function DragLayer({ viewRef }: DragLayerProps) {
  /**
   * Moves the ghost to the ground point above the finger.
   * @param e Pointer event.
   */
  const move = (e: ReactPointerEvent<HTMLDivElement>): void => {
    const pt = viewRef.current?.screenToGround?.(e.clientX, e.clientY - DRAG_LIFT);
    if (pt) viewRef.current?.setGhostAt?.(pt);
  };
  return (
    <div
      className="absolute inset-y-0 right-0 z-[15] w-1/2 select-none"
      style={{ touchAction: 'none' }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e);
      }}
      onPointerMove={(e) => {
        if (e.buttons > 0 || e.pointerType === 'touch') move(e);
      }}
    />
  );
}

/** Props for {@link ToolCard}. */
interface ToolCardProps {
  option: BuildOption;
  selected: boolean;
  onPick: () => void;
}

/**
 * A big structure card for the tray: picture, name and price, with a thumb-sized touch target.
 * @param props Option, selection state and handler.
 */
function ToolCard({ option, selected, onPick }: ToolCardProps) {
  return (
    <button
      onClick={onPick}
      aria-pressed={selected}
      className={`flex h-[78px] w-[84px] flex-col items-center justify-center border-[3px] px-1 shadow-crate active:translate-y-0.5 ${
        selected ? 'border-hazard bg-ink-800' : 'border-black bg-ink-900/95'
      }`}
    >
      <StructureIcon kind={option.kind} className="h-9 w-full" />
      <span className="font-display text-[10px] uppercase leading-tight text-bone">{option.label}</span>
      {option.stock > 0 ? (
        <span className="font-stat text-sm font-extrabold leading-tight text-hazard">FREE x{option.stock}</span>
      ) : (
        <span className={`font-stat text-sm font-extrabold leading-tight ${option.affordable ? 'text-lime' : 'text-blood'}`}>${option.cost}</span>
      )}
    </button>
  );
}

/**
 * Touch build controls. Closed: one big hammer button. Open: a tray of structure cards with repair, sell and close,
 * a drag layer that moves the ghost, and large PLACE and CANCEL buttons, so a building goes up in two taps (pick, place)
 * or three with a drag to choose the spot.
 * @param props Snapshot, tool, handlers and the renderer.
 */
export function BuildTray({ snap, tool, onTool, viewRef, onBuild }: BuildTrayProps) {
  const defence = snap.defence;
  const { ghost, focus } = useGhostPoll(viewRef, tool !== null);
  if (!defence || snap.gameOver || !snap.localAlive) return null;

  if (tool === null) {
    return (
      <button
        aria-label="Build"
        onClick={() => {
          // Start with the ghost a few meters in front of the player; one tap on PLACE is then enough.
          const spot = viewRef.current?.suggestGhostSpot?.();
          if (spot) viewRef.current?.setGhostAt?.(spot);
          onTool('barricade');
        }}
        className="absolute bottom-14 right-3 z-20 flex h-14 w-16 flex-col items-center justify-center border-[3px] border-black bg-hazard font-display text-[11px] uppercase leading-tight text-ink-950 shadow-crate-lg active:translate-y-0.5"
      >
        <span className="text-xl leading-none">+</span>
        Build
      </button>
    );
  }

  /**
   * Picks a tool and drops the ghost a few meters in front of the player if it is not pinned yet.
   * @param next The tool to use.
   */
  const pick = (next: BuildTool): void => {
    if (!tool || tool === 'repair' || tool === 'sell' || next === 'repair' || next === 'sell' || !ghost) {
      const spot = viewRef.current?.suggestGhostSpot?.();
      if (spot) viewRef.current?.setGhostAt?.(spot);
    }
    onTool(next);
  };

  const placing = tool !== 'repair' && tool !== 'sell';
  const cost = placing ? (defence.options.find((o) => o.kind === tool)?.cost ?? 0) : 0;
  const ok = placing ? ghost?.valid === true : focus !== null;
  const note = placing ? (ghost && !ghost.valid ? (REASONS[ghost.reason ?? ''] ?? "Can't build here") : 'Drag on the right to move') : focus === null ? 'Drag onto a building' : 'Tap the button';
  /** Runs the tool's action on the ghost or the focused structure. */
  const act = (): void => {
    if (!ok) return;
    if (placing && ghost) onBuild({ kind: 'place', structure: tool, x: ghost.x, z: ghost.z });
    else if (focus !== null) onBuild({ kind: tool === 'repair' ? 'repair' : 'sell', id: focus });
  };

  return (
    <>
      <DragLayer viewRef={viewRef} />
      <div className="pointer-events-none absolute bottom-[92px] right-3 z-20 flex flex-col items-end gap-1.5">
        <span className="border-2 border-black bg-ink-900/90 px-2 py-0.5 font-stat text-sm font-bold uppercase tracking-wide text-bone-dim">{note}</span>
        <div className="pointer-events-auto flex gap-2">
          <button
            onClick={() => onTool(null)}
            className="h-14 w-20 border-[3px] border-black bg-ink-900 font-display text-sm uppercase text-bone shadow-crate active:translate-y-0.5"
          >
            Cancel
          </button>
          <button
            onClick={act}
            disabled={!ok}
            className="h-14 w-32 border-[3px] border-black bg-hazard font-display text-lg uppercase text-ink-950 shadow-crate-lg active:translate-y-0.5 disabled:border-ink-700 disabled:bg-ink-800 disabled:text-bone-dim disabled:shadow-none"
          >
            {placing ? `Place $${cost}` : tool === 'repair' ? 'Repair' : 'Sell'}
          </button>
        </div>
      </div>
      <div className="absolute bottom-1 left-1/2 z-20 flex -translate-x-1/2 gap-1.5" role="toolbar" aria-label="Build menu">
        {defence.options.map((o) => (
          <ToolCard key={o.kind} option={o} selected={tool === o.kind} onPick={() => pick(o.kind)} />
        ))}
        <div className="flex flex-col gap-1">
          <button
            onClick={() => pick(tool === 'repair' ? 'barricade' : 'repair')}
            aria-pressed={tool === 'repair'}
            className={`h-[37px] w-[66px] border-[3px] font-display text-[11px] uppercase shadow-crate active:translate-y-0.5 ${tool === 'repair' ? 'border-black bg-hazard text-ink-950' : 'border-black bg-ink-900 text-bone'}`}
          >
            Repair
          </button>
          <button
            onClick={() => pick(tool === 'sell' ? 'barricade' : 'sell')}
            aria-pressed={tool === 'sell'}
            className={`h-[37px] w-[66px] border-[3px] font-display text-[11px] uppercase shadow-crate active:translate-y-0.5 ${tool === 'sell' ? 'border-black bg-hazard text-ink-950' : 'border-black bg-ink-900 text-bone'}`}
          >
            Sell
          </button>
        </div>
      </div>
    </>
  );
}
