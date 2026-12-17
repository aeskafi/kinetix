# Security Policy

## Supported Versions

Security fixes are applied to the latest release on the `main` branch.

| Version | Supported |
| :--- | :---: |
| `1.x` (latest) | :white_check_mark: |

## Kinetix Security Architecture

Kinetix is designed as a **local-first desktop application**:
- **Process Isolation**: Electron renderer runs with `contextIsolation: true` and `nodeIntegration: false`, communicating strictly through the typed `window.kinetix` preload bridge.
- **App Lock & Main-Process IPC Gate**: When App Lock is enabled (PIN, 3×3 Pattern, Master Password, and/or OS Biometrics), sensitive IPC handlers (`download:*`, `search:*`, `repo:*`, `settings:*`, `subtitles:*`) are blocked inside the Electron main process (`APP_LOCKED`), and telemetry broadcasts pause.
- **Credential Hashing**: Unlock credentials are hashed with salted `scrypt` (`N=16384, r=8, p=1`) and verified using `crypto.timingSafeEqual`, backed by exponential brute-force cooldowns.
- **AES-256-GCM Local Vault**: Optional local vault encryption seals `kinetix-store.json` and `kinetix-repositories.json` into `kinetix.vault` on lock or app exit using a per-vault 256-bit DEK and deletes plaintext files while locked.
- **OS Keychain Protection**: Optional API keys (Real-Debrid, OpenSubtitles, SubDL, Prowlarr) are encrypted via Electron's `safeStorage` and are never included in repository exports.

## Reporting a Vulnerability

If you discover a security vulnerability, please **do not** open a public GitHub issue. Instead, report it privately via email:

- **Email**: [me@arham.dev](mailto:me@arham.dev)
- **Subject**: `[Kinetix Security] <short summary>`

Please include steps to reproduce, affected OS/version, and any suggested fix. You will receive a response as quickly as possible so the issue can be patched before public disclosure.
