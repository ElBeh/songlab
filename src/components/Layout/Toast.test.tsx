// Tests for regular and action toasts (store behavior and rendering).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ToastContainer } from './Toast';
import { useToastStore } from '../../stores/useToastStore';

describe('toasts', () => {
  beforeEach(() => {
    useToastStore.setState({ toasts: [] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('auto-dismisses a regular toast', () => {
    vi.useFakeTimers();
    useToastStore.getState().addToast('Saved', 'success', 1000);
    vi.advanceTimersByTime(1000);
    expect(useToastStore.getState().toasts).toHaveLength(0);
  });

  it('keeps an action toast until an action is chosen', () => {
    vi.useFakeTimers();
    useToastStore.getState().addActionToast('Request', [{ label: 'Accept', onClick: () => {} }]);
    vi.advanceTimersByTime(60_000);
    expect(useToastStore.getState().toasts).toHaveLength(1);
  });

  it('runs the chosen action and removes the toast', () => {
    const onAccept = vi.fn();
    const onDeny = vi.fn();
    useToastStore.getState().addActionToast('A requests control', [
      { label: 'Accept', onClick: onAccept },
      { label: 'Deny', onClick: onDeny },
    ]);
    render(<ToastContainer />);

    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));

    expect(onAccept).toHaveBeenCalledOnce();
    expect(onDeny).not.toHaveBeenCalled();
    expect(screen.queryByText('A requests control')).not.toBeInTheDocument();
  });

  it('shows no dismiss button on an action toast', () => {
    useToastStore.getState().addActionToast('Request', [{ label: 'Accept', onClick: () => {} }]);
    render(<ToastContainer />);
    expect(screen.queryByRole('button', { name: 'Dismiss' })).not.toBeInTheDocument();
  });

  it('removes an action toast by the returned id', () => {
    const id = useToastStore.getState().addActionToast('Request', [{ label: 'Accept', onClick: () => {} }]);
    useToastStore.getState().removeToast(id);
    expect(useToastStore.getState().toasts).toHaveLength(0);
  });
});