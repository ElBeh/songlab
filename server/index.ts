import os from 'node:os';
import express from 'express';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  PeerInfo,
  PlaybackState,
  SongDataPayload,
  SetlistSyncPayload,
  SessionSnapshot,
  SyncRole,
  HostRequestKind,
} from '../shared/syncProtocol.js';

// --- Config ---

const PORT = Number(process.env.PORT) || 3000;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '..', 'dist');

// --- Express ---

const app = express();
const httpServer = createServer(app);

// Serve Vite production build
app.use(express.static(DIST_DIR));

// --- API: Fetch setlist from external URL ---

const MAX_SETLIST_SIZE = 50 * 1024 * 1024; // 50 MB
const FETCH_TIMEOUT_MS = 15_000;

// CORS for API routes (allow Vite dev server)
const API_CORS_ORIGINS = [
  'http://localhost:5173', 'http://127.0.0.1:5173',
  'http://localhost:5174', 'http://127.0.0.1:5174',
];

function isPrivateUrl(urlString: string): boolean {
  try {
    const parsed = new URL(urlString);
    // URL keeps IPv6 hostnames in brackets — strip them for matching
    const hostname = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();

    if (hostname.includes(':')) {
      // IPv6: loopback, unspecified, link-local (fe80::/10),
      // unique local (fc00::/7), and IPv4-mapped addresses
      return (
        hostname === '::1' ||
        hostname === '::' ||
        hostname.startsWith('fe80:') ||
        hostname.startsWith('fc') ||
        hostname.startsWith('fd') ||
        hostname.startsWith('::ffff:')
      );
    }

    return (
      hostname === 'localhost' ||
      hostname === '0.0.0.0' ||
      /^127\./.test(hostname) ||
      /^10\./.test(hostname) ||
      /^192\.168\./.test(hostname) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(hostname) ||
      // Link-local incl. cloud metadata endpoints (169.254.169.254)
      /^169\.254\./.test(hostname) ||
      hostname.endsWith('.local') ||
      hostname.endsWith('.internal')
    );
  } catch {
    return true;
  }
}

/**
 * Fetch with manual redirect handling: every hop is re-validated against
 * the HTTPS and private-URL rules, so a redirect cannot be used to reach
 * internal services (SSRF). Cloud providers (Dropbox, Google Drive) rely
 * on redirects for direct downloads, which is why they cannot simply be
 * disabled. Note: DNS rebinding is not covered — that would require
 * resolving and pinning IPs, which is out of proportion for a LAN tool.
 */
const MAX_REDIRECTS = 5;

async function fetchWithValidatedRedirects(
  startUrl: string,
  init: { signal: AbortSignal; headers: Record<string, string> },
): Promise<Response> {
  let currentUrl = startUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!currentUrl.startsWith('https://')) {
      throw new Error('Redirected to a non-HTTPS URL');
    }
    if (isPrivateUrl(currentUrl)) {
      throw new Error('Redirected to a private/local URL');
    }

    const response = await fetch(currentUrl, { ...init, redirect: 'manual' });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        throw new Error(`Redirect (${response.status}) without Location header`);
      }
      currentUrl = new URL(location, currentUrl).toString();
      continue;
    }

    return response;
  }

  throw new Error(`Too many redirects (more than ${MAX_REDIRECTS})`);
}

