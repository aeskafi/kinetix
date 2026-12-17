# Contributing to Kinetix

Thank you for your interest in contributing to **Kinetix**! Contributions of all kinds—bug fixes, new features, translations, Open-Source/FOSS repository packs, and documentation improvements—are welcome.

## Local Development Setup

```bash
# 1. Fork & clone the repository
git clone https://github.com/aeskafi/kinetix.git
cd kinetix

# 2. Install dependencies (automatically provisions aria2c)
npm install

# 3. Start development mode
npm run dev
```

## Verification Before Opening a Pull Request

Please make sure all checks pass locally before submitting a PR:

```bash
npm run typecheck   # TypeScript strict check
npm test            # Security, Vault & Repository unit tests
npm run build       # Production Vite + Electron bundle
```

## Guidelines

- **Keep Core Neutral**: Do **not** hardcode copyrighted torrent infoHashes, tracker URLs, or third-party scraper endpoints inside `electron/` or `src/`. All external trackers, providers, and curated catalogs belong in importable repository files (`.json` / `.txt`).
- **Preserve Electron Security Boundaries**: Never enable `nodeIntegration` or bypass `contextIsolation`; expose new capabilities through typed IPC contracts in `src/types/ipc.ts`, `electron/preload.ts`, and `handleUnlocked(...)` in `electron/main.ts`.
- **Theme & i18n Support**: Ensure UI changes look crisp in both Dark and Daylight Light modes and work cleanly in LTR (`en`, `tr`) and RTL (`fa`) layouts.
- **Commit Messages**: Prefer clear Conventional Commits (`feat:`, `fix:`, `ci:`, `docs:`, `test:`).

## Sharing Community Repositories

You can export your custom trackers, open-source media collections, or Linux ISO packs directly from **Kinetix → Repos → Export Full JSON (`.json`)** and share them with the community (API keys are automatically stripped).
