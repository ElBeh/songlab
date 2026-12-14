// Verifies the reentrant behavior of the remote-update guard.
// A boolean flag would fail the nested and overlapping cases because the
// first inner `finally` would clear it while an outer call is still running.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Socket } from 'socket.io-client';
import {
  isRemoteUpdate,
  runAsRemote,
  setSyncSocket,
  emitRequest,
  emitRequestResponse,
  emitControllerGrant,
  emitControllerRevoke,
} from './syncEmitter';
import { useSyncStore } from '../stores/useSyncStore';

describe('syncEmitter remote guard', () => {
  it('reports remote only inside runAsRemote', async () => {
    expect(isRemoteUpdate()).toBe(false);
    await runAsRemote(() => {
      expect(isRemoteUpdate()).toBe(true);
    });
    expect(isRemoteUpdate()).toBe(false);
  });

  it('stays remote through nested calls', async () => {
    await runAsRemote(async () => {
      expect(isRemoteUpdate()).toBe(true);
      await runAsRemote(async () => {
        expect(isRemoteUpdate()).toBe(true);
      });
      // Still remote after the inner call settles
      expect(isRemoteUpdate()).toBe(true);
    });
    expect(isRemoteUpdate()).toBe(false);
  });

  it('stays remote until the last overlapping call settles', async () => {
    let releaseA!: () => void;
    let releaseB!: () => void;
    const gateA = new Promise<void>((resolve) => { releaseA = resolve; });
    const gateB = new Promise<void>((resolve) => { releaseB = resolve; });

    const a = runAsRemote(async () => { await gateA; });
    const b = runAsRemote(async () => { await gateB; });
    expect(isRemoteUpdate()).toBe(true);

    releaseA();
    await a;
    // B is still in flight, so we must remain remote
    expect(isRemoteUpdate()).toBe(true);

    releaseB();
    await b;
    expect(isRemoteUpdate()).toBe(false);
  });
});

describe('syncEmitter host request guards', () => {
  const emit = vi.fn();

  function connectAs(role: 'host' | 'viewer', isController = false) {
    setSyncSocket({ connected: true, emit } as unknown as Socket);
    useSyncStore.setState({ status: 'connected', role, isController });
  }

  beforeEach(() => {
    emit.mockClear();
  });

  it('lets a viewer send requests', () => {
    connectAs('viewer');
    expect(emitRequest('nextSong')).toBe(true);
    expect(emit).toHaveBeenCalledWith('request:send', { kind: 'nextSong' });
  });

  it('does not send requests from the host', () => {
    connectAs('host');
    expect(emitRequest('nextSong')).toBe(false);
    expect(emit).not.toHaveBeenCalled();
  });

  it('does not send a control request from the active controller', () => {
    connectAs('viewer', true);
    expect(emitRequest('control')).toBe(false);
    expect(emit).not.toHaveBeenCalled();
  });

  it('does not send requests while disconnected', () => {
    connectAs('viewer');
    useSyncStore.setState({ status: 'disconnected' });
    expect(emitRequest('nextSong')).toBe(false);
  });

  it('restricts responses, grant and revoke to the host', () => {
    connectAs('viewer');
    emitRequestResponse('req-1', true);
    emitControllerGrant('peer-1');
    emitControllerRevoke();
    expect(emit).not.toHaveBeenCalled();

    connectAs('host');
    emitRequestResponse('req-1', true);
    emitControllerGrant('peer-1');
    emitControllerRevoke();
    expect(emit.mock.calls.map(([event]) => event)).toEqual([
      'request:respond',
      'controller:grant',
      'controller:revoke',
    ]);
  });
});