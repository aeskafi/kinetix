#!/usr/bin/env node
/**
 * Kinetix — Cross-Platform macOS Packager (Apple Silicon arm64 + Intel x64)
 * Fixes two common issues when cross-building macOS apps from Linux:
 *   1. Builds Native Apple Silicon (arm64) for M1/M2/M3/M4 Macs so macOS 26 does not
 *      trigger the "X86-64 (Translated)" Rosetta deprecation alarm.
 *   2. Copies libffmpeg.dylib & sibling dylibs directly into Contents/Frameworks/
 *      (@rpath fallback) AND packs with standard POSIX zip/tar.gz so even if
 *      Kinetix.app is copied across an exFAT USB drive that drops directory symlinks,
 *      dyld always finds @rpath/libffmpeg.dylib at launch.
 */

const fs = require('node:fs');
const path = require('node:path');
const { execSync } = require('node:child_process');

const rootDir = path.resolve(__dirname, '..');
const appVersion = require(path.join(rootDir, 'package.json')).version;
const releaseDir = path.join(rootDir, 'release');
const isMacHost = process.platform === 'darwin';

/**
 * Ensures @rpath/libffmpeg.dylib and sibling Chromium libraries exist directly in
 * Kinetix.app/Contents/Frameworks/ as real files (the second @rpath searched by dyld),
 * preventing DYLD "Library not loaded: @rpath/libffmpeg.dylib" if directory symlinks
 * are lost during USB/exFAT file transfers.
 */
function hardenMacAppBundle(appBundleDir) {
  if (!fs.existsSync(appBundleDir)) return;

  const bundledAria2 = path.join(
    appBundleDir,
    'Contents',
    'Resources',
    'bin',
    'darwin',
    'aria2c'
  );
  if (fs.existsSync(bundledAria2)) {
    fs.chmodSync(bundledAria2, 0o755);
  }

  const frameworksDir = path.join(appBundleDir, 'Contents', 'Frameworks');
  const electronFwDir = path.join(frameworksDir, 'Electron Framework.framework');
  const versionALibsDir = path.join(electronFwDir, 'Versions', 'A', 'Libraries');

  if (!fs.existsSync(versionALibsDir)) return;

  console.log(`[package:mac] Hardening @rpath dylibs in ${appBundleDir}...`);
  for (const entry of fs.readdirSync(versionALibsDir)) {
    const srcFile = path.join(versionALibsDir, entry);
    const destInFrameworks = path.join(frameworksDir, entry);
    if (fs.statSync(srcFile).isFile() && !fs.existsSync(destInFrameworks)) {
      fs.copyFileSync(srcFile, destInFrameworks);
    }
  }
}

/**
 * Writes a 1-click macOS installer/Gatekeeper-fix helper script next to Kinetix.app
 */
function writeMacInstallerCommand(targetFolder) {
  if (!fs.existsSync(targetFolder)) return;
  const cmdPath = path.join(targetFolder, 'Install-Kinetix-Mac.command');
  const script = `#!/usr/bin/env bash
set -e
DIR="$(cd "$(dirname "$0")" && pwd)"
APP_SRC="$DIR/Kinetix.app"
APP_DEST="/Applications/Kinetix.app"

echo "========================================================"
echo " Kinetix — macOS Apple Silicon / Intel Setup Helper"
echo "========================================================"

if [ ! -d "$APP_SRC" ]; then
  echo "Error: Kinetix.app not found in $DIR"
  exit 1
fi

echo "[1/3] Removing macOS Gatekeeper quarantine attributes..."
xattr -cr "$APP_SRC" || true

echo "[2/3] Copying Kinetix.app to /Applications/Kinetix.app..."
rm -rf "$APP_DEST"
cp -R "$APP_SRC" "$APP_DEST"
xattr -cr "$APP_DEST" || true

echo "[3/3] Refreshing local ad-hoc signature for Kinetix & bundled aria2c..."
chmod +x "$APP_DEST/Contents/Resources/bin/darwin/aria2c" 2>/dev/null || true
codesign --force --sign - "$APP_DEST/Contents/Resources/bin/darwin/aria2c" 2>/dev/null || true
codesign --force --deep --sign - "$APP_DEST" 2>/dev/null || true

echo "Done! Launching Kinetix..."
open "$APP_DEST"
`;
  fs.writeFileSync(cmdPath, script, { mode: 0o755 });
}

function main() {
  // Re-generate darwin aria2c sidecar
  const darwinBin = path.join(rootDir, 'resources', 'bin', 'darwin', 'aria2c');
  if (fs.existsSync(darwinBin)) {
    fs.rmSync(darwinBin, { force: true });
  }
  execSync('node scripts/fetch-aria2.js --platform=darwin --arch=arm64', {
    cwd: rootDir,
    stdio: 'inherit',
  });

  execSync('npm run build', { cwd: rootDir, stdio: 'inherit' });

  const targets = isMacHost ? 'dmg zip' : 'zip';
  console.log(
    '[package:mac] Building Native Apple Silicon (arm64) & Intel (x64) macOS bundles...'
  );
  execSync(`npx electron-builder --mac ${targets} --arm64 --x64 --publish never`, {
    cwd: rootDir,
    stdio: 'inherit',
  });

  const macArm64Dir = path.join(releaseDir, 'mac-arm64');
  const macX64Dir = path.join(releaseDir, 'mac');

  hardenMacAppBundle(path.join(macArm64Dir, 'Kinetix.app'));
  hardenMacAppBundle(path.join(macX64Dir, 'Kinetix.app'));

  writeMacInstallerCommand(macArm64Dir);
  writeMacInstallerCommand(macX64Dir);

  // Re-pack archives with standard POSIX zip (-ry preserves symlinks) + tar.gz
  if (!isMacHost && fs.existsSync(macArm64Dir)) {
    const arm64Zip = path.join(releaseDir, `Kinetix-${appVersion}-arm64-mac.zip`);
    const arm64TarGz = path.join(releaseDir, `Kinetix-${appVersion}-arm64-mac.tar.gz`);
    try {
      fs.rmSync(arm64Zip, { force: true });
      execSync(`zip -ry -q "${arm64Zip}" Kinetix.app Install-Kinetix-Mac.command`, {
        cwd: macArm64Dir,
        stdio: 'inherit',
      });
      execSync(
        `tar -czf "${arm64TarGz}" -C "${macArm64Dir}" Kinetix.app Install-Kinetix-Mac.command`,
        { stdio: 'inherit' }
      );
      console.log(
        `[package:mac] Native Apple Silicon (M1/M2/M3/M4) packages ready:\n  - ${arm64Zip}\n  - ${arm64TarGz}`
      );
    } catch (e) {
      console.warn('[package:mac] Archive repack warning:', e.message);
    }
  }

  if (!isMacHost && fs.existsSync(macX64Dir)) {
    const x64Zip = path.join(releaseDir, `Kinetix-${appVersion}-mac.zip`);
    try {
      fs.rmSync(x64Zip, { force: true });
      execSync(`zip -ry -q "${x64Zip}" Kinetix.app Install-Kinetix-Mac.command`, {
        cwd: macX64Dir,
        stdio: 'inherit',
      });
    } catch {
      // ignore
    }
  }
}

main();
