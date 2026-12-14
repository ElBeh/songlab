// Tests for the host's control management in the Band Sync peer list.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { SyncStatus } from './SyncStatus';
import { useSyncStore } from '../../stores/useSyncStore';
import type { PeerInfo, SyncRole } from '../../../shared/syncProtocol';

const { emitControllerGrant, emitControllerRevoke } = vi.hoisted(() => ({
  emitControllerGrant: vi.fn(),
  emitControllerRevoke: vi.fn(),
}));
vi.mock('../../services/syncEmitter', () => ({ emitControllerGrant, emitControllerRevoke }));

function peer(peerId: string, displayName: string, role: SyncRole): PeerInfo {
  return { peerId, displayName, role, canControl: role === 'host' };
}

const PEERS = [peer('h', 'Hanna', 'host'), peer('a', 'Alex', 'viewer'), peer('b', 'Ben', 'viewer')];

function openPanel(role: SyncRole, controllerId: string | null) {
  useSyncStore.setState({
    status: 'connected',
    role,
    peerId: role === 'host' ? 'h' : 'a',
    peers: PEERS,
    controllerId,
  });
  render(<SyncStatus onConnect={() => {}} onDisconnect={() => {}} />);
  fireEvent.click(screen.getAllByRole('button')[0]);
}

describe('SyncStatus control management', () => {
  beforeEach(() => {
    useSyncStore.getState().reset();
    emitControllerGrant.mockClear();
    emitControllerRevoke.mockClear();
  });

  it('lets the host give control to a viewer', () => {
    openPanel('host', null);
    fireEvent.click(screen.getAllByRole('button', { name: 'Give control' })[0]);
    expect(emitControllerGrant).toHaveBeenCalledWith('a');
  });

  it('marks the controller and lets the host revoke', () => {
    openPanel('host', 'b');
    expect(screen.getByText('controller')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Revoke' }));
    expect(emitControllerRevoke).toHaveBeenCalledOnce();
    // The other viewer can still be given control (replaces the controller)
    expect(screen.getAllByRole('button', { name: 'Give control' })).toHaveLength(1);
  });

  it('shows no control buttons to viewers', () => {
    openPanel('viewer', 'b');
    expect(screen.queryByRole('button', { name: 'Give control' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Revoke' })).not.toBeInTheDocument();
  });
});