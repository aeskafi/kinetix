<div align="center">

<img src="resources/icon.png" alt="Kinetix Logo" width="112" height="112" />

# Kinetix

### Cross-Platform Media Discovery, 16-Split Download Accelerator & Auto-Subtitle Manager

**IDM-inspired high-density desktop manager for Linux, Windows, and macOS — powered by an embedded `aria2c` engine, modular Import/Export Repositories, Trailer & Trial Previews, and Jibam-grade App Lock + AES-256-GCM Local Vault.**

[![CI](https://github.com/aeskafi/kinetix/actions/workflows/ci.yml/badge.svg)](https://github.com/aeskafi/kinetix/actions/workflows/ci.yml)
[![Release](https://github.com/aeskafi/kinetix/actions/workflows/build-release.yml/badge.svg)](https://github.com/aeskafi/kinetix/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

*English • فارسی (RTL) • Türkçe*

</div>

---

## Download & Installation

Pre-built installers for **Linux** (`.AppImage`, `.deb`, `.tar.gz`), **Windows** (NSIS `.exe`, Portable `.zip`), **macOS** (Apple Silicon `arm64` & Intel `x64` `.zip` / `.tar.gz`), and **Android** (`.apk` via Capacitor) are published on the [**GitHub Releases**](https://github.com/aeskafi/kinetix/releases) page along with `SHA256SUMS.txt` checksums.

> **Mobile Setup (Android & iOS):** See [MOBILE.md](./MOBILE.md) for local APK builds, iOS Xcode setup, and the Capacitor mobile architecture.

---

## Quick Start: Importing the Default Repository

Kinetix ships **completely clean** — with **zero hardcoded torrent infoHashes, tracker lists, or third-party media links** compiled into the application. To start discovering movies, TV series, Iranian & World cinema, and Open-Source/FOSS media right away, import the exported default repository included in this repository:

### Option A — 1-Click Remote Import (Fastest)
1. Launch **Kinetix**.
2. On the **Discover** screen (or click **Repos** in the top toolbar → **Import & Export**), click **"Import Official Default Repo (GitHub)"**, or paste the raw URL:
   ```text
   https://raw.githubusercontent.com/aeskafi/kinetix/main/kinetix-default-repo.json
   ```
3. Kinetix automatically loads the verified public BitTorrent trackers (`ngosang` + `XIU2`), live search/metadata & streaming endpoints (`Cinemeta`, `Torrentio`, `Comet`, `MediaFusion`, `AIOStreams`, `YTS` failover mirrors, `Internet Archive`, `OpenSubtitles v3`), curated Global / Iranian / World / Open-Source catalogs, trailer IDs, and Persian bilingual aliases. *(Note: `EZTV` is disabled by default due to reported malicious archive compromises.)*

### Option B — Import Local File from This Repo
1. Download [`kinetix-default-repo.json`](./kinetix-default-repo.json) (full bundle) or [`kinetix-default-trackers.txt`](./kinetix-default-trackers.txt) (trackers only) from the root of this repository.
2. Open **Kinetix** → click **Repos** (top toolbar) → **Import from File (`.json` / `.json.gz` / `.txt`)** and select the downloaded file.
3. Choose **Merge** (to combine with your existing custom sources) or **Replace** (clean slate).

### Exporting & Sharing Your Own Repositories
Open **Repos → Import & Export** to export your customized trackers, providers, and catalog packs as:
- **`.json`** — Human-readable `kinetix-repository-v1` bundle
- **`.json.gz`** — Compressed snapshot
- **`.txt`** — Plain newline-delimited tracker list

> **Privacy Guarantee:** Personal API keys (Real-Debrid, OpenSubtitles, SubDL, Prowlarr) are stored encrypted via your OS Keychain (`safeStorage`) and are **never** included in exported repository files.

---

## Key Features

### 1. Dynamic Source & Seed Repository Manager (`electron/services/repository/`)
- **Zero-Hardcoded Core:** Trackers, provider endpoints, and curated catalogs live in a modular repository engine (`kinetix-repositories.json`).
- **4 Manageable Layers:** BitTorrent Trackers (with remote `.txt` subscription sync), Search/Indexer Providers (`Cinemeta`, `Torrentio`, `YTS`, `EZTV`, `Archive.org`, `OpenSubtitles v3`, custom URLs), Curated Catalog Packs (Global, Iranian, World, Open-Source/FOSS, Custom), and Bilingual Aliases.
- **Smart Auto-Detecting Importer:** Supports Kinetix `.json` / `.json.gz` bundles, plain tracker `.txt` lists, and newline-separated `magnet:?` lists with automatic deduplication.

### 2. App Lock, OS Biometrics & AES-256-GCM Local Vault (`electron/services/security/`)
- **4 Combinable Unlock Methods** (`scrypt` salted hashes + timing-safe verification):
  - **PIN Code** (4–12 digits, numeric keypad + keyboard auto-submit)
  - **3×3 Pattern Lock** (interactive SVG drag gesture with midpoint auto-connect)
  - **Master Password** (6+ char passphrase)
  - **OS Native Biometrics:** macOS **Touch ID / Apple Watch**, Windows **Windows Hello** (Face / Fingerprint), Linux **`fprintd`** with automatic **Polkit / PAM** fallback
- **AES-256-GCM Encrypted Local Vault (`kinetix.vault`):** Optionally seals `kinetix-store.json` and `kinetix-repositories.json` into an authenticated AES-256-GCM vault on lock or exit and deletes plaintext files from disk while locked.
- **Main-Process IPC Lock Gate:** While locked, all data/download/search/repository IPC channels are rejected in the Electron main process (`APP_LOCKED`), and live telemetry broadcasts pause until unlocked.
- **OS Keychain Secret Protection:** Encrypts Real-Debrid, OpenSubtitles, SubDL, and Prowlarr API keys using Electron's `safeStorage`.
- **Auto-Lock & Background Policy:** Idle timer (`1/5/15/30 min`), lock on minimize, lock on system sleep/screen lock, brute-force cooldown (`5/8/10` failed attempts), instant lock (`Ctrl/Cmd+L`), plus an option to **keep active `aria2c` downloads running in the background while locked**.

### 3. Live Discover Home Screen, Open-Source Hub & Built-in Trailer/Trial Preview
- **Live Famous Discovery:** Fetches trending & top-rated movies and TV series from your configured providers alongside curated Global, Iranian (`ایرانی`), World & Anime, and Open-Source/FOSS collections (Blender Open Movies, Public Domain cinema, Linux documentaries & distro ISOs).
- **Trailer & Direct Video Trial Preview (`MediaPreviewModal`):**
  - Plays **Direct HTML5 Video Trials** directly inside Kinetix for open-source / Archive.org / direct HTTP video streams.
  - Plays **Official HD YouTube Trailers** alongside IMDb rating, cast, director, runtime, license, and ready-to-download top releases.
- **TV Season & Episode Selector:** Switch seasons/episodes inline and fetch releases across multiple indexers on demand.

### 4. Embedded 16-Split `aria2c` Engine & Auto-Subtitle Sync
- **Managed `aria2c` Sidecar:** 16-connection parallel HTTP/HTTPS splitting, BitTorrent DHT/PEX/LPD, live dynamic tracker injection, automatic port resolution, and session persistence.
- **Release-Sync Auto-Subtitles:** Scores subtitle candidates by Release Group (+45), Source (+35), and Resolution (+20), converts legacy `windows-1256` Persian encodings to **UTF-8 with BOM**, and saves side-by-side `.fa.srt` / `.en.srt` next to the video.
- **Multi-Language UI & Typography:** Switch live between **English**, **فارسی (RTL with bundled Vazirmatn fontconfig rules)**, and **Türkçe**, with both Dark (IDM Pro) and Daylight Light modes (`Ctrl+Shift+L`).

### 5. Anime Hub (`ani-cli` Inspired — `electron/services/anime/`)
- **Live Anime Catalog & Search:** Browse **Trending**, **Airing Now**, **Most Popular**, **Top Rated**, **Anime Movies**, and genre-filtered search powered by **AniList GraphQL** (no API key required) with automatic **Jikan v4 (MyAnimeList)** fallback.
- **Episode Browser & Live Stream Resolver:** Matches shows by AniList/MAL ID via **`miruro.cx`** (aligned with `pystardust/ani-cli v5.2.4`), auto-resolves Episode 1 (or your last-watched episode), supports **SUB / DUB** switching, quality selection (`best`, `1080p`, `720p`, `480p`, `360p`), HLS `.m3u8` master playlist expansion, and airing countdowns.
- **Multi-Audio & Auto Multi-Subtitle Streaming:** Extracts all `#EXT-X-MEDIA:TYPE=AUDIO` tracks and embedded subtitle tracks (filtering out image thumbnails), prioritizes languages using your Settings + **OS system locale**, downloads remote subtitles cleanly to a temp folder for `mpv`/`vlc`, and serves a local `127.0.0.1` `/hls-master` loopback proxy for VLC (fixing `Origin` header `403`s and audio/video sync).
- **Multi-Player & CLI Integration:** Auto-detects `ani-cli`, `mpv`, `vlc`, `ffplay`, `ffmpeg`, `yt-dlp`, and `curl`. Play episodes detached in **`mpv`** / **`vlc`** / **`ffplay`**, preview in-app with the built-in HTML5 player, launch/copy the exact `ani-cli` command, or install `ani-cli` in one click to `~/.local/bin/ani-cli` on Linux/macOS.
- **Queue & Torrent Handoff + Watch History:** Send direct MP4 streams straight into the `aria2c` download queue, hand off to **Discover** to find high-bitrate MKV torrents with auto FA/EN subtitles, and track progress with the local **Continue Watching** shelf.

### 6. Smart Queue UX, Auto-Updater & Kinetix Mobile (Android & iOS — Capacitor 7)
- **Responsive Multi-Select Queue:** Per-row checkboxes + Select All with bulk **Resume / Pause / Remove**, sticky **Actions** column, Queue-scoped **Resume All / Pause All / Folder** buttons with intelligent enabled/disabled counts, instant optimistic updates, and a gentle cross-platform **Web Audio completion chime**.
- **Discover Online & Local P2P Stream Player:** Stream direct HTTP/FOSS, Real-Debrid (desktop & mobile), and **any magnet/torrent release** directly from **Discover** — no Real-Debrid key required on desktop! Powered by a piece-aware `127.0.0.1` HTTP Range server over `aria2c` (bitfield gating prevents sparse-file holes/lag, handles VLC tail seeks cleanly, supports `hls.js`, inline TV Season/Episode selection, and one-click `mpv`/`VLC` launch with MKV/HEVC/AC3 guidance).
- **Infinite Scroll & Mobile Pull-to-Refresh:** Both **Discover** (Trending, Movies, TV Series) and **Anime Hub** feature automatic `IntersectionObserver` pagination with deduplication, a **Load More** fallback, and native **Pull-to-Refresh** on mobile (hiding redundant Refresh buttons on small screens).
- **Automatic In-App Update Checker & Branded Splash:** Silently checks GitHub Releases on launch, displays a clean update modal with release notes + one-click platform-matched download (`.apk`, `.AppImage`, `.deb`, `.exe`, `.dmg`), and shows the current version badge right on the startup splash screen.
- **Refined Dark & Daylight Themes:** High-contrast IDM Pro dark theme and a glare-free modern light palette (`#f4f6fa` canvas, crisp `#ffffff` cards, subtle `#e2e8f0` dividers, accessible badge inks) tuned for both desktop and mobile.
- **Kinetix Mobile (`android/` & `ios/`):** Built with **Capacitor 7** using a non-destructive platform adapter (`src/platform/`), an **embedded standalone `libtorrent4j` BitTorrent engine** (POSIX disk I/O for Android 11–15 stability — no external torrent app required), in-app `hls.js` playback, local `127.0.0.1` HLS proxy, **persisted Mobile App Lock** (salted SHA-256 PIN / Pattern / Password), localhost-only cleartext `network_security_config.xml`, **enforced release APK signing with `apksigner` verification** in CI (`scripts/setup-android-signing.sh` + `.env.example`), and smooth 60fps view/sheet/tab transitions. Full guide in [MOBILE.md](./MOBILE.md).

---

## Development & Testing

### Prerequisites
- **Node.js** 20+
- **npm** 9+

### Commands
```bash
# Install dependencies & provision host aria2c binary
npm install

# Run in development mode
npm run dev

# Run TypeScript typecheck
npm run typecheck

# Run unit tests (Anime/Miruro, Security, Vault, Biometrics & Repository Import/Export)
npm test

# Production build (React renderer + Electron main/preload)
npm run build

# Regenerate multi-platform icons from resources/icon-master.png
npm run generate-icons

# Package desktop installers into release/
npm run package:linux   # AppImage, .deb, .tar.gz
npm run package:win     # NSIS .exe, portable .zip
npm run package:mac     # Apple Silicon arm64 & Intel x64

# Mobile (Capacitor 7 — Android & iOS)
npm run build:mobile    # Build web bundle & sync into android/ and ios/
npm run cap:sync        # Sync dist/ and plugins only
npm run cap:android     # Open Android project in Android Studio
npm run cap:ios         # Open iOS project in Xcode (macOS only)
```

---

## Contributing, Security & Disclaimer

- **Contributing:** Pull requests, translations, and Open-Source/FOSS repository packs are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md).
- **Security:** Found a security issue? Please review [SECURITY.md](SECURITY.md) and report privately to [me@arham.dev](mailto:me@arham.dev).
- **Disclaimer:** Kinetix is a general-purpose, open-source download acceleration and media organization client. It ships without hardcoded torrent files or copyrighted media. Users are solely responsible for ensuring that any repositories, trackers, or downloads they import comply with applicable local laws and licenses (e.g., Creative Commons, Public Domain, Open-Source software ISOs, or personal media).
- **License:** Released under the [MIT License](LICENSE).

---

## Author & Contact

Architected & Crafted by **Arham Eskafi**
- **Website:** [https://arham.dev](https://arham.dev)
- **Email & Feedback:** [me@arham.dev](mailto:me@arham.dev)
- **In-App Rating & Feedback:** Click **★ Rate & Feedback** in Kinetix's top toolbar or footer.