/** Transform cloud sharing links into direct download URLs */
function toDirectDownloadUrl(url: string): string {
  // Dropbox: replace dl=0 with dl=1 to force direct download
  if (url.match(/^https:\/\/(www\.)?dropbox\.com\//)) {
    return url.replace(/[?&]dl=0/, (m) => m[0] + 'dl=1');
  }

  // Google Drive: https://drive.google.com/file/d/{fileId}/...
  // → https://drive.google.com/uc?export=download&id={fileId}
  const gdMatch = url.match(/^https:\/\/drive\.google\.com\/file\/d\/([^/]+)/);
  if (gdMatch) {
    return `https://drive.google.com/uc?export=download&id=${gdMatch[1]}`;
  }

  return url;
}


// Report the server's LAN addresses so hosts can display a join QR code.
app.get('/api/server-info', (req, res) => {
  // CORS (same policy as /api/fetch-setlist)
  const origin = req.headers.origin;
  if (origin && API_CORS_ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  }

  const addresses: string[] = [];
  for (const ifaces of Object.values(os.networkInterfaces())) {
    for (const iface of ifaces ?? []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        addresses.push(`http://${iface.address}:${PORT}`);
      }
    }
  }
  res.json({ port: PORT, addresses });
});

app.get('/api/fetch-setlist', async (req, res) => {
  // CORS
  const origin = req.headers.origin;
  if (origin && API_CORS_ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  }

  const url = req.query.url;
  if (typeof url !== 'string' || !url) {
    res.status(400).json({ error: 'Missing "url" query parameter' });
    return;
  }

  if (!url.startsWith('https://')) {
    res.status(400).json({ error: 'Only HTTPS URLs are allowed' });
    return;
  }

  if (isPrivateUrl(url)) {
    res.status(400).json({ error: 'Private/local URLs are not allowed' });
    return;
  }

  try {
    const downloadUrl = toDirectDownloadUrl(url);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    const response = await fetchWithValidatedRedirects(downloadUrl, {
      signal: controller.signal,
      headers: {
        'Accept': 'application/json, */*',
        'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36',
      },
    });
    clearTimeout(timeout);

    if (!response.ok) {
      res.status(502).json({ error: `Remote server returned ${response.status}` });
      return;
    }

    // Check content length if available
    const contentLength = response.headers.get('content-length');
    if (contentLength && parseInt(contentLength, 10) > MAX_SETLIST_SIZE) {
      res.status(413).json({ error: 'File exceeds 50 MB size limit' });
      return;
    }

    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > MAX_SETLIST_SIZE) {
      res.status(413).json({ error: 'File exceeds 50 MB size limit' });
      return;
    }

    const text = new TextDecoder().decode(buffer);
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      res.status(422).json({ error: 'Response is not valid JSON' });
      return;
    }

    // Basic setlist format validation: accept the legacy single-setlist format
    // ({ entries: [...] }) and the v2 multi-setlist format
    // ({ version: 2, setlists: [...], songs: [...] }).
    const record =
      typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : null;
    const isLegacyFormat = record !== null && Array.isArray(record.entries);
    const isV2Format =
      record !== null &&
      record.version === 2 &&
      Array.isArray(record.setlists) &&
      Array.isArray(record.songs);

    if (!isLegacyFormat && !isV2Format) {
      res.status(422).json({
        error: 'Invalid setlist format: expected { entries: [...] } or { version: 2, setlists: [...] }',
      });
      return;
    }

    console.log(`[api] Fetched setlist from ${url} (${buffer.byteLength} bytes)`);
    res.json(data);
  } catch (error: unknown) {
    if (error instanceof Error && error.name === 'AbortError') {
      res.status(504).json({ error: 'Request timed out after 15 seconds' });
      return;
    }
    if (
      error instanceof Error &&
      (error.message.startsWith('Redirected to') || error.message.startsWith('Too many redirects'))
    ) {
      res.status(400).json({ error: error.message });
      return;
    }
    console.error('[api] Fetch setlist error:', error);
    res.status(502).json({ error: 'Failed to fetch from the provided URL' });
  }
});

// SPA fallback – all non-asset routes serve index.html
app.get('/{*splat}', (_req, res) => {
  res.sendFile(path.join(DIST_DIR, 'index.html'));
});

// --- Socket.io ---

const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: {
    // Allow Vite dev server to connect during development
    origin: [
      'http://localhost:5173', 'http://127.0.0.1:5173',
      'http://localhost:5174', 'http://127.0.0.1:5174',
    ],
  },
});

// --- Session state (in-memory, single room) ---

const peers = new Map<string, PeerInfo>();
// socket id → client id. Server-internal: lets a reconnecting client (new
// socket id, same client id) take over the role of its previous socket.
const clientIds = new Map<string, string>();
let hostId: string | null = null;
let controllerId: string | null = null;
let activeSongId: string | null = null;
let playbackState: PlaybackState | null = null;
let songData: SongDataPayload | null = null;
let setlistData: SetlistSyncPayload | null = null;

// Pending host requests: at most one per peer and kind. Ignoring repeats
// while one is pending also acts as rate limit.
interface PendingRequest {
  requestId: string;
  kind: HostRequestKind;
  peerId: string;
}
const pendingRequests = new Map<string, PendingRequest>();
let requestCounter = 0;

function isHost(socketId: string): boolean {
  return socketId === hostId;
}

function isController(socketId: string): boolean {
  return socketId === controllerId;
}

function canControl(socketId: string): boolean {
  return isHost(socketId) || isController(socketId);
}

/** Find a previous socket of the same client that is still registered. */
function findStaleSocketId(clientId: string, currentSocketId: string): string | null {
  for (const [socketId, id] of clientIds) {
    if (id === clientId && socketId !== currentSocketId) return socketId;
  }
  return null;
}

function findPendingRequest(peerId: string, kind: HostRequestKind): PendingRequest | null {
  for (const request of pendingRequests.values()) {
    if (request.peerId === peerId && request.kind === kind) return request;
  }
  return null;
}

/** Drop a pending request and tell the host to remove its prompt. */
function cancelRequest(request: PendingRequest): void {
  pendingRequests.delete(request.requestId);
  if (hostId !== null) {
    io.to(hostId).emit('request:cancelled', { requestId: request.requestId });
  }
}

function cancelRequestsOf(peerId: string, kind?: HostRequestKind): void {
  for (const request of [...pendingRequests.values()]) {
    if (request.peerId === peerId && (kind === undefined || request.kind === kind)) {
      cancelRequest(request);
    }
  }
}

/** Forward a viewer request to the host (deduplicated per peer and kind). */
function submitRequest(socketId: string, kind: HostRequestKind): void {
  const peer = peers.get(socketId);
  if (!peer || isHost(socketId)) return;

  if (hostId === null) {
    if (kind === 'control') {
      io.to(socketId).emit('controller:denied', { reason: 'No host in session' });
    } else {
      io.to(socketId).emit('request:resolved', { kind, accepted: false });
    }
    return;
  }

  if (kind === 'control' && isController(socketId)) return;
  if (findPendingRequest(socketId, kind)) return;

  requestCounter += 1;
  const request: PendingRequest = { requestId: `req-${requestCounter}`, kind, peerId: socketId };
  pendingRequests.set(request.requestId, request);
  io.to(hostId).emit('request:received', { ...request, displayName: peer.displayName });
  console.log(`[sync] ${peer.displayName} requested ${kind}`);
}

/** Make a peer the controller. A new grant replaces the current controller. */
function grantController(peerId: string): void {
  const peer = peers.get(peerId);
  if (!peer || isHost(peerId) || controllerId === peerId) return;

  if (controllerId !== null) {
    const previous = peers.get(controllerId);
    if (previous) previous.canControl = false;
  }

  controllerId = peerId;
  peer.canControl = true;
  // A pending control request of the new controller is settled now
  cancelRequestsOf(peerId, 'control');
  io.emit('controller:granted', { peerId });
  console.log(`[sync] ${peer.displayName} became controller`);
}

function releaseController(): void {
  if (controllerId === null) return;
  const releasedId = controllerId;
  const peer = peers.get(releasedId);
  if (peer) peer.canControl = false;
  controllerId = null;
  io.emit('controller:released', { peerId: releasedId });
  console.log(`[sync] ${peer?.displayName ?? releasedId} released controller`);
}

function buildSnapshot(socketId: string, role: SyncRole): SessionSnapshot {
  return {
    peerId: socketId,
    role,
    peers: Array.from(peers.values()),
    activeSongId,
    playback: playbackState,
    songData,
    setlist: setlistData,
    controllerId,
  };
}

// --- Connection handling ---

io.on('connection', (socket) => {
  console.log(`[sync] Client connected: ${socket.id}`);

  // --- Join session ---

  socket.on('session:join', ({ role, displayName, clientId }) => {
    // Repeated join on the same socket: keep the assigned role and only
    // resend the welcome snapshot. Re-evaluating the role here would
    // downgrade a host, because hostId already points to this socket.
    const existing = peers.get(socket.id);
    if (existing) {
      socket.emit('session:welcome', buildSnapshot(socket.id, existing.role));
      console.log(`[sync] ${existing.displayName} re-sent join (${socket.id}), role kept`);
      return;
    }

    // Reconnect of a known client: the previous socket may still be
    // registered until the server's ping timeout detects it. The new socket
    // takes over the previous socket's host and controller roles.
    const staleId = clientId ? findStaleSocketId(clientId, socket.id) : null;
    const tookOverHost = staleId !== null && staleId === hostId;
    const tookOverController = staleId !== null && staleId === controllerId;

    if (staleId !== null) {
      peers.delete(staleId);
      clientIds.delete(staleId);
      // Pending requests stay valid and now belong to the new socket
      for (const request of pendingRequests.values()) {
        if (request.peerId === staleId) request.peerId = socket.id;
      }
      io.emit('session:peer-left', { peerId: staleId });
    }

    // First joiner with role 'host' becomes the host.
    // If a host already exists, downgrade to viewer.
    const assignedRole: SyncRole =
      tookOverHost || (role === 'host' && hostId === null) ? 'host' : 'viewer';

    if (assignedRole === 'host') {
      hostId = socket.id;
    }
    if (tookOverController) {
      controllerId = socket.id;
    }

    const peer: PeerInfo = {
      peerId: socket.id,
      displayName,
      role: assignedRole,
      canControl: assignedRole === 'host' || tookOverController,
    };
    peers.set(socket.id, peer);
    if (clientId) clientIds.set(socket.id, clientId);

    // Send snapshot to the joining client
    socket.emit('session:welcome', buildSnapshot(socket.id, assignedRole));

    // Notify everyone else
    socket.broadcast.emit('session:peer-joined', peer);
    if (tookOverController) {
      socket.broadcast.emit('controller:granted', { peerId: socket.id });
    }

    // Close the previous socket last. Its disconnect handler finds no
    // registered peer anymore and leaves the session state untouched.
    if (staleId !== null) {
      io.sockets.sockets.get(staleId)?.disconnect(true);
      console.log(`[sync] ${displayName} reconnected, replaced stale socket ${staleId}`);
    }

    console.log(`[sync] ${displayName} joined as ${assignedRole} (${socket.id})`);
  });

  // --- Host requests ---

  socket.on('request:send', ({ kind }) => {
    if (kind !== 'control' && kind !== 'nextSong') return;
    submitRequest(socket.id, kind);
  });

  socket.on('request:respond', ({ requestId, accept }) => {
    if (!isHost(socket.id)) return;
    const request = pendingRequests.get(requestId);
    if (!request) return;
    pendingRequests.delete(requestId);

    if (request.kind === 'control') {
      if (accept) {
        grantController(request.peerId);
      } else {
        io.to(request.peerId).emit('controller:denied', { reason: 'Host declined the control request' });
      }
      return;
    }

    // nextSong: the host navigates itself on accept; only inform the requester
    io.to(request.peerId).emit('request:resolved', { kind: request.kind, accepted: accept });
  });

  // --- Controller role (one controller, granted by the host) ---

  // Legacy event from older clients: handled as a control request
  socket.on('controller:request', () => {
    submitRequest(socket.id, 'control');
  });

  socket.on('controller:release', () => {
    if (!isController(socket.id)) return;
    releaseController();
  });

  socket.on('controller:grant', ({ peerId }) => {
    if (!isHost(socket.id)) return;
    grantController(peerId);
  });

  socket.on('controller:revoke', () => {
    if (!isHost(socket.id)) return;
    releaseController();
  });

  // --- Controller commands (forwarded to host) ---

  socket.on('control:command', (payload) => {
    if (!canControl(socket.id)) return;
    if (hostId === null) return;
    io.to(hostId).emit('control:command', payload);
  });

  // --- Playback (host only) ---

  socket.on('playback:update', (state) => {
    if (!isHost(socket.id)) return;
    playbackState = state;
    socket.broadcast.emit('playback:update', state);
  });

  // --- Song selection (host only) ---

  socket.on('song:select', ({ songId }) => {
    if (!isHost(socket.id)) return;
    activeSongId = songId;
    socket.broadcast.emit('song:select', { songId });
  });

  // --- Song data (host pushes full song data to viewers) ---

  socket.on('song:data', (payload) => {
    if (!isHost(socket.id)) return;
    songData = payload;
    activeSongId = payload.song.id;
    socket.broadcast.emit('song:data', payload);
  });

  // --- Setlist sync (host pushes full song list + order) ---

  socket.on('setlist:sync', (payload) => {
    if (!isHost(socket.id)) return;
    setlistData = payload;
    socket.broadcast.emit('setlist:sync', payload);
  });

  // --- Marker CRUD (all roles) ---

  socket.on('marker:save', (payload) => {
    socket.broadcast.emit('marker:save', payload);
  });

  socket.on('marker:delete', (payload) => {
    socket.broadcast.emit('marker:delete', payload);
  });

  // --- Tab CRUD (all roles) ---

  socket.on('tab:save', (payload) => {
    socket.broadcast.emit('tab:save', payload);
  });

  socket.on('tab:delete', (payload) => {
    socket.broadcast.emit('tab:delete', payload);
  });

  // --- Sheet CRUD (all roles) ---

  socket.on('sheet:save', (payload) => {
    socket.broadcast.emit('sheet:save', payload);
  });

  socket.on('sheet:delete', (payload) => {
    socket.broadcast.emit('sheet:delete', payload);
  });

  // --- Disconnect ---

  socket.on('disconnect', (reason) => {
    const peer = peers.get(socket.id);
    clientIds.delete(socket.id);

    // Not registered: either never joined, or replaced by a reconnect of
    // the same client (roles already transferred to the new socket).
    if (!peer) {
      console.log(`[sync] Unregistered socket ${socket.id} disconnected (${reason})`);
      return;
    }

    peers.delete(socket.id);
    io.emit('session:peer-left', { peerId: socket.id });

    cancelRequestsOf(socket.id);

    if (isController(socket.id)) {
      releaseController();
      console.log(`[sync] Controller disconnected (${reason}). Controller role released.`);
    }

    if (isHost(socket.id)) {
      hostId = null;
      // Nobody left to answer pending requests: tell the requesters
      for (const request of pendingRequests.values()) {
        if (request.kind === 'control') {
          io.to(request.peerId).emit('controller:denied', { reason: 'Host left the session' });
        } else {
          io.to(request.peerId).emit('request:resolved', { kind: request.kind, accepted: false });
        }
      }
      pendingRequests.clear();
      // Clear the session snapshot: without a host the cached playback,
      // song, and setlist data are orphaned — late joiners would otherwise
      // receive a stale welcome snapshot from a session that no longer runs.
      playbackState = null;
      songData = null;
      setlistData = null;
      console.log(`[sync] Host disconnected (${reason}). Session has no host.`);
    }

    console.log(`[sync] ${peer?.displayName ?? socket.id} disconnected (${reason})`);
  });
});

// --- Start ---

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`[sync] SongLab sync server listening on http://0.0.0.0:${PORT}`);
});