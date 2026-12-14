// Characterization tests for the active-setlist item operations.
// Written before the DRY refactor (mutateActiveSetlist) to guarantee the
// refactor keeps behavior identical.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { useSetlistStore, BAND_SYNC_SETLIST_ID } from './useSetlistStore';
import type { SetlistItem } from '../types';

const store = () => useSetlistStore.getState();

function pauseId(items: SetlistItem[]): string {
  const pause = items.find((i) => i.type === 'pause');
  if (!pause || pause.type !== 'pause') throw new Error('no pause');
  return pause.id;
}

describe('useSetlistStore item operations', () => {
  beforeEach(async () => {
    useSetlistStore.setState({ setlists: [], activeSetlistId: null });
    await store().createSetlist('Test');
    await store().addSongToActiveSetlist('a');
    await store().addSongToActiveSetlist('b');
  });

  it('does not add the same song twice', async () => {
    await store().addSongToActiveSetlist('a');
    const songs = store().getActiveItems().filter((i) => i.type === 'song');
    expect(songs).toHaveLength(2);
  });

  it('inserts a pause after the given index', async () => {
    await store().addPause(0, 10);
    const items = store().getActiveItems();
    expect(items.map((i) => i.type)).toEqual(['song', 'pause', 'song']);
    const pause = items[1];
    expect(pause.type === 'pause' && pause.duration).toBe(10);
  });

  it('reorders items', async () => {
    await store().reorderItem(0, 1); // [a, b] -> [b, a]
    const songIds = store()
      .getActiveItems()
      .flatMap((i) => (i.type === 'song' ? [i.songId] : []));
    expect(songIds).toEqual(['b', 'a']);
  });

  it('is a no-op for an out-of-range reorder', async () => {
    const before = store().getActiveItems();
    await store().reorderItem(0, 5);
    expect(store().getActiveItems()).toEqual(before);
  });

  it('removes a pause by id', async () => {
    await store().addPause(0, 10);
    await store().removePause(pauseId(store().getActiveItems()));
    expect(store().getActiveItems().some((i) => i.type === 'pause')).toBe(false);
  });

  it('updates a pause duration', async () => {
    await store().addPause(0, 10);
    const id = pauseId(store().getActiveItems());
    await store().updatePause(id, 30);
    const pause = store().getActiveItems().find((i) => i.type === 'pause');
    expect(pause && pause.type === 'pause' && pause.duration).toBe(30);
  });

  it('renames the setlist', async () => {
    const id = store().activeSetlistId!;
    await store().renameSetlist(id, 'Renamed');
    expect(store().getActiveSetlist()?.name).toBe('Renamed');
  });
});

describe('useSetlistStore Band Sync', () => {
  const hostOrder: SetlistItem[] = [{ type: 'song', songId: 'host-1' }];
  const ownItems: SetlistItem[] = [{ type: 'song', songId: 'own-1' }];

  beforeEach(async () => {
    useSetlistStore.setState({
      setlists: [],
      activeSetlistId: null,
      inBandSync: false,
      preBandSyncSetlistId: null,
    });
    await store().createSetlist('Own');
    await store().replaceSetlistItems(store().activeSetlistId!, ownItems);
  });

  it('writes the host order into the Band Sync setlist and activates it', async () => {
    await store().applyBandSyncItems(hostOrder);
    expect(store().activeSetlistId).toBe(BAND_SYNC_SETLIST_ID);
    expect(store().getActiveItems()).toEqual(hostOrder);
  });

  it('never modifies the user\'s own setlist', async () => {
    const ownId = store().activeSetlistId!;
    await store().applyBandSyncItems(hostOrder);
    const own = store().setlists.find((s) => s.id === ownId);
    expect(own?.items).toEqual(ownItems);
  });

  it('reuses the Band Sync setlist on repeated syncs', async () => {
    await store().applyBandSyncItems(hostOrder);
    const update: SetlistItem[] = [{ type: 'song', songId: 'host-2' }];
    await store().applyBandSyncItems(update);
    expect(store().setlists.filter((s) => s.id === BAND_SYNC_SETLIST_ID)).toHaveLength(1);
    expect(store().getActiveItems()).toEqual(update);
  });

  it('restores the previously active setlist on leave', async () => {
    const ownId = store().activeSetlistId!;
    await store().applyBandSyncItems(hostOrder);
    await store().applyBandSyncItems(hostOrder);
    store().leaveBandSync();
    expect(store().activeSetlistId).toBe(ownId);
    expect(store().inBandSync).toBe(false);
  });

  it('keeps the Band Sync setlist after leaving', async () => {
    await store().applyBandSyncItems(hostOrder);
    store().leaveBandSync();
    expect(store().setlists.some((s) => s.id === BAND_SYNC_SETLIST_ID)).toBe(true);
  });

  it('falls back to another own setlist if the remembered one was deleted', async () => {
    const firstId = store().activeSetlistId!;
    const secondId = await store().createSetlist('Second');
    store().switchSetlist(firstId);
    await store().applyBandSyncItems(hostOrder);
    await store().deleteSetlist(firstId);
    store().leaveBandSync();
    expect(store().activeSetlistId).toBe(secondId);
  });

  it('works on a fresh profile without own setlists', async () => {
    useSetlistStore.setState({ setlists: [], activeSetlistId: null });
    await store().applyBandSyncItems(hostOrder);
    expect(store().getActiveItems()).toEqual(hostOrder);
    store().leaveBandSync();
    expect(store().activeSetlistId).toBeNull();
  });

  it('is a no-op to leave without having entered Band Sync', () => {
    const ownId = store().activeSetlistId;
    store().leaveBandSync();
    expect(store().activeSetlistId).toBe(ownId);
  });
});

describe('useSetlistStore import helpers', () => {
  beforeEach(async () => {
    useSetlistStore.setState({ setlists: [], activeSetlistId: null });
    await store().createSetlist('Gig');
  });

  it('finds a setlist by name, ignoring case and surrounding whitespace', () => {
    expect(store().findSetlistByName('  gig ')?.name).toBe('Gig');
    expect(store().findSetlistByName('Other')).toBeNull();
  });

  it('returns the name unchanged when it is free', () => {
    expect(store().getUniqueSetlistName('Other')).toBe('Other');
  });

  it('appends the next free counter when the name is taken', async () => {
    expect(store().getUniqueSetlistName('Gig')).toBe('Gig (2)');
    await store().createSetlist('Gig (2)');
    expect(store().getUniqueSetlistName('Gig')).toBe('Gig (3)');
    expect(store().getUniqueSetlistName('Gig (2)')).toBe('Gig (3)');
  });

  it('replaces the items of a setlist and keeps its id and name', async () => {
    const { id } = store().setlists[0];
    await store().replaceSetlistItems(id, [{ type: 'song', songId: 'x' }]);
    const updated = store().setlists.find((s) => s.id === id);
    expect(updated?.name).toBe('Gig');
    expect(updated?.items).toEqual([{ type: 'song', songId: 'x' }]);
  });
});