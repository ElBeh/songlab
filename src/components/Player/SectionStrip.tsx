import { useMemo, useRef } from 'react';
import { useSongStore } from '../../stores/useSongStore';
import { useLoopStore } from '../../stores/useLoopStore';
import { useVisiblePanelRange } from '../../hooks/useVisiblePanelRange';
import { LOOP_COLORS } from './LoopOverlay';
import { formatTime } from '../../utils/formatTime';
import { isLightColor } from '../../utils/colorContrast';
import type { SectionMarker } from '../../types';

/** Frame around the track: padding plus border on each side, in px */
const FRAME_INSET = 4;

/**
 * Small time tags (current time, duration): fixed height, digits optically centered.
 * The monospace font reserves a large descent below the digits, so the line sits
 * too high when centered by its box; the top padding moves the digits to the middle.
 */
const TIME_TAG_CLASS = `flex items-center h-3.5 px-1 pt-[4.5px] rounded font-mono text-[10px]
                        leading-none whitespace-nowrap pointer-events-none`;

/** Minimum segment height in px that still fits the label header */
const MIN_LABEL_SEGMENT_HEIGHT = 16;

/** Space below the strip when it ends at the viewport edge, so the duration tag stays visible */
const VIEWPORT_BOTTOM_GAP = 10;

/** Seek step for ArrowUp/ArrowDown while the strip is focused, in seconds */
const SEEK_KEY_STEP = 5;

/** Loop frame color: the loop is free (not bound to sections), so it has its own color */
const LOOP_FRAME_COLOR = LOOP_COLORS.start;

/** Diagonal hatch inside the loop frame */
const LOOP_HATCH = `repeating-linear-gradient(135deg,
  color-mix(in srgb, ${LOOP_FRAME_COLOR} 12%, transparent) 0 4px, transparent 4px 9px)`;

/** Label text on light marker colors (e.g. yellow) */
const DARK_LABEL_TEXT = '#1c1917';

interface SectionStripProps {
  /** Song duration in seconds */
  duration: number;
  /** Current position in score time (seconds) */
  currentTime: number;
  /** Visible sheet panel (notation, songbook, ASCII) whose position and size are mirrored */
  panel: HTMLElement | null;
  /** Seeks to a score time; without it the strip is display-only (viewer) */
  onSeek?: (time: number) => void;
}

interface StripSegment {
  marker: SectionMarker;
  endTime: number;
  topPercent: number;
  heightPercent: number;
}

type SegmentState = 'played' | 'active' | 'upcoming';

/** Position as percent of the song duration, clamped to 0–100 */
function toPercent(time: number, duration: number): number {
  return Math.min(100, Math.max(0, (time / duration) * 100));
}

/** Marker color at the given opacity in percent (CSS color-mix, works for any color format) */
function withAlpha(color: string, percent: number): string {
  return `color-mix(in srgb, ${color} ${percent}%, transparent)`;
}

interface SegmentViewProps {
  segment: StripSegment;
  state: SegmentState;
  /** Progress within the active segment, 0–1 */
  progress: number;
  showLabel: boolean;
}

/**
 * One section as a rounded segment: played sections are faded, the active one
 * is framed in its color and fills up to the playhead, upcoming ones stay colored.
 */
function SegmentView({ segment, state, progress, showLabel }: SegmentViewProps) {
  const { marker, topPercent, heightPercent } = segment;
  const isActive = state === 'active';
  const fillAlpha = state === 'played' ? 18 : isActive ? 45 : 35;

  return (
    <div
      className='absolute inset-x-0 overflow-hidden rounded pointer-events-none'
      style={{
        // 1px gap above and below separates the segments
        top: `calc(${topPercent}% + 1px)`,
        height: `calc(${heightPercent}% - 2px)`,
        backgroundColor: withAlpha(marker.color, fillAlpha),
        filter: state === 'played' ? 'saturate(0.35) brightness(0.8)' : undefined,
        boxShadow: isActive
          ? `inset 0 0 0 1.5px ${marker.color}, 0 0 10px ${withAlpha(marker.color, 45)}`
          : undefined,
      }}
    >
      {isActive && (
        <div
          className='absolute inset-x-0 top-0'
          style={{ height: `${progress * 100}%`, backgroundColor: withAlpha(marker.color, 35) }}
        />
      )}
      {showLabel && (
        <span
          className={`relative block truncate rounded-t px-1 py-px font-mono text-[10px] leading-3
                      ${isActive ? 'font-medium' : ''}`}
          style={{
            background: `linear-gradient(180deg, ${marker.color}, ${withAlpha(marker.color, 75)})`,
            color: isLightColor(marker.color) ? DARK_LABEL_TEXT : '#fff',
          }}
        >
          {marker.label}
        </span>
      )}
    </div>
  );
}

/** Song duration, centered on the frame's bottom edge */
function DurationTag({ duration }: { duration: number }) {
  return (
    <span
      className={`absolute -bottom-px left-1/2 -translate-x-1/2 translate-y-1/2 border
                  border-slate-600 bg-slate-800 text-slate-300 ${TIME_TAG_CLASS}`}
    >
      {formatTime(duration)}
    </span>
  );
}

/** Playhead: line with edge notches and the current time centered on it */
function Playhead({ percent, time }: { percent: number; time: number }) {
  return (
    <div
      // Reaches 5px beyond the frame (frame inset 4px + 5px)
      className='absolute -inset-x-[9px] pointer-events-none'
      style={{ top: `${percent}%` }}
    >
      <div
        className='absolute inset-x-0 h-0.5 -translate-y-px bg-white'
        style={{ boxShadow: '0 0 3px rgba(255, 255, 255, 0.35)' }}
      />
      {/* Edge notches (CSS triangles) */}
      <div className='absolute -left-px -translate-y-[5px] border-y-[5px] border-l-[6px]
                      border-y-transparent border-l-white' />
      <div className='absolute -right-px -translate-y-[5px] border-y-[5px] border-r-[6px]
                      border-y-transparent border-r-white' />
      <span
        className={`absolute left-1/2 -translate-x-1/2 -translate-y-1/2 bg-slate-50 text-slate-900
                    ${TIME_TAG_CLASS}`}
        style={{ boxShadow: '0 0 2px rgba(255, 255, 255, 0.25)' }}
      >
        {formatTime(time)}
      </span>
    </div>
  );
}

/**
 * Vertical song overview for session mode: sections top to bottom in song time
 * with their marker colors, the active section with its progress, the playhead
 * with the current time, the loop region and the song duration at the bottom.
 * Clicking seeks to the exact position (like the waveform). Mirrors the sheet
 * panel's position and height; a panel taller than the viewport is mirrored by
 * its visible part.
 */
export function SectionStrip({ duration, currentTime, panel, onSeek }: SectionStripProps) {
  const columnRef = useRef<HTMLDivElement>(null);
  const range = useVisiblePanelRange(columnRef, panel, VIEWPORT_BOTTOM_GAP);
  const height = range?.height ?? 0;
  const trackHeight = Math.max(0, height - 2 * FRAME_INSET);

  const markersBySong = useSongStore((state) => state.markersBySong);
  const activeSongId = useSongStore((state) => state.activeSongId);
  const loop = useLoopStore((state) => state.loop);
  const loopEnabled = useLoopStore((state) => state.loopEnabled);
  const abStart = useLoopStore((state) => state.abStart);

  const segments = useMemo((): StripSegment[] => {
    const markers = activeSongId ? (markersBySong[activeSongId] ?? []) : [];
    if (duration <= 0) return [];
    const sorted = [...markers].sort((a, b) => a.startTime - b.startTime);
    return sorted.map((marker, index) => {
      const endTime = sorted[index + 1]?.startTime ?? duration;
      const topPercent = toPercent(marker.startTime, duration);
      const heightPercent = Math.max(0, toPercent(endTime, duration) - topPercent);
      return { marker, endTime, topPercent, heightPercent };
    });
  }, [markersBySong, activeSongId, duration]);

  const hasDuration = duration > 0;
  const time = Math.min(Math.max(currentTime, 0), Math.max(duration, 0));
  const isInteractive = onSeek !== undefined && hasDuration;
  const loopTopPercent = loop && hasDuration ? toPercent(loop.start, duration) : 0;
  const loopEndPercent = loop && hasDuration ? toPercent(loop.end, duration) : 0;

  const handleStripClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isInteractive) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    onSeek(ratio * duration);
  };

  // Up/down follow the strip's direction; left/right stay with the global shortcuts
  const handleStripKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!isInteractive || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    const delta = e.key === 'ArrowDown' ? SEEK_KEY_STEP : -SEEK_KEY_STEP;
    onSeek(Math.min(duration, Math.max(0, currentTime + delta)));
  };

  return (
    <div ref={columnRef} className='relative w-23 shrink-0'>
      {range && (
        // Frame that holds the track together (styled like the control bars)
        <div
          className='absolute inset-x-2 rounded-lg border border-slate-700 bg-slate-800 p-[3px]'
          style={{ top: range.top, height }}
        >
        <div
          role={isInteractive ? 'slider' : 'progressbar'}
          aria-label='Song position'
          aria-orientation={isInteractive ? 'vertical' : undefined}
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(time)}
          aria-valuetext={formatTime(time)}
          tabIndex={isInteractive ? 0 : undefined}
          onClick={handleStripClick}
          onKeyDown={handleStripKeyDown}
          className={`relative z-10 h-full rounded
                      focus:outline-none focus-visible:ring-1 focus-visible:ring-slate-400
                      ${isInteractive ? 'cursor-pointer' : ''}`}
        >
          {segments.map((segment) => {
            const { marker, endTime, heightPercent } = segment;
            const state: SegmentState = endTime <= time
              ? 'played'
              : time >= marker.startTime ? 'active' : 'upcoming';
            const sectionLength = endTime - marker.startTime;
            return (
              <SegmentView
                key={marker.id}
                segment={segment}
                state={state}
                progress={sectionLength > 0 ? (time - marker.startTime) / sectionLength : 0}
                showLabel={(heightPercent / 100) * trackHeight - 2 >= MIN_LABEL_SEGMENT_HEIGHT}
              />
            );
          })}

          {/* Loop region: free range with its own yellow frame, above the sections */}
          {loop && hasDuration && (
            <div
              className='absolute -inset-x-0.5 rounded-md pointer-events-none'
              style={{
                top: `${loopTopPercent}%`,
                height: `${Math.max(0, loopEndPercent - loopTopPercent)}%`,
                background: LOOP_HATCH,
                boxShadow: `inset 0 0 0 1.5px ${LOOP_FRAME_COLOR},
                            0 0 10px ${withAlpha(LOOP_FRAME_COLOR, 45)}`,
                opacity: loopEnabled ? 1 : 0.4,
              }}
            />
          )}
          {/* Pending A point while an A/B loop is being set */}
          {abStart !== null && hasDuration && (
            <div
              className='absolute -inset-x-0.5 h-0.5 -translate-y-px pointer-events-none'
              style={{ top: `${toPercent(abStart, duration)}%`, backgroundColor: LOOP_FRAME_COLOR }}
            />
          )}

          {hasDuration && <Playhead percent={toPercent(time, duration)} time={time} />}
        </div>
        {/* Duration on the frame's bottom edge, below the track (z-10), so the
            playhead covers it near the end of the song */}
        {hasDuration && <DurationTag duration={duration} />}
        </div>
      )}
    </div>
  );
}