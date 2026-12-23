import { useSyncExternalStore } from 'react';
import { audio } from '../../services/audio/audioEngine';

/**
 * Subscribes a component to the audio settings.
 * @returns The current volume levels and mute flag.
 */
function useAudioSettings() {
  return useSyncExternalStore(audio.subscribe, audio.getSettings);
}

/** Props for {@link MuteButton}. */
interface MuteButtonProps {
  /** Extra classes for placement. */
  className?: string;
}

/**
 * A small speaker button that mutes or unmutes everything, keeping the volume levels.
 * @param props Placement classes.
 */
export function MuteButton({ className = '' }: MuteButtonProps) {
  const { muted } = useAudioSettings();
  return (
    <button
      aria-label={muted ? 'Unmute sound' : 'Mute sound'}
      aria-pressed={muted}
      onClick={() => audio.setSettings({ muted: !muted })}
      className={`cursor-pointer border-[3px] border-black bg-ink-900/85 px-3 py-0.5 font-display text-sm text-bone shadow-crate hover:border-hazard hover:text-hazard active:translate-y-0.5 ${className}`}
    >
      {muted ? 'SND OFF' : 'SND ON'}
    </button>
  );
}

/** Props for {@link VolumeSlider}. */
interface VolumeSliderProps {
  label: string;
  value: number;
  disabled: boolean;
  onChange: (value: number) => void;
}

/**
 * One labelled 0..100% volume slider.
 * @param props Label, value 0..1, disabled flag (while muted) and change handler.
 */
function VolumeSlider({ label, value, disabled, onChange }: VolumeSliderProps) {
  return (
    <label className="flex items-center gap-3 font-stat text-base text-bone">
      <span className="w-16 uppercase tracking-wide">{label}</span>
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={Math.round(value * 100)}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
        className="h-2 flex-1 cursor-pointer accent-hazard disabled:cursor-not-allowed disabled:opacity-40"
      />
      <span className="w-10 text-right tabular-nums text-bone-dim">{Math.round(value * 100)}%</span>
    </label>
  );
}

/**
 * Mute toggle plus separate effects and music volume sliders. Changes apply and save immediately.
 */
export function SoundControls() {
  const { sfx, music, muted, lowHealthFx } = useAudioSettings();
  return (
    <div className="flex w-full flex-col gap-3" role="group" aria-label="Sound">
      <VolumeSlider label="Effects" value={sfx} disabled={muted} onChange={(v) => audio.setSettings({ sfx: v })} />
      <VolumeSlider label="Music" value={music} disabled={muted} onChange={(v) => audio.setSettings({ music: v })} />
      <label className="flex cursor-pointer items-center gap-3 font-stat text-base text-bone">
        <input
          type="checkbox"
          checked={lowHealthFx}
          disabled={muted}
          onChange={(e) => audio.setSettings({ lowHealthFx: e.target.checked })}
          className="h-4 w-4 cursor-pointer accent-hazard disabled:cursor-not-allowed disabled:opacity-40"
        />
        <span>Low-health heartbeat and muffled sound</span>
      </label>
      <MuteButton className="self-start" />
    </div>
  );
}
