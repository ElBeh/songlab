import { create } from 'zustand';
import type { SyncRole, PeerInfo, SetlistInfoPayload, HostRequestKind } from '../../shared/syncProtocol';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected';

interface SyncStore {
  // Connection
  status: ConnectionStatus;
  serverUrl: string | null;
  peerId: string | null;
  role: SyncRole | null;
  peers: PeerInfo[];
  error: string | null;

  // Controller
  isController: boolean;
  controllerId: string | null;

  // Own requests to the host that are still unanswered (viewer side)
  pendingRequests: HostRequestKind[];

  // Synced playback (viewer receives from host)
  syncedTime: number;
  syncedIsPlaying: boolean;
  syncedCountdown: number | null;
  syncedAutoAdvance: boolean;
  syncedTickPosition: number | null;
  syncedCountInBeat: number | null;

  // Synced setlists (viewer receives all host setlists for browsing/switching)
  syncedSetlists: SetlistInfoPayload[];
  syncedActiveSetlistId: string | null;

  // Actions
  setStatus: (status: ConnectionStatus) => void;
  setSession: (peerId: string, role: SyncRole, peers: PeerInfo[]) => void;
  setServerUrl: (url: string | null) => void;
  addPeer: (peer: PeerInfo) => void;
  removePeer: (peerId: string) => void;
  setError: (error: string | null) => void;
  setController: (peerId: string) => void;
  clearController: () => void;
  setRequestPending: (kind: HostRequestKind, pending: boolean) => void;
  setSyncedPlayback: (time: number, isPlaying: boolean, countdown?: number | null, autoAdvance?: boolean, tickPosition?: number | null, countInBeat?: number | null) => void;
  setSyncedSetlists: (setlists: SetlistInfoPayload[], activeSetlistId: string | null) => void;
  reset: () => void;
}

const initialState = {
  status: 'disconnected' as ConnectionStatus,
  serverUrl: null,
  peerId: null,
  role: null,
  peers: [],
  error: null,
  isController: false,
  controllerId: null,
  pendingRequests: [] as HostRequestKind[],
  syncedTime: 0,
  syncedIsPlaying: false,
  syncedCountdown: null,
  syncedAutoAdvance: false,
  syncedTickPosition: null,
  syncedCountInBeat: null,
  syncedSetlists: [] as SetlistInfoPayload[],
  syncedActiveSetlistId: null as string | null,
};

export const useSyncStore = create<SyncStore>((set) => ({
  ...initialState,

  setStatus: (status) => set({ status, error: status === 'connected' ? null : undefined }),
  setSession: (peerId, role, peers) => set({ peerId, role, peers, status: 'connected', error: null }),
  setServerUrl: (url) => set({ serverUrl: url }),
  addPeer: (peer) => set((state) => ({
    peers: [...state.peers.filter((p) => p.peerId !== peer.peerId), peer],
  })),
  removePeer: (peerId) => set((state) => ({
    peers: state.peers.filter((p) => p.peerId !== peerId),
  })),
  setError: (error) => set({ error }),
  setController: (peerId) => set((state) => ({
    controllerId: peerId,
    isController: peerId === state.peerId,
  })),
  clearController: () => set({ controllerId: null, isController: false }),
  setRequestPending: (kind, pending) => set((state) => ({
    pendingRequests: pending
      ? [...state.pendingRequests.filter((k) => k !== kind), kind]
      : state.pendingRequests.filter((k) => k !== kind),
  })),
  setSyncedPlayback: (time, isPlaying, countdown, autoAdvance, tickPosition, countInBeat) => set({
    syncedTime: time,
    syncedIsPlaying: isPlaying,
    syncedCountdown: countdown ?? null,
    syncedAutoAdvance: autoAdvance ?? false,
    syncedTickPosition: tickPosition ?? null,
    syncedCountInBeat: countInBeat ?? null,
  }),
  setSyncedSetlists: (setlists, activeSetlistId) => set({
    syncedSetlists: setlists,
    syncedActiveSetlistId: activeSetlistId,
  }),
  reset: () => set(initialState),
}));