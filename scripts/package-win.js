#!/usr/bin/env node
/**
 * Kinetix — Standalone Windows Packager (NSIS Setup .exe & Portable .zip)
 * - Provisions the 100% static 64-bit Windows aria2c.exe binary (resources/bin/win32/aria2c.exe)
 * - On Windows hosts (or Linux/macOS with Wine installed): builds both NSIS Setup (.exe) and Portable (.zip)
 * - On Linux hosts without Wine installed: passes `--win zip --x64 -c.win.signAndEditExecutable=false`
 *   to build the complete standalone Windows package `release/Kinetix-1.0.0-win.zip` (and `release/win-unpacked/Kinetix.exe`)
 *   without requiring Wine!
 */

const path = require('node:path');
const { execSync } = require('node:child_process');

const rootDir = path.resolve(__dirname, '..');

function hasWine() {
  if (process.platform === 'win32') return true;
  try {
    execSync('command -v wine64 || command -v wine', { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function main() {
  console.log('[package:win] Provisioning standalone 64-bit Windows aria2c.exe binary...');
  execSync('node scripts/fetch-aria2.js --platform=win32 --arch=x64', {
    cwd: rootDir,
    stdio: 'inherit',
  });

  execSync('npm run build', { cwd: rootDir, stdio: 'inherit' });

  const wineAvailable = hasWine();
  const cmd = wineAvailable
    ? 'npx electron-builder --win nsis zip --x64 --publish never'
    : 'npx electron-builder --win zip --x64 --publish never -c.win.signAndEditExecutable=false';

  if (!wineAvailable) {
    console.log(
      `[package:win] Host OS is ${process.platform} (without Wine). Building standalone Windows portable package (release/Kinetix-1.0.0-win.zip)...`
    );
  }

  execSync(cmd, {
    cwd: rootDir,
    stdio: 'inherit',
  });
}

main();
