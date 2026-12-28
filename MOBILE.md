# Kinetix Mobile (Android & iOS — Capacitor 7)

Kinetix uses **Capacitor 7** to ship the same React 18 + TypeScript + Tailwind UI and shared discovery/anime logic on **Android** and **iOS** without affecting the Electron desktop app.

---

## Architecture Overview

- **`src/platform/bootstrap.ts`**: Detects whether Electron's preload bridge (`window.kinetix`) exists.
  - **Desktop (Electron):** leaves `window.kinetix` 100% untouched.
  - **Mobile (Capacitor / Android / iOS):** installs the native mobile adapter automatically before React mounts.
- **`src/platform/mobileApi.ts`**: Implements `KinetixElectronAPI` using:
  - **`CapacitorHttp`** (native HTTP layer — bypasses WebView CORS limits for AniList, Jikan, Cinemeta, and Miruro).
  - **`@capacitor/preferences`** (persists settings, custom repositories, and mobile queue).
  - **`@capacitor/browser`** (opens external URLs, trailers, and stream handoffs).
- **`src/components/MobileBottomNav.tsx`**: Touch-friendly bottom navigation bar shown only on `<768px` screens with `env(safe-area-inset-bottom)` support and live queue count badges.
- **`capacitor.config.ts`**: Configures `com.kinetix.mediamanager`, `CapacitorHttp`, dark status bar (`#090c12`), and splash screen.

---

## Commands

```bash
# Build web bundle and sync assets + plugins into android/ and ios/
npm run build:mobile

# Sync only (after dist/ is already built)
npm run cap:sync

# Open native Android project in Android Studio
npm run cap:android

# Open native iOS project in Xcode (macOS only)
npm run cap:ios
```

---

## Building the Android APK

### Requirements
- **JDK 21** (or JDK 17)
- **Android Studio** / Android SDK (API 34+)

### Debug APK (CLI)
```bash
npm run build:mobile
cd android
./gradlew assembleDebug
```
Output: `android/app/build/outputs/apk/debug/app-debug.apk`

### Signed Release APK / AAB
Open `android/` in Android Studio (`npm run cap:android`), then select **Build → Generate Signed App Bundle / APK**.

---

## Building for iOS (macOS only)

### Requirements
- **macOS** with **Xcode 15+**
- **CocoaPods** (`brew install cocoapods`)

```bash
npm run build:mobile
cd ios/App && pod install
npm run cap:ios
```

---

## Desktop Parity & Roadmap Notes

- **Supported today on Mobile:** Live **Discover** (Cinemeta), live **Anime Hub** (AniList GraphQL + Jikan fallback + Miruro episode/stream resolution), **Repository import/export** (JSON/URL), **Multi-language UI** (`EN` / `FA` RTL / `TR`), **Dark/Light themes**, **Mobile Queue state**, and external stream/browser handoff.
- **Next mobile native milestones:**
  1. Native Android **ExoPlayer / Media3** plugin (with `Origin` + `Referer` headers & multi-audio/multi-sub switching).
  2. Background HTTP download plugin (`WorkManager` on Android / `URLSession` on iOS).
  3. Optional Android foreground-service BitTorrent plugin (`libtorrent` / embedded `aria2c`).
  4. GitHub Actions CI job to build & attach `kinetix-android.apk` to releases.
