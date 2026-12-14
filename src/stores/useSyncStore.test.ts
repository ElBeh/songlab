// Pins the pending-request bookkeeping used for "Requested..." states.
import { describe, it, expect, beforeEach } from 'vitest';
import { useSyncStore } from './useSyncStore';

describe('useSyncStore pending requests', () => {
  beforeEach(() => {
    useSyncStore.getState().reset();
  });

  it('marks a request kind as pending once', () => {
    useSyncStore.getState().setRequestPending('control', true);
    useSyncStore.getState().setRequestPending('control', true);
    expect(useSyncStore.getState().pendingRequests).toEqual(['control']);
  });

  it('clears only the given kind', () => {
    useSyncStore.getState().setRequestPending('control', true);
    useSyncStore.getState().setRequestPending('nextSong', true);
    useSyncStore.getState().setRequestPending('control', false);
    expect(useSyncStore.getState().pendingRequests).toEqual(['nextSong']);
  });

  it('clears all pending requests on reset', () => {
    useSyncStore.getState().setRequestPending('nextSong', true);
    useSyncStore.getState().reset();
    expect(useSyncStore.getState().pendingRequests).toEqual([]);
  });
});