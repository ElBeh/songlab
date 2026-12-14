# SongLab – Practice Tool & Digital Music Stand

## Goal
A browser-based practice tool and digital music stand for musicians and bands. Load songs (audio files or Guitar Pro notation), visualize the waveform, mark song sections, loop and practice at adjustable tempo, and synchronize playback across devices in Band Sync mode.

## Scope

### In Scope
- Load local audio files (MP3, WAV, OGG, FLAC) with waveform visualization
- Guitar Pro notation rendering (.gp3–.gp8, .gpx) via alphaTab with audio sync
- Dummy songs (no audio file) with alphaSynth MIDI playback from GP files
- Section markers with type labels, color coding, drag-to-reposition
- Loop mode: section loop, custom A/B loop with draggable handles, loop counter
- ASCII tab editor with multiple sheets per song (Guitar, Bass, Keys, Vocals, Drums), per section or for the whole song
- Songbook: lyrics with chords (ChordPro), chord diagram overview, active-section highlighting, section → marker import
- Fretboard editor: chord lookup (name → voicings) and identification (fretboard → chord names), chord insertion into the songbook
- Tempo/speed control (50%–150%) with pitch correction
- Volume control with RMS-based audio normalization
- Persistent song library with audio and GP files stored in IndexedDB
- Setlist builder with drag & drop reordering and pause entries
- Song and setlist export/import (JSON, including GP files as Base64)
- Setlist import from cloud URLs via the sync server proxy
- Band Sync mode: real-time playback sync over local network (WebSocket)
- Remote Controller: viewers can request transport control via mutex
- Count-in: configurable click before playback and loop restarts
- Metronome: continuous click during playback, locked to the score position
- Standalone metronome tool (no song loaded)
- Tuning display: show active track's tuning from GP file
- MIDI input: footswitch/controller support via Web MIDI API with configurable mappings
- PWA support: installable, offline-capable after first load
- Responsive single-page app (desktop-first, landscape-oriented)

### Out of Scope (for now)
- Cloud sync / multi-device persistence
- Automatic chord/tab detection (AI)
- Recording
- Mobile-first design
- Multi-user editing (viewers are read-only in Band Sync)

## Tech Stack

| Category          | Technology                                              |
|-------------------|---------------------------------------------------------|
| Language          | TypeScript 5.9                                          |
| Framework         | React 19                                                |
| Bundler           | Vite 7                                                  |
| Audio             | wavesurfer.js 7                                         |
| Notation          | alphaTab 1.8 (MPL-2.0)                                 |
| State Management  | Zustand 5                                               |
| Persistence       | IndexedDB via idb 8                                     |
| Styling           | Tailwind CSS 4 (via @tailwindcss/vite)                  |
| Band Sync Server  | Express 5 + socket.io 4                                 |
| PWA               | vite-plugin-pwa                                         |
| Music theory      | tonal 6 (MIT)                                           |
| Chord diagrams    | svguitar 2 (MIT)                                        |
| Chord voicings    | chords-db guitar data (MIT, bundled in src/data)        |
| Testing           | Vitest + React Testing Library + jsdom + fake-indexeddb  |
| Linting           | ESLint 9 (flat config) + typescript-eslint + react-hooks + react-refresh |
| Patching          | patch-package (alphaTab patch)                          |

## Architecture

Client-side SPA with optional Node.js sync server for Band Sync mode.

```
src/
├── components/
│   ├── Common/
│   │   └── Popover.tsx               # Anchored popover primitive
│   ├── Controller/
│   │   └── RemoteControlView.tsx     # Band Sync viewer remote control UI
│   ├── Layout/
│   │   ├── AppShell.tsx              # Root shell: state wiring, drag & drop, mode routing
│   │   ├── Sidebar.tsx               # Accordion sidebar: sections list, setlist panel
│   │   ├── ImportExportPanel.tsx     # Import/export menu (songs, setlists, URL import)
│   │   ├── SetlistSelector.tsx       # Setlist picker and management
│   │   ├── SetlistItemList.tsx       # Setlist entries with drag & drop reordering
│   │   ├── SongTabs.tsx              # Song library tab bar with add/import/export
│   │   ├── ModeMenu.tsx              # Practice/Band mode switcher
│   │   ├── ToolsMenu.tsx             # Tools menu (standalone metronome, fretboard editor)
│   │   ├── SyncStatus.tsx            # Band Sync + MIDI controller status and controls
│   │   ├── QrJoinDialog.tsx          # QR code for joining a Band Sync session
│   │   ├── JoinPromptDialog.tsx      # Prompt when opening a session join link
│   │   ├── UrlImportDialog.tsx       # Import a setlist from a cloud URL
│   │   ├── MidiSettingsDialog.tsx    # MIDI mapping table with MIDI Learn
│   │   ├── CreateDummySongDialog.tsx # Dialog for creating dummy (no-audio) songs
│   │   └── Toast.tsx                 # Toast notification container
│   ├── Markers/
│   │   ├── MarkerForm.tsx            # Add marker form with type, label, color picker
│   │   ├── MarkerList.tsx            # Section list with active highlight, edit, loop, delete
│   │   ├── MarkerEditForm.tsx        # Inline edit form for existing markers
│   │   └── MarkerImportDialog.tsx    # Preview/confirm marker import (GP rehearsal marks, songbook)
│   ├── Player/
│   │   ├── WaveformPlayer.tsx        # wavesurfer rendering and lifecycle (audio songs)
│   │   ├── DummyWaveform.tsx         # Simulated waveform for songs without audio
│   │   ├── MarkerOverlay.tsx         # Section marker overlay, shared by both waveforms
│   │   ├── LoopOverlay.tsx           # Loop region + draggable A/B handles, shared
│   │   ├── WaveformTimeline.tsx      # Custom timeline/ruler below waveform
│   │   ├── TransportControls.tsx     # Play/pause, reset, song loop, seek
│   │   ├── TempoControls.tsx         # Speed slider, pitch correction, presets
│   │   ├── TempoIndicator.tsx        # Current effective tempo display
│   │   ├── LoopControls.tsx          # Loop on/off, A/B mode, loop counter/target
│   │   ├── Looppopoverbutton.tsx     # Loop controls in a compact popover
│   │   ├── VolumeControl.tsx         # Volume slider + normalization toggle
│   │   ├── CountInIndicator.tsx      # Visual countdown overlay during count-in
│   │   ├── CountInToggle.tsx         # Count-in on/off toggle with beat config
│   │   ├── MetronomeToggle.tsx       # Metronome on/off toggle with volume control
│   │   └── MetronomeSplitButton.tsx  # Metronome toggle + settings split button
│   ├── Songbook/
│   │   ├── SongbookView.tsx          # Lyrics with chords, active-section highlight, look-ahead scroll
│   │   ├── SongbookEditor.tsx        # ChordPro textarea, paste conversion, .cho import/export
│   │   ├── SongbookInsertBar.tsx     # Insert toolbar: sections, repeats, comments, tab, info, chord
│   │   ├── ChordOverview.tsx         # Diagram row of all chords in the song
│   │   └── ChordDiagram.tsx          # svguitar chord diagram (voicing cycling or selection)
│   ├── Tabs/
│   │   ├── TabEditor.tsx             # ASCII tab textarea per sheet (section or whole-song tab)
│   │   ├── TabViewer.tsx             # Read-only tab view with auto-scroll during playback
│   │   ├── NotationPanel.tsx         # alphaTab notation renderer with track selector + mixer
│   │   ├── SheetBar.tsx              # Tab sheet selector bar (Guitar, Bass, Keys, etc.)
│   │   └── SyncOffsetEditor.tsx      # Fine-tune audio↔notation sync (offset + BPM correction)
│   └── Tools/
│       ├── StandaloneMetronome.tsx   # Metronome tool without a loaded song
│       ├── Fretboard.tsx             # Clickable fretboard (controlled, frets 0–15, note names)
│       └── FretboardEditor.tsx       # Chord lookup/identification dialog, songbook chord insert
├── data/
│   └── guitarChords.json             # chords-db guitar voicings (lazy-loaded chunk)
├── hooks/
│   ├── usePlayback.ts                # wavesurfer playback interface
│   ├── useDummyPlayback.ts           # Simulated playback clock for dummy songs
│   ├── useAlphaSynthPlayback.ts      # alphaSynth MIDI playback; converts to score time
│   ├── useAudioFile.ts               # Audio file loading, IndexedDB persistence
│   ├── useGpFile.ts                  # Guitar Pro file loading, IndexedDB persistence
│   ├── useSectionLoop.ts             # Section loop enforcement for all playback backends
│   ├── useWaveformInteraction.ts     # A/B clicks, marker and loop handle dragging
│   ├── useActiveMarkerTracker.ts     # Track which section marker is active during playback
│   ├── useKeyboardShortcuts.ts       # Space, M, L, ←/→ shortcuts
│   ├── useOrderedSetlist.ts          # Resolved, ordered entries of the active setlist
│   ├── useSetlistAdvance.ts          # Auto-advance to next song with countdown
│   ├── useCountIn.ts                 # Count-in click scheduling and state management
│   ├── useMetronome.ts               # Metronome lifecycle, position sync, timeline selection
│   ├── useMidiInput.ts               # MIDI input → store action dispatch, section navigation
│   ├── useSyncSession.ts             # Band Sync WebSocket connection lifecycle
│   ├── useSyncBroadcast.ts           # Broadcast local state changes to sync peers
│   ├── useExternalMediaSync.ts       # Apply incoming sync state to local playback
│   ├── useControlCommandHandler.ts   # Handle remote control commands (play, pause, seek, etc.)
│   ├── useResizablePanelHeight.ts    # Persisted drag-to-resize for the notation panel
│   └── useClickOutside.ts            # Dismiss popovers and menus on outside click
├── stores/
│   ├── useSongStore.ts               # Songs, markers, song order (Zustand)
│   ├── useSetlistStore.ts            # Setlists and the active setlist
│   ├── useLoopStore.ts               # Loop state: section loop, A/B loop, counter/target
│   ├── useTabStore.ts                # Tab content + tab sheets per song
│   ├── useTempoStore.ts              # Playback rate + pitch correction
│   ├── useModeStore.ts               # App mode (practice/band) + auto-advance
│   ├── useSyncStore.ts               # Band Sync connection state, peers, synced playback
│   ├── useToastStore.ts              # Toast notification queue
│   ├── useMidiStore.ts               # MIDI devices, mappings, learn mode (persisted in config)
│   ├── useCountInStore.ts            # Count-in state (active, beat count, config)
│   └── useMetronomeStore.ts          # Metronome state (enabled, volume, effective tempo)
├── services/
│   ├── db.ts                         # IndexedDB access: songs, markers, tabs, sheets, audio, GP, setlists, config
│   ├── tempoMap.ts                   # Tempo segments and the musical timeline from GP scores
│   ├── metronomeScheduler.ts         # Position-driven click scheduler (Web Audio lookahead)
│   ├── clickSoundGenerator.ts        # Web Audio click synthesis for count-in and metronome
│   ├── syncEmitter.ts                # Socket.io emit helpers with host/remote guards
│   ├── exportService.ts              # Song/setlist export/import (JSON with GP Base64)
│   ├── midiService.ts                # Web MIDI API access, device enumeration, message parsing
│   └── audioAnalysis.ts              # RMS-based normalization gain calculation
├── types/
│   └── index.ts                      # SongData, SectionMarker, TimelineBar, Setlist, SyncPoint, etc.
├── utils/
│   ├── sectionColors.ts              # Default colors per SectionType
│   ├── gpMarkerImport.ts             # Extract rehearsal marks from alphaTab Score → import marks
│   ├── sectionImport.ts              # Shared marker import: name → SectionType, marks → SectionMarker
│   ├── songbookMarkerImport.ts       # Songbook sections → import marks (numbering, estimated times)
│   ├── songbookSectionMatch.ts       # Active marker → songbook section (label matching)
│   ├── chordSheetParser.ts           # ChordPro subset parser + chords-over-words conversion
│   ├── chordProEdit.ts               # Songbook toolbar text edits (sections, meta, chords, {define})
│   ├── chordLookup.ts                # Voicing resolution: {define} → chord database → generator
│   ├── voicingGenerator.ts           # Computes playable voicings for chords missing in the database
│   ├── fretboard.ts                  # Tuning model, frets ↔ voicings, notes → chord names
│   ├── tabScope.ts                   # Tab scope (marker or whole song) and fallback resolution
│   ├── scrollLookahead.ts            # Auto-scroll that keeps the next section in view
│   ├── formatTime.ts                 # mm:ss time formatting
│   ├── encoding.ts                   # ArrayBuffer ↔ Base64 conversion helpers
│   ├── songLoop.ts                   # Shared loop counter/target decision
│   ├── songNavigation.ts             # Shared setlist navigation (prev/next song)
│   ├── mergeDefined.ts               # Merge only defined fields (persistence helper)
│   ├── tuningPresets.ts              # Named tuning presets (Standard, Drop D, DADGAD, etc.)
│   └── iconSizes.ts                  # Shared lucide-react icon sizing
├── App.tsx
└── main.tsx

server/
└── index.ts                          # Express + socket.io sync server (Band Sync)

shared/
└── syncProtocol.ts                   # Shared types for WebSocket events (client ↔ server)
```

## Timing Model

Three playback backends feed one unified position in `AppShell`. All of them report **score time in seconds**, measured on the song's own timeline and independent of the playback rate:

| Backend | Used for | Position source |
|---------|----------|-----------------|
| wavesurfer | audio songs | media element time |
| alphaSynth | dummy + GP songs | alphaTab position, converted from real time to score time |
| simulated clock | dummy songs without GP | requestAnimationFrame accumulator |

Everything downstream (markers, section loop, metronome, Band Sync) works on that single axis. For Audio + GP songs, `SongData.syncOffset` maps media time to score time; `bpmAdjust` corrects the GP tempo against the recording.

The metronome derives every beat from the musical timeline (`services/tempoMap.ts`) and re-anchors on each position update, so tempo changes, time signature changes and pickup bars follow the score instead of a free-running clock.

## Data Model (IndexedDB)

Database: `songlab`, current version: 8

| Store        | Key       | Indexes     | Purpose                                |
|-------------|-----------|-------------|----------------------------------------|
| songs       | id        | —           | Song metadata (title, duration, flags, songbook text `chordSheet`) |
| markers     | id        | by-song     | Section markers per song                |
| tabs        | id        | by-song     | ASCII tab content per marker (or `song:<id>` for the whole song) per sheet |
| tabSheets   | id        | by-song     | Tab sheet definitions (Guitar, Bass…)   |
| setlists    | id        | —           | Setlists with ordered entries           |
| config      | key       | —           | Key-value settings (songOrder, etc.)    |
| audioFiles  | songId    | —           | Audio file binary (ArrayBuffer)         |
| gpFiles     | songId    | —           | Guitar Pro file binary (ArrayBuffer)    |

## Constraints
- Fully offline-capable after first load (PWA with Workbox caching)
- Must handle audio files up to ~30 MB without lag
- Target: Chromium-based browsers (Chrome, Brave, Edge) + Firefox
- Band Sync: requires Node.js server on local network
- No audio streaming in Band Sync — designed for shared-room rehearsal
- Landscape-oriented UI (desktop-first, usable on tablet)

## Feature History

### v0.1 – Core Playback & Markers
- Load audio file via drag & drop or file picker
- Waveform rendering (wavesurfer.js), play/pause/seek
- Section markers: add, edit, delete, drag-to-reposition
- Color coding per section type with free color picker
- Color sync across all markers of the same type
- Persist markers per song in IndexedDB
- Custom waveform timeline/ruler
- Active section highlighting during playback
- Keyboard shortcuts: Space (play/pause), M (add marker), ←/→ (seek 5s)

### v0.2 – Section Looping
- Section loop via sidebar click
- Custom A/B loop with draggable waveform handles
- Loop overlay visualization on waveform
- Loop on/off toggle (button + L shortcut)
- Song loop (repeat entire song), reset to start

### v0.3 – ASCII Tabs
- ASCII tab editor per section (monospace textarea)
- Multiple tab sheets per song (Guitar, Bass, Keys, Vocals, Drums)
- Auto-scroll tabs during playback, synced to section timing
- Import/export tabs as plain text
- Edit/view mode toggle

### v0.4 – Tempo Control
- Playback speed slider (50%–150%)
- Pitch correction toggle (preserve pitch)
- Speed presets (50%, 75%, 100%)

### v0.5 – Song Library & Setlists
- Persistent song library with audio stored in IndexedDB
- Setlist builder with drag & drop reordering
- Pause entries between songs (configurable duration + label)
- Dummy songs (no audio) for tab-only practice
- Song and setlist export/import (JSON)
- Song metadata display (title, duration, marker count)

### v0.6 – Guitar Pro Notation
- Render .gp3–.gp8 and .gpx files via alphaTab
- Track selector (Guitar, Bass, Keys, Drums, etc.)
- Track mixer with per-track volume, mute, solo
- Page layout (vertical scroll) and horizontal scroll modes with zoom
- Audio + GP: notation cursor synchronized via BPM-based offset
- Dummy + GP: alphaSynth MIDI playback when no audio loaded
- Sync Offset Editor for fine-tuning audio↔notation alignment
- Import rehearsal marks from GP files as section markers (Replace/Merge/Cancel)
- GP files persisted in IndexedDB and included in export/import

### v0.7 – Band Sync Mode
- Real-time sync across devices on local network (socket.io WebSocket)
- Roles: host (full control), viewer (read-only), controller (remote transport)
- Host controls playback, song selection, setlist navigation
- Viewers see notation, markers, tabs with their chosen instrument track
- Auto-advance to next song with configurable countdown
- GP files and all song data transferred to viewers automatically
- Sync protocol with typed events (shared/syncProtocol.ts)

### v0.8 – Polish & PWA
- Volume control with RMS-based audio normalization
- PWA support (installable, offline after first load)
- Accordion sidebar (collapsible sections + setlist panels)
- Sidebar collapse for maximum practice space
- Toast notification system

### v0.9 – Guitar Pro Integration (alphaTab)
- alphaTab integration with patch-package fix for v1.8.1 recursion bug
- Notation cursor display with auto-scroll
- Track mixer panel
- External media cursor sync (audio ↔ notation)
- Band Sync GP integration (GP files transferred to viewers)
- GP file export/import with zoom control

### v0.10 – Remote Controller View
- Remote Controller UI for Band Sync viewers
- Controller role with transport control via mutex (first-come-first-served)
- GP marker import dialog
- Accordion sidebar redesign
- Setlist export optimization

### v0.11 – Count-In, Metronome & Tuning Display
- Count-in: configurable click (1 bar at song BPM) before playback and loop restarts, with visual countdown overlay
- Metronome: continuous click during playback synced to song BPM, with solo mode, volume control, and real-time GP file tempo tracking
- Tuning display: show active track's tuning from GP file (Drop D, DADGAD, etc.)
- Create song directly from GP file
- BPM-based duration input for dummy songs
- Setlist enumeration (numbered entries)
- Master volume control in Notation Panel mixer
- Various UI and optical improvements

### v0.12 – MIDI Input
- MIDI footswitch/controller support via Web MIDI API
- Configurable MIDI mappings with MIDI Learn mode
- Commands: transport toggle, section prev/next, loop toggle, song prev/next, tempo up/down
- MIDI settings dialog with device selection and mapping table
- Mappings persisted in IndexedDB config store

### v0.13 – Setlist URL Import
- Import setlists from cloud URLs via sync server proxy endpoint
- Automatic sharing link conversion for Dropbox and Google Drive
- Server URL and setlist URL persisted across sessions
- New URL import dialog in sidebar import/export menu
- SSRF protection, size limits, and timeout on proxy endpoint

### v0.14 – Controller Setlist Sync & Hardening
- Remote Controller: browse all host setlists and switch the active setlist remotely
- Sync protocol extension: host transmits full setlist collection (backward-compatible)
- Fixed: viewers with empty local library dropped synced setlists (lazy-create)
- Fixed: metronome double playback-rate after live tempo updates; v2 URL-import rejection
- Security: SSRF hardening on URL import proxy (validated redirects, extended private ranges)
- Server clears session snapshot on host disconnect
- Performance: chunked Base64 (~5x), parallelized persistence, reduced broadcasts and re-renders
- Robustness: error toasts in all file flows, object-URL cleanup, React 19 API updates
- Regression tests for marker scoping and Band Sync setlist handling

### v0.15 – Metronome Sync & Shared Waveform Layer
- Metronome rebuilt around a musical timeline: beats are derived from the score
  position and re-anchored on every position update instead of free-running
- Fixed: accent drifting after pause/resume, and the startup offset against alphaSynth
- Pickup bars (anacrusis) and compound meters (6/8, 12/8) are now handled correctly
- Tempo and time signature changes take effect at the real playback position
- Fixed: alphaSynth reported real elapsed time instead of score time, which offset
  markers, section jumps, loops and the metronome at playback rates other than 100%
- Count-in now clicks at the tempo the song actually starts at
- Section loop, A/B loop and loop handles work for songs without an audio file
- Loop enforcement extracted to `useSectionLoop`, shared by all playback backends
- Waveform interaction and the loop/marker overlays extracted into shared modules
  used by both the audio and the dummy waveform
- Standalone metronome respects the time signature denominator
- Fixed: the metronome stopped itself when enabled during playback

### v0.16 – Songbook & Whole-Song Tabs
- Songbook mode next to Notation and ASCII: lyrics with chords above, stored as ChordPro (`SongData.chordSheet`)
- Paste conversion of chords-over-words sheets, `.cho` import/export, included in exports and Band Sync
- Chord overview with guitar diagrams: chord database (chords-db), `{define}` voicings, generated voicings for missing chords ("auto")
- Active-section highlighting by marker label with look-ahead auto-scroll
- Songbook sections → markers (numbered repeats, times estimated from text length)
- Whole-song ASCII tab without markers; section tabs take precedence, fallback otherwise
- Fixed: active marker kept when seeking before the first marker

### v0.17 – Fretboard Editor (issue #5)
- Fretboard editor dialog: chord name → voicing diagrams and fretboard; clicked fretboard positions → chord names (tonal, incl. extended and slash chords)
- Opens from the Tools menu (lookup only, playback continues) and from the songbook "chord" button (insert at cursor)
- Non-default voicings are inserted as `{define}` below the song info; existing definitions are replaced or removed, with a hint in the dialog
- Standard tuning only; ASCII tab insertion dropped (the songbook covers chord sheets), no left-handed view

### v0.18 – Band Sync Finetuning, Package 1 (issues #6, #20, #21)
- Host and controller keep their role after a reconnect: clients send a stable `clientId` per page load; a join from a known client on a new socket takes over the role and closes the stale socket
- Fixed: double `session:join` per reconnect downgraded the host to viewer
- Viewers mirror the host's order in a dedicated "Band Sync" setlist; their own setlists are never modified, and the previous setlist and local library are restored after disconnecting
- Preferred tab sheet type also applies to synced song data

## Roadmap
- Band Sync finetuning (issue #6): package 2 – host requests (request next song, host-confirmed and host-granted playback control); package 3 – host promotion on host disconnect, stable `.local` server address
- ESP32 footpedal controller (WiFi/BLE, see TODO_stompswitch.md)
- Tauri desktop app (native installer with bundled sync server)
- Mid-bar tempo automations in the metronome timeline (currently snapped to bar start)