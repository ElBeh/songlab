// Pins the version 9 repair: a database that reached version 8 without the
// setlists store gets the missing store, and existing data survives.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeAll } from 'vitest';
import { saveSetlist, getAllSetlists, getAllSongs } from './db';
import type { Setlist } from '../types';

/** Create 'songlab' at version 8 with every store except setlists. */
function createBrokenV8Database(): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('songlab', 8);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore('songs', { keyPath: 'id' });
      db.createObjectStore('markers', { keyPath: 'id' }).createIndex('by-song', 'songId');
      db.createObjectStore('tabs', { keyPath: 'id' }).createIndex('by-song', 'songId');
      db.createObjectStore('tabSheets', { keyPath: 'id' }).createIndex('by-song', 'songId');
      db.createObjectStore('config', { keyPath: 'key' });
      db.createObjectStore('audioFiles', { keyPath: 'songId' });
      db.createObjectStore('gpFiles', { keyPath: 'songId' });
    };
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction('songs', 'readwrite');
      tx.objectStore('songs').put({ id: 'song-1', title: 'Existing song' });
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    };
    request.onerror = () => reject(request.error);
  });
}

describe('db schema repair', () => {
  beforeAll(async () => {
    await createBrokenV8Database();
  });

  it('creates the missing setlists store on upgrade', async () => {
    const setlist: Setlist = {
      id: 'setlist-1',
      name: 'Gig',
      items: [{ type: 'song', songId: 'song-1' }],
      isDefault: false,
      createdAt: 1,
    };
    await saveSetlist(setlist);
    expect(await getAllSetlists()).toEqual([setlist]);
  });

  it('keeps existing data', async () => {
    const songs = await getAllSongs();
    expect(songs.map((s) => s.id)).toEqual(['song-1']);
  });
});