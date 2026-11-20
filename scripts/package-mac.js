#!/usr/bin/env node
/**
 * Kinetix — Cross-Platform macOS Packager
 * - On macOS hosts (darwin): builds both .dmg and .zip (using native Apple hdiutil & dmg-license)
 * - On Linux / Windows hosts: builds the complete macOS Kinetix.app bundle packaged as .zip
 *   (since Apple's hdiutil & dmg-license are macOS-only system tools)
 */

const { execSync } = require('node:child_process');

const isMacHost = process.platform === 'darwin';
const targets = isMacHost ? 'dmg zip' : 'zip';

if (!isMacHost) {
  console.log(
    `[package:mac] Host OS is ${process.platform} (dmg-license & Apple hdiutil are macOS-only).`
  );
  console.log(
    '[package:mac] Building macOS Kinetix.app bundle as distributable macOS .zip archive...'
  );
}

try {
  execSync('node scripts/fetch-aria2.js --platform=darwin', { stdio: 'inherit' });
  execSync('npm run build', { stdio: 'inherit' });
  execSync(`npx electron-builder --mac ${targets}`, { stdio: 'inherit' });
} catch (err) {
  process.exit(err.status || 1);
}
