// Tests for the fit-to-content panel height (expanded by default, manual resize).
import { describe, it, expect } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useFitToContentHeight } from './useFitToContentHeight';

/** Panel element with fixed layout values (jsdom does not compute layout) */
function createPanel(contentHeight: number, visibleHeight: number): HTMLDivElement {
  const el = document.createElement('div');
  Object.defineProperty(el, 'scrollHeight', { configurable: true, value: contentHeight });
  Object.defineProperty(el, 'clientHeight', { configurable: true, value: visibleHeight });
  return el;
}

function renderWithPanel(panel: HTMLDivElement) {
  const containerRef = { current: panel };
  return renderHook(() => useFitToContentHeight({ containerRef, minHeight: 120 }));
}

describe('useFitToContentHeight', () => {
  it('starts expanded to the full content', () => {
    const { result } = renderWithPanel(createPanel(900, 900));
    expect(result.current.height).toBeNull();
  });

  it('switches to a fixed height when made smaller', () => {
    const { result } = renderWithPanel(createPanel(900, 900));
    act(() => result.current.adjustHeight(-300));
    expect(result.current.height).toBe(600);
  });

  it('clamps to the minimum height', () => {
    const { result } = renderWithPanel(createPanel(900, 200));
    act(() => result.current.adjustHeight(-500));
    expect(result.current.height).toBe(120);
  });

  it('returns to the expanded state when resized to the content height', () => {
    const { result } = renderWithPanel(createPanel(900, 800));
    act(() => result.current.adjustHeight(-100));
    expect(result.current.height).toBe(700);
    act(() => result.current.adjustHeight(200));
    expect(result.current.height).toBeNull();
  });
});