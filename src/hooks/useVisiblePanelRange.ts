import { useEffect, useState } from 'react';

export interface PanelRange {
  /** Offset in px from the anchor's top edge */
  top: number;
  /** Height in px */
  height: number;
}

/**
 * Vertical range of a panel that is visible in the viewport, relative to an
 * anchor element, so a side element can mirror the panel's position and size.
 * A panel taller than the viewport is clipped to its visible part; bottomGap
 * keeps that clipped end above the viewport edge (room for content hanging
 * below the range). Returns null without a panel or when it is out of view.
 */
export function useVisiblePanelRange(
  anchorRef: React.RefObject<HTMLElement | null>,
  panel: HTMLElement | null,
  bottomGap = 0,
): PanelRange | null {
  const [range, setRange] = useState<PanelRange | null>(null);

  useEffect(() => {
    const update = () => {
      const anchor = anchorRef.current;
      if (!panel || !anchor) {
        setRange(null);
        return;
      }
      const panelRect = panel.getBoundingClientRect();
      const visibleTop = Math.max(panelRect.top, 0);
      const visibleBottom = Math.min(panelRect.bottom, window.innerHeight - bottomGap);
      if (visibleBottom <= visibleTop) {
        setRange(null);
        return;
      }
      const top = Math.round(visibleTop - anchor.getBoundingClientRect().top);
      const height = Math.round(visibleBottom - visibleTop);
      // Keep the previous object when nothing changed (avoids re-renders on scroll)
      setRange((prev) => (prev?.top === top && prev.height === height ? prev : { top, height }));
    };

    update();
    if (!panel) return;

    // Panel resize (handle, zoom, content) and layout shifts above it (body size)
    const observer = new ResizeObserver(update);
    observer.observe(panel);
    observer.observe(document.body);
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [anchorRef, panel, bottomGap]);

  return range;
}