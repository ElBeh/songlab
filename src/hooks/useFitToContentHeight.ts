import { useCallback, useEffect, useRef, useState } from 'react';

interface UseFitToContentHeightOptions {
  /** Panel element (scroll container) whose content defines the full height */
  containerRef: React.RefObject<HTMLElement | null>;
  minHeight?: number;
}

interface UseFitToContentHeightResult {
  /** Fixed height in px, or null while the panel shows its full content */
  height: number | null;
  /** True while the user is dragging the resize handle */
  isResizing: boolean;
  /** Attach to the resize handle's onPointerDown */
  startResize: (e: React.PointerEvent) => void;
  /** Adjust height by a delta in px (e.g. for keyboard support) */
  adjustHeight: (delta: number) => void;
}

/**
 * Drag-resizable panel height that starts fully expanded to its content.
 * Not persisted: every mount (e.g. a song change) starts expanded again.
 * Resizing to the content height or beyond returns to the expanded state,
 * so the panel keeps fitting its content when that changes.
 */
export function useFitToContentHeight({
  containerRef,
  minHeight = 120,
}: UseFitToContentHeightOptions): UseFitToContentHeightResult {
  const [height, setHeight] = useState<number | null>(null);
  const [isResizing, setIsResizing] = useState(false);

  // Fixed height for a requested value, or null when the whole content fits
  const resolveHeight = useCallback(
    (value: number): number | null => {
      const contentHeight = containerRef.current?.scrollHeight ?? Infinity;
      if (value >= contentHeight) return null;
      return Math.max(minHeight, Math.round(value));
    },
    [containerRef, minHeight],
  );

  // Visible height, valid in both the expanded and the fixed state
  const measureHeight = useCallback(
    () => containerRef.current?.clientHeight ?? 0,
    [containerRef],
  );

  // Track active drag listeners so they can be removed on unmount mid-drag
  const cleanupRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    return () => {
      cleanupRef.current?.();
    };
  }, []);

  const startResize = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault();
      const startY = e.clientY;
      const startHeight = measureHeight();
      setIsResizing(true);

      const handleMove = (ev: PointerEvent) => {
        setHeight(resolveHeight(startHeight + (ev.clientY - startY)));
      };
      const cleanup = () => {
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', cleanup);
        cleanupRef.current = null;
        setIsResizing(false);
      };
      cleanupRef.current = cleanup;

      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', cleanup);
    },
    [measureHeight, resolveHeight],
  );

  const adjustHeight = useCallback(
    (delta: number) => {
      setHeight(resolveHeight(measureHeight() + delta));
    },
    [measureHeight, resolveHeight],
  );

  return { height, isResizing, startResize, adjustHeight };
}