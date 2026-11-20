# Kinetix — Cross-Platform Media Search, Download & Auto-Subtitle Manager

**Kinetix** is a high-density, dark-mode-first desktop application inspired by **Internet Download Manager (IDM)** and **qBittorrent**, built with **Electron, Vite, React 18, TypeScript, and Tailwind CSS**. It combines an embedded 16-segment `aria2c` download accelerator, zero-config movie/series torrent & direct link discovery, and an intelligent release-synced Persian (`FA`) + English (`EN`) auto-subtitle engine.

---

## Key Features

### 1. Zero-External-Dependency Architecture & Embedded `aria2c` Sidecar
- **Strict Electron Process Isolation:** `contextIsolation: true`, `nodeIntegration: false`, and a strictly typed `preload.ts` bridge (`window.kinetix`) via `contextBridge`.
- **Automatic Binary Provisioning (`scripts/fetch-aria2.js`):** Automatically provisions the `aria2c` binary under `resources/bin/<platform>/aria2c` and ensures the Electron runtime binary is verified during `postinstall`.
- **Managed JSON-RPC Daemon:** Spawns `aria2c` in the Electron Main process with WebSocket & HTTP JSON-RPC enabled:
  - 16 parallel connections per server (`--max-connection-per-server=16 --split=16 --min-split-size=1M`)
  - Full BitTorrent DHT, PEX, Local Peer Discovery (LPD), and 15+ fast public UDP/HTTP trackers pre-configured
  - Automatic port conflict resolution (cleans up stale instances and probes free ports starting at `6800`)
  - Session persistence (`--save-session` / `--input-file`) and graceful shutdown via `--stop-with-process` and `before-quit` hooks
  - Automatic transition from BitTorrent `[METADATA]` resolution (`~80KB` info dictionary) to the `followedBy` multi-gigabyte video download task

### 2. Modular Search & Link Resolution Engine (`electron/services/search/`)
- **Zero-Config Built-in Providers (No API Keys Required):**
  - **`TorrentioProvider` + Cinemeta:** Queries Stremio Cinemeta (`v3-cinemeta.strem.io`) for IMDb metadata and fetches multi-tracker movie & TV series releases across `2160p (4K)`, `1080p`, and `720p` tiers with live seed/peer counts and file sizes.
  - **`YtsProvider`:** Queries the YTS JSON API (`yts.mx/api/v2/list_movies.json`) for high-efficiency 720p/1080p/2160p movie encodes.
  - **`DirectUrlProbe`:** Paste any direct `http://`, `https://`, `magnet:?`, or `.torrent` link into the search bar or **Add URL / Magnet** modal to perform an HTTP `HEAD` probe inspecting filename (`Content-Disposition`), `Content-Length`, and `Accept-Ranges` multi-segment resumability.
- **Optional Pro Integrations (Configurable in Settings):**
  - **Real-Debrid Resolver (`electron/services/debrid/realDebrid.ts`):** Converts magnet links into unrestricted high-speed HTTPS streams via `/rest/1.0/torrents/addMagnet`, `/rest/1.0/torrents/selectFiles/{id}`, and `/rest/1.0/unrestrict/link`.
  - **Custom Prowlarr / Torznab Provider (`electron/services/search/prowlarrProvider.ts`):** Connect your self-hosted Prowlarr instance (`URL` + `X-Api-Key`) to search private and custom indexers.

### 3. Intelligent Auto-Subtitle Engine (`electron/services/subtitles/`)
- **Multi-Provider Subtitle Search:**
  1. **`OpenSubtitlesV3PublicProvider` (Zero-Config):** Queries `opensubtitles-v3.strem.io` by IMDb ID and season/episode without requiring user credentials.
  2. **`OpenSubtitlesOfficialProvider` (Optional API Key):** Queries OpenSubtitles REST API v1 (`api.opensubtitles.com/api/v1/subtitles`) with IMDb ID, release query, and 64-bit OpenSubtitles movie file hash matching.
  3. **`SubdlProvider` (Optional API Key):** Queries SubDL (`api.subdl.com/api/v1/subtitles`) for Persian (`fa`) and English (`en`) releases.
- **Release-Sync Scoring Algorithm (`subtitleMatcher.ts`):**
  - Tokenizes candidate subtitle releases against the target video release filename:
    - **Release Group** (`YIFY`, `RARBG`, `PSA`, `GalaxyRG`, `EVO`, `NTb`, `FLUX`, etc.): **+45 pts**
    - **Source** (`BluRay`, `WEB-DL`, `WEBRip`, `HDRip`): **+35 pts**
    - **Resolution** (`2160p`, `1080p`, `720p`): **+20 pts**
  - Exact Release Group + Source matches (`>= 80%`) display a **`Synced Match`** badge in the UI.
- **Automatic Side-by-Side UTF-8 Saving:**
  - Automatically downloads top-matched `.srt` subtitles for preferred languages (default: `['fa', 'en']`), extracts `.zip`/`.gz` archives in memory, converts legacy `windows-1256` Persian encodings to standard **UTF-8 with BOM** for RTL player compatibility, and saves them right next to the video file (`<video_basename>.fa.srt` and `<video_basename>.en.srt`).

### 4. IDM-Inspired High-Density Dark UI (`src/components/`)
- **Top Action Toolbar:** Quick actions (`Add URL / Magnet`, `Resume`, `Pause`, `Pause All`, `Stop/Remove`, `Open Folder`, `Settings`), Global Speed Limiter toggle, Auto-Subtitle language quick-toggles (`FA`, `EN`), and live global DL/UL speed meters.
- **Unified Search & Discovery View:** Media cards with posters, IMDb ratings, expandable release tables sorted by Resolution (`4K -> 1080p -> 720p`), Seeders, or File Size, plus 1-click subtitle preview and download controls.
- **Download Queue Table & Bottom Inspector Drawer:**
  - Category filters (`All Downloads`, `Downloading`, `Completed`, `Torrents`, `Direct HTTP`) and `Auto-Sleep on Finish` toggle.
  - Real-time 500ms telemetry inspector featuring a live SVG transfer speed graph, **16-segment IDM chunk progress grid**, **Matched Subtitles** drawer, **Peers** tab, and **Trackers** tab.

---

## Project Structure

```text
kinetix/
├── electron/
│   ├── main.ts                                    # Electron Main process entry & IPC registration
│   ├── preload.ts                                 # Context-isolated window.kinetix bridge
│   └── services/
│       ├── aria2/
│       │   ├── aria2Sidecar.ts                    # Embedded aria2c daemon spawner & port resolver
│       │   └── aria2RpcClient.ts                  # JSON-RPC 2.0 controller & 500ms telemetry loop
│       ├── debrid/
│       │   └── realDebrid.ts                      # Real-Debrid REST API v1.0 magnet unrestrictor
│       ├── search/
│       │   ├── directUrlProbe.ts                  # HTTP HEAD link probe (size, filename, ranges)
│       │   ├── prowlarrProvider.ts                # Custom Prowlarr / Torznab indexer search
│       │   ├── searchService.ts                   # Multi-provider search aggregator
│       │   ├── torrentioProvider.ts               # Cinemeta + Torrentio catalog/stream provider
│       │   └── ytsProvider.ts                     # Official YTS.mx movie API provider
│       ├── store/
│       │   └── appStore.ts                        # Persistent JSON settings & queue state store
│       └── subtitles/
│           ├── openSubtitlesOfficialProvider.ts   # OpenSubtitles REST API v1 + 64-bit file hash
│           ├── openSubtitlesV3PublicProvider.ts   # Zero-config OpenSubtitles v3 provider
│           ├── subdlProvider.ts                   # SubDL Persian/English subtitle provider
│           ├── subtitleMatcher.ts                 # Release-Sync tokenizer & scoring algorithm
│           └── subtitleService.ts                 # Multi-provider orchestrator & UTF-8 side-by-side saver
├── resources/
│   ├── fonts.conf                                 # Clean Linux Fontconfig configuration
│   └── bin/<platform>/aria2c                      # Bundled platform aria2c binary
├── scripts/
│   └── fetch-aria2.js                             # Automated aria2c & Electron binary provisioner
├── src/
│   ├── App.tsx                                    # Main React application layout
│   ├── main.tsx                                   # React DOM root
│   ├── index.css                                  # Tailwind CSS & custom dark scrollbar theme
│   ├── types/
│   │   └── ipc.ts                                 # Shared strict TypeScript IPC contracts
│   └── components/
│       ├── AddUrlModal.tsx                        # Direct URL / Magnet HEAD probe & add dialog
│       ├── DownloadQueueTable.tsx                 # Sortable IDM download table & category sidebar
│       ├── InspectorDrawer.tsx                    # Speed graph, 16-segment grid, peers & subtitles
│       ├── SearchDiscoveryView.tsx                # Unified movie/series discovery & release table
│       ├── SettingsModal.tsx                      # Engine settings & API key integrations
│       ├── SubtitlePreviewModal.tsx               # Release-Sync subtitle matcher preview modal
│       └── TopToolbar.tsx                         # IDM action toolbar & quick toggles
├── package.json
├── tsconfig.json
├── tailwind.config.js
└── vite.config.ts
```

---

## Getting Started

### Prerequisites
- **Node.js** 18+ (tested up to Node.js v26)
- **npm** 9+

### Installation

```bash
npm install
```

> During `postinstall`, `node scripts/fetch-aria2.js` automatically provisions the `aria2c` binary into `resources/bin/<platform>/aria2c` and verifies the Electron runtime binary.

### Running in Development Mode

```bash
npm run dev
```

### Type-Checking & Production Build

```bash
npm run typecheck
npm run build
```

### Building Distributable Desktop Packages (`AppImage`, `NSIS`, `DMG`)

```bash
npm run package:linux
npm run package:win
npm run package:mac
```

Packages are output to the `release/` directory with `resources/bin` bundled via `extraResources`.

---

## Author & Contact

Architected & Crafted by **Arham Eskafi**
- **Website:** [https://arham.dev](https://arham.dev)
- **Email & Feedback:** [me@arham.dev](mailto:me@arham.dev)
- **In-App Rating & Feedback:** Click the **★ Rate & Feedback** badge in Kinetix's top toolbar or status footer to send a 1–5 star rating, feature suggestion, or bug report directly to `me@arham.dev`.

