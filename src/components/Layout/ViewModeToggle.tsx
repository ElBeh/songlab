export type SheetViewMode = 'notation' | 'ascii' | 'songbook';

const VIEW_MODES: SheetViewMode[] = ['notation', 'ascii', 'songbook'];

const VIEW_MODE_LABELS: Record<SheetViewMode, string> = {
  notation: 'Notation',
  ascii: 'ASCII',
  songbook: 'Songbook',
};

interface ViewModeToggleProps {
  viewMode: SheetViewMode;
  /** Notation is only offered with a GP file */
  hasGpFile: boolean;
  onChange: (mode: SheetViewMode) => void;
}

/** "Sheet" label with the Notation / ASCII / Songbook switch */
export function ViewModeToggle({ viewMode, hasGpFile, onChange }: ViewModeToggleProps) {
  return (
    <div className='flex items-center gap-3'>
      <h3 className='text-xs font-mono text-slate-400 uppercase tracking-widest'>
        Sheet
      </h3>
      <div className='flex bg-slate-800 rounded p-0.5 font-mono text-xs'>
        {VIEW_MODES
          .filter((mode) => mode !== 'notation' || hasGpFile)
          .map((mode) => (
            <button
              key={mode}
              onClick={() => onChange(mode)}
              aria-pressed={viewMode === mode}
              className='px-2 py-0.5 rounded transition-colors'
              style={{
                backgroundColor: viewMode === mode ? '#6366f1' : 'transparent',
                color: viewMode === mode ? '#fff' : '#64748b',
              }}
            >
              {VIEW_MODE_LABELS[mode]}
            </button>
          ))}
      </div>
    </div>
  );
}