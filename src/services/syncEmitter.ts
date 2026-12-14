// Module-level sync emitter.
// Holds the active socket.io reference and provides typed emit helpers.
// The remote flag prevents echo loops: when applying an incoming event
// from the server to a store, the store's emit call is suppressed.

import type { Socket } from 'socket.io-client';
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  PlaybackState,
  MarkerSyncPayload,
  TabSyncPayload,
  SheetSyncPayload,
  SongDataPayload,
  SetlistSyncPayload,
  ControlCommand,
  HostRequestKind,
} from '../../shared/syncProtocol';
import { useSyncStore } from '../stores/useSyncStore';

type SyncSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let _socket: SyncSocket | null = null;
// Depth counter instead of a boolean so that nested or overlapping
// runAsRemote calls keep the remote state active until the outermost
// one settles (a boolean would be cleared by the first inner finally).
let _remoteDepth = 0;

// --- Socket management ---

export function setSyncSocket(socket: SyncSocket | null): void {
  _socket = socket;
}

// --- Remote flag (prevents echo) ---

export function isRemoteUpdate(): boolean {
  return _remoteDepth > 0;
}

/**
 * Run a callback with the remote flag set.
 * Store mutations inside `fn` will not trigger re-broadcasts.
 * Reentrant: nested and overlapping calls are tracked via a depth counter.
 */
export async function runAsRemote(fn: () => void | Promise<void>): Promise<void> {
  _remoteDepth += 1;
  try {
    await fn();
  } finally {
    _remoteDepth -= 1;
  }
}

// --- Guard: only emit when connected ---

function canEmit(): boolean {
  if (_remoteDepth > 0) return false;
  if (!_socket?.connected) return false;
  return useSyncStore.getState().status === 'connected';
}

// --- Host-only guard ---

function isHost(): boolean {
  return useSyncStore.getState().role === 'host';
}

// --- Emit helpers ---

export function emitPlaybackUpdate(state: PlaybackState): void {
  if (!canEmit() || !isHost()) return;
  _socket!.emit('playback:update', state);
}

export function emitSongSelect(songId: string): void {
  if (!canEmit() || !isHost()) return;
  _socket!.emit('song:select', { songId });
}

export function emitSongData(payload: SongDataPayload): void {
  if (!canEmit() || !isHost()) return;
  _socket!.emit('song:data', payload);
}

export function emitMarkerSave(marker: MarkerSyncPayload): void {
  if (!canEmit()) return;
  _socket!.emit('marker:save', { marker });
}

export function emitMarkerDelete(markerId: string, songId: string): void {
  if (!canEmit()) return;
  _socket!.emit('marker:delete', { markerId, songId });
}

export function emitTabSave(tab: TabSyncPayload): void {
  if (!canEmit()) return;
  _socket!.emit('tab:save', { tab });
}

export function emitTabDelete(tabId: string, songId: string): void {
  if (!canEmit()) return;
  _socket!.emit('tab:delete', { tabId, songId });
}

export function emitSheetSave(sheet: SheetSyncPayload): void {
  if (!canEmit()) return;
  _socket!.emit('sheet:save', { sheet });
}

export function emitSheetDelete(sheetId: string, songId: string): void {
  if (!canEmit()) return;
  _socket!.emit('sheet:delete', { sheetId, songId });
}

export function emitSetlistSync(payload: SetlistSyncPayload): void {
  if (!canEmit() || !isHost()) return;
  _socket!.emit('setlist:sync', payload);
}

// --- Host requests ---

/**
 * Viewer asks the host for control or the next song.
 * Returns whether the request was sent, so the caller can mark it pending.
 */
export function emitRequest(kind: HostRequestKind): boolean {
  if (!canEmit() || isHost()) return false;
  if (kind === 'control' && useSyncStore.getState().isController) return false;
  _socket!.emit('request:send', { kind });
  return true;
}

/** Host answers a pending request. */
export function emitRequestResponse(requestId: string, accept: boolean): void {
  if (!canEmit() || !isHost()) return;
  _socket!.emit('request:respond', { requestId, accept });
}

// --- Controller role ---

export function emitControllerRelease(): void {
  if (!canEmit()) return;
  _socket!.emit('controller:release');
}

/** Host gives control to a viewer; replaces the current controller. */
export function emitControllerGrant(peerId: string): void {
  if (!canEmit() || !isHost()) return;
  _socket!.emit('controller:grant', { peerId });
}

/** Host takes control away from the current controller. */
export function emitControllerRevoke(): void {
  if (!canEmit() || !isHost()) return;
  _socket!.emit('controller:revoke');
}

// --- Controller transport commands ---

export function emitControlCommand(command: ControlCommand): void {
  if (!canEmit()) return;
  const { isController } = useSyncStore.getState();
  if (!isController && !isHost()) return;
  _socket!.emit('control:command', command);
}