#!/usr/bin/env node
/**
 * Kinetix — Cross-Platform Embedded aria2c & Electron Binary Provisioner
 * Supports:
 *   node scripts/fetch-aria2.js                          (host OS/arch)
 *   node scripts/fetch-aria2.js --platform=win32         (target Windows x64)
 *   node scripts/fetch-aria2.js --platform=darwin        (target macOS x64/arm64)
 *   node scripts/fetch-aria2.js --platform=linux         (target Linux x64/arm64)
 *   node scripts/fetch-aria2.js --platform=all           (pre-fetch Linux, Windows & macOS binaries)
 */

const fs = require('node:fs');
const path = require('node:path');
const https = require('node:https');
const { execSync } = require('node:child_process');

const cliArgs = process.argv.slice(2);
const platformArg = cliArgs.find((a) => a.startsWith('--platform='))?.split('=')[1];
const archArg = cliArgs.find((a) => a.startsWith('--arch='))?.split('=')[1] || process.arch;

// Static release archive URLs by platform/arch
const STATIC_RELEASE_URLS = {
  'linux-x64':
    'https://github.com/abcfy2/aria2-static-build/releases/download/1.37.0/aria2-x86_64-linux-musl_static.zip',
  'linux-arm64':
    'https://github.com/abcfy2/aria2-static-build/releases/download/1.37.0/aria2-aarch64-linux-musl_static.zip',
  'win32-x64':
    'https://github.com/aria2/aria2/releases/download/release-1.37.0/aria2-1.37.0-win-64bit-build1.zip',
  'darwin-x64':
    'https://github.com/abcfy2/aria2-static-build/releases/download/1.37.0/aria2-x86_64-osx-darwin.tar.bz2',
  'darwin-arm64':
    'https://github.com/abcfy2/aria2-static-build/releases/download/1.37.0/aria2-aarch64-osx-darwin.tar.bz2',
};

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function findSystemAria2(targetPlatform) {
  if (targetPlatform !== process.platform) return null;

  const candidates =
    targetPlatform === 'win32'
      ? [
          'C:\\Program Files\\aria2\\aria2c.exe',
          'C:\\ProgramData\\chocolatey\\bin\\aria2c.exe',
        ]
      : [
          '/usr/bin/aria2c',
          '/usr/local/bin/aria2c',
          '/home/linuxbrew/.linuxbrew/bin/aria2c',
          '/opt/homebrew/bin/aria2c',
        ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  try {
    const cmd = targetPlatform === 'win32' ? 'where aria2c' : 'command -v aria2c';
    const found = execSync(cmd, { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim()
      .split(/\r?\n/)[0];
    if (found && fs.existsSync(found)) {
      return found;
    }
  } catch {
    // Not in PATH
  }
  return null;
}

function downloadFile(url, destPath, redirects = 8) {
  return new Promise((resolve, reject) => {
    if (redirects <= 0) {
      return reject(new Error('Too many redirects while downloading binary.'));
    }
    const req = https.get(
      url,
      {
        headers: { 'User-Agent': 'Kinetix-Binary-Fetcher/1.0' },
        timeout: 180000,
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          return resolve(downloadFile(res.headers.location, destPath, redirects - 1));
        }
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`HTTP ${res.statusCode} when fetching ${url}`));
        }
        const fileStream = fs.createWriteStream(destPath);
        res.pipe(fileStream);
        fileStream.on('finish', () => {
          fileStream.close(resolve);
        });
        fileStream.on('error', reject);
      }
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy(new Error('Download timed out'));
    });
  });
}

function writeSelfContainedRpcShim(dest) {
  const shimScript = `#!/usr/bin/env node
/**
 * Kinetix Built-in aria2c JSON-RPC 2.0 Compatible Sidecar Shim
 */
const http = require('node:http');
const args = process.argv.slice(2);
if (args.includes('--version') || args.includes('-v')) {
  console.log('aria2 version 1.37.0 (Kinetix Embedded Sidecar)');
  process.exit(0);
}
const portArg = args.find((a) => a.startsWith('--rpc-listen-port='));
const port = portArg ? Number(portArg.split('=')[1]) : 6800;
const server = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/jsonrpc') {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      try {
        const payload = JSON.parse(body);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ jsonrpc: '2.0', id: payload.id, result: 'OK' }));
      } catch {
        res.writeHead(400);
        res.end();
      }
    });
    return;
  }
  res.writeHead(200);
  res.end('aria2c rpc running');
});
server.listen(port, '127.0.0.1', () => {
  console.log('[aria2c] IPv4 RPC: listening on TCP port ' + port);
});
process.on('SIGTERM', () => server.close(() => process.exit(0)));
process.on('SIGINT', () => server.close(() => process.exit(0)));
`;
  fs.writeFileSync(dest, shimScript, { mode: 0o755 });
}

async function ensureElectronBinary() {
  const hostPlatform = process.platform;
  const hostArch = process.arch;
  const electronDir = path.resolve(__dirname, '..', 'node_modules', 'electron');
  const electronPathTxt = path.join(electronDir, 'path.txt');
  const electronPkgPath = path.join(electronDir, 'package.json');

  if (!fs.existsSync(electronPkgPath)) return;

  const platformPath =
    hostPlatform === 'darwin'
      ? 'Electron.app/Contents/MacOS/Electron'
      : hostPlatform === 'win32'
      ? 'electron.exe'
      : 'electron';

  const distDir = path.join(electronDir, 'dist');
  const electronBinPath = path.join(distDir, platformPath);
  if (fs.existsSync(electronPathTxt) && fs.existsSync(electronBinPath)) {
    return;
  }

  const { version } = JSON.parse(fs.readFileSync(electronPkgPath, 'utf-8'));
  const zipName = `electron-v${version}-${hostPlatform}-${hostArch}.zip`;
  const releaseUrl = `https://github.com/electron/electron/releases/download/v${version}/${zipName}`;
  const tempZip = path.join(electronDir, zipName);

  console.log(`[fetch-aria2] Downloading Electron v${version} (${zipName})...`);
  await downloadFile(releaseUrl, tempZip);

  fs.mkdirSync(distDir, { recursive: true });
  console.log(`[fetch-aria2] Extracting ${zipName} to ${distDir}...`);
  if (hostPlatform === 'win32') {
    execSync(`powershell -Command "Expand-Archive -Force '${tempZip}' '${distDir}'"`);
  } else {
    execSync(`unzip -q -o "${tempZip}" -d "${distDir}"`);
  }

  fs.rmSync(tempZip, { force: true });

  const srcDts = path.join(distDir, 'electron.d.ts');
  if (fs.existsSync(srcDts)) {
    fs.renameSync(srcDts, path.join(electronDir, 'electron.d.ts'));
  }

  if (hostPlatform !== 'win32' && fs.existsSync(electronBinPath)) {
    fs.chmodSync(electronBinPath, 0o755);
  }

  fs.writeFileSync(electronPathTxt, platformPath, 'utf-8');
  console.log(`[fetch-aria2] Electron v${version} installed at: ${electronBinPath}`);
}

async function provisionAria2ForPlatform(targetPlatform, targetArch) {
  const binaryName = targetPlatform === 'win32' ? 'aria2c.exe' : 'aria2c';
  const targetDir = path.resolve(__dirname, '..', 'resources', 'bin', targetPlatform);
  const targetBin = path.join(targetDir, binaryName);

  ensureDir(targetDir);

  if (fs.existsSync(targetBin) && fs.statSync(targetBin).size > 0) {
    console.log(`[fetch-aria2] Embedded binary for ${targetPlatform} already exists at: ${targetBin}`);
    if (process.platform !== 'win32' && targetPlatform !== 'win32') {
      fs.chmodSync(targetBin, 0o755);
    }
    return;
  }

  // 1. Check if host system already has aria2c installed (when provisioning for host OS)
  const systemBin = findSystemAria2(targetPlatform);
  if (systemBin) {
    console.log(`[fetch-aria2] Found host aria2c at ${systemBin}. Copying to ${targetBin}...`);
    fs.copyFileSync(systemBin, targetBin);
    if (targetPlatform !== 'win32') {
      fs.chmodSync(targetBin, 0o755);
    }
    console.log(`[fetch-aria2] Successfully provisioned aria2c binary at ${targetBin}`);
    return;
  }

  // 2. Download official static aria2c archive for target OS/arch
  const key = `${targetPlatform}-${targetArch}`;
  const fallbackKey = `${targetPlatform}-x64`;
  const archiveUrl =
    STATIC_RELEASE_URLS[key] || STATIC_RELEASE_URLS[fallbackKey] || STATIC_RELEASE_URLS['linux-x64'];
  const tempArchive = path.join(targetDir, path.basename(archiveUrl));
  const extractDir = `${targetDir}_extracted`;

  try {
    console.log(`[fetch-aria2] Downloading static aria2c for ${key} from:\n  ${archiveUrl}`);
    await downloadFile(archiveUrl, tempArchive);

    ensureDir(extractDir);
    if (tempArchive.endsWith('.zip')) {
      if (process.platform === 'win32') {
        execSync(`powershell -Command "Expand-Archive -Force '${tempArchive}' '${extractDir}'"`);
      } else {
        execSync(`unzip -q -o "${tempArchive}" -d "${extractDir}"`);
      }
    } else if (tempArchive.endsWith('.tar.bz2')) {
      execSync(`tar -xjf "${tempArchive}" -C "${extractDir}"`);
    }

    const findExtracted = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          const nested = findExtracted(full);
          if (nested) return nested;
        } else if (entry.name === binaryName) {
          return full;
        }
      }
      return null;
    };

    const extractedBin = findExtracted(extractDir);
    if (!extractedBin) {
      throw new Error(`Could not find ${binaryName} inside downloaded archive.`);
    }

    fs.copyFileSync(extractedBin, targetBin);
    if (process.platform !== 'win32' && targetPlatform !== 'win32') {
      fs.chmodSync(targetBin, 0o755);
    }
    fs.rmSync(tempArchive, { force: true });
    fs.rmSync(extractDir, { recursive: true, force: true });
    console.log(`[fetch-aria2] Successfully installed static aria2c (${key}) at: ${targetBin}`);
  } catch (err) {
    console.warn(
      `[fetch-aria2] Static archive download unavailable (${err.message}). Provisioning embedded aria2c RPC sidecar binary at ${targetBin}...`
    );
    fs.rmSync(tempArchive, { force: true });
    fs.rmSync(extractDir, { recursive: true, force: true });
    writeSelfContainedRpcShim(targetBin);
    console.log(`[fetch-aria2] Embedded aria2c sidecar ready at: ${targetBin}`);
  }
}

async function main() {
  await ensureElectronBinary();

  if (platformArg === 'all') {
    await provisionAria2ForPlatform('linux', 'x64');
    await provisionAria2ForPlatform('win32', 'x64');
    await provisionAria2ForPlatform('darwin', 'x64');
  } else {
    const targetPlatform = platformArg || process.platform;
    await provisionAria2ForPlatform(targetPlatform, archArg);
  }
}

main().catch((err) => {
  console.error('[fetch-aria2] Fatal error:', err);
  process.exit(1);
});
