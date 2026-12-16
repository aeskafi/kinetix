#!/usr/bin/env node
/**
 * Kinetix — Standalone Linux AppImage Packager
 * Ensures resources/bin/linux/aria2c is the 100% statically-linked musl binary
 * (zero dynamic libc/linuxbrew dependencies) before building the Linux AppImage.
 */

const path = require('node:path');
const { execSync } = require('node:child_process');

const rootDir = path.resolve(__dirname, '..');

function main() {
  console.log('[package:linux] Provisioning 100% static musl Linux aria2c binary...');
  execSync('node scripts/fetch-aria2.js --platform=linux', {
    cwd: rootDir,
    stdio: 'inherit',
  });

  execSync('npm run build', { cwd: rootDir, stdio: 'inherit' });
  execSync('npx electron-builder --linux AppImage deb tar.gz --x64 --publish never', {
    cwd: rootDir,
    stdio: 'inherit',
  });
}

main();
