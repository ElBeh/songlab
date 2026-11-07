import { Volume2 } from 'lucide-react';
import { ICON_SIZE } from '../../utils/iconSizes';

interface VolumeSliderProps {
  /** Volume 0–1 */
  value: number;
  /** Fires continuously while dragging */
  onChange: (value: number) => void;
  /** Fires once when the drag ends (e.g. to persist the value) */
  onCommit?: (value: number) => void;
  ariaLabel: string;
}

/** Speaker icon, slider and percentage; shared look of all volume controls */
export function VolumeSlider({ value, onChange, onCommit, ariaLabel }: VolumeSliderProps) {
  const percent = Math.round(value * 100);

  return (
    <div className='flex items-center gap-3 font-mono text-xs'>
      <span className='text-slate-400'><Volume2 size={ICON_SIZE.LABEL} /></span>
      <input
        type='range'
        min={0}
        max={1}
        step={0.01}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        onMouseUp={onCommit
          ? (e) => onCommit(parseFloat((e.target as HTMLInputElement).value))
          : undefined}
        className='w-24 accent-indigo-500'
        aria-label={ariaLabel}
        title={`Volume: ${percent}%`}
      />
      <span className='text-slate-400 w-8'>{percent}%</span>
    </div>
  );
}