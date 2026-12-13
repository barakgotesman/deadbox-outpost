import { useEffect, useRef } from 'react';
import { TOUCH_UI } from '../../../shared/config/render';
import type { StickVisual, TouchInput } from '../../game/touch/TouchInput';

/** Props for {@link TouchControls}. */
interface TouchControlsProps {
  input: TouchInput;
}

/** Diameter of a stick base in px. */
const BASE = TOUCH_UI.stickRadius * 2;
/** Diameter of a stick knob in px. */
const KNOB = 52;

/**
 * Applies a stick's visual state to its DOM elements without going through React state.
 * @param base Stick base element.
 * @param knob Stick knob element.
 * @param v Visual state; the base appears where the touch began.
 */
function drawStick(base: HTMLElement, knob: HTMLElement, v: StickVisual): void {
  base.style.display = v.active ? 'block' : 'none';
  if (!v.active) return;
  base.style.transform = `translate(${v.originX - BASE / 2}px, ${v.originY - BASE / 2}px)`;
  knob.style.transform = `translate(${BASE / 2 - KNOB / 2 + v.knobX}px, ${BASE / 2 - KNOB / 2 + v.knobY}px)`;
}

/**
 * Touch overlay: a floating move stick on the left half and an aim stick on the right half.
 * The aim stick is optional: without it the game auto-aims and auto-fires at the nearest enemy;
 * dragging it takes over aiming.
 * @param props The touch input to attach.
 */
export function TouchControls({ input }: TouchControlsProps) {
  const padRef = useRef<HTMLDivElement>(null);
  const moveBase = useRef<HTMLDivElement>(null);
  const moveKnob = useRef<HTMLDivElement>(null);
  const aimBase = useRef<HTMLDivElement>(null);
  const aimKnob = useRef<HTMLDivElement>(null);
  const modeLabel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const pad = padRef.current;
    if (!pad) return;
    input.attach(pad);
    input.setVisualListener((v) => {
      const base = v.stick === 'move' ? moveBase.current : aimBase.current;
      const knob = v.stick === 'move' ? moveKnob.current : aimKnob.current;
      if (base && knob) drawStick(base, knob, v);
      // The label tells the player whether aiming is automatic or in their hands.
      if (v.stick === 'aim' && modeLabel.current) {
        modeLabel.current.textContent = v.manual ? 'MANUAL AIM' : 'AUTO AIM';
        modeLabel.current.style.color = v.manual ? '#fbbf24' : 'rgba(255,255,255,0.55)';
      }
    });
    return () => {
      input.setVisualListener(null);
      input.detach();
    };
  }, [input]);

  const stickClass = 'pointer-events-none absolute left-0 top-0 hidden rounded-full border-4 border-white/40 bg-white/10';
  const knobClass = 'absolute left-0 top-0 rounded-full border-2 border-white/70 bg-white/40';

  return (
    <div ref={padRef} className="absolute inset-0 z-10 select-none" style={{ touchAction: 'none' }}>
      <div className="pointer-events-none absolute bottom-6 left-8 rounded-full border-2 border-dashed border-white/25 p-6 text-xs font-bold text-white/40">
        MOVE
      </div>
      <div className="pointer-events-none absolute bottom-6 right-8 text-right text-xs font-bold text-white/40">
        <div ref={modeLabel}>AUTO AIM</div>
        <div className="text-[10px] font-normal">drag to aim</div>
      </div>
      <div ref={moveBase} className={stickClass} style={{ width: BASE, height: BASE }}>
        <div ref={moveKnob} className={knobClass} style={{ width: KNOB, height: KNOB }} />
      </div>
      <div ref={aimBase} className={stickClass} style={{ width: BASE, height: BASE }}>
        <div ref={aimKnob} className={knobClass} style={{ width: KNOB, height: KNOB }} />
      </div>
    </div>
  );
}
