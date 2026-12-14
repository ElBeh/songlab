// Pins the sheet preference behavior: synced song data must select the
// user's preferred sheet type just like local loading does.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { useTabStore, pickPreferredSheetId } from './useTabStore';
import type { TabSheet, TabSheetType } from '../types';

function sheet(id: string, type: TabSheetType, order: number): TabSheet {
  return { id, songId: 'song-1', name: id, type, order };
}

const SHEETS = [sheet('s-guitar', 'Guitar', 0), sheet('s-bass', 'Bass', 1)];

describe('pickPreferredSheetId', () => {
  it('returns the sheet matching the preferred type', () => {
    expect(pickPreferredSheetId(SHEETS, 'Bass')).toBe('s-bass');
  });

  it('falls back to the first sheet without a matching type', () => {
    expect(pickPreferredSheetId(SHEETS, 'Keys')).toBe('s-guitar');
  });

  it('falls back to the first sheet without a preference', () => {
    expect(pickPreferredSheetId(SHEETS, null)).toBe('s-guitar');
  });

  it('returns null for an empty sheet list', () => {
    expect(pickPreferredSheetId([], 'Bass')).toBeNull();
  });
});

describe('useTabStore remote apply', () => {
  beforeEach(() => {
    useTabStore.setState({
      tabs: {},
      sheets: [],
      activeMarkerId: null,
      activeSheetId: null,
      preferredSheetType: null,
    });
  });

  it('selects the preferred sheet type for synced sheets', async () => {
    useTabStore.setState({ preferredSheetType: 'Bass' });
    // Deliberately unsorted: the store sorts by order before picking
    await useTabStore.getState().applyRemoteTabsAndSheets([], [SHEETS[1], SHEETS[0]], null);
    expect(useTabStore.getState().activeSheetId).toBe('s-bass');
  });

  it('selects the first sheet when no preference is set', async () => {
    await useTabStore.getState().applyRemoteTabsAndSheets([], [SHEETS[1], SHEETS[0]], null);
    expect(useTabStore.getState().activeSheetId).toBe('s-guitar');
  });
});