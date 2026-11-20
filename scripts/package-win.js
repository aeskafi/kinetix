#!/usr/bin/env node
/**
 * Kinetix — Standalone Windows Packager (NSIS Installer & Portable Zip)
 * - Provisions the 100% static 64-bit Windows aria2c.exe binary (resources/bin/win32/aria2c.exe)
 * - On Windows hosts (or Linux/macOS with Wine installed): builds both NSIS Setup .exe and Portable .zip
 * - On Linux/macOS hosts without Wine: builds the complete standalone Windows .zip bundle
 *   (containing Kinetix.exe + resources/bin/win32/aria2c.exe)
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
  const targets = wineAvailable ? 'nsis zip' : 'zip';

  if (!wineAvailable) {
    console.log(
      `[package:win] Host OS is ${process.platform} without Wine installed. Building standalone Windows portable .zip package...`
    );
  }

  execSync(`npx electron-builder --win ${targets} --x64`, {
    cwd: rootDir,
    stdio: 'inherit',
  });
}

main();
