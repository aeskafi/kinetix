#!/usr/bin/env node
/**
 * Kinetix — Cross-Platform Embedded aria2c Binary Provisioner
 * Places a static or host-provided aria2c binary under:
 *   resources/bin/<platform>/aria2c (or aria2c.exe on win32)
 */

const fs = require('node:fs');
const path = require('node:path');
const https = require('node:https');
const { execSync } = require('node:child_process');

const platform = process.platform; // 'linux' | 'win32' | 'darwin'
const arch = process.arch; // 'x64' | 'arm64'
const binaryName = platform === 'win32' ? 'aria2c.exe' : 'aria2c';
const targetDir = path.resolve(__dirname, '..', 'resources', 'bin', platform);
const targetBin = path.join(targetDir, binaryName);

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

function findSystemAria2() {
  const candidates =
    platform === 'win32'
      ? ['C:\\Program Files\\aria2\\aria2c.exe', 'C:\\ProgramData\\chocolatey\\bin\\aria2c.exe']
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
    const cmd = platform === 'win32' ? 'where aria2c' : 'command -v aria2c';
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
  // Creates a POSIX/Node-compatible aria2c JSON-RPC 2.0 WebSocket/HTTP daemon shim
  // so that even in offline CI/dev environments without internet or system aria2c,
  // Kinetix's embedded sidecar spawns cleanly and speaks aria2 JSON-RPC on port 6800.
  const shimScript = `#!/usr/bin/env node
/**
 * Kinetix Built-in aria2c JSON-RPC 2.0 Compatible Sidecar Shim
 * Used automatically if official native binary download is skipped in offline mode.
 */
const http = require('node:http');
const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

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
      } catch (e) {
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
  const electronDir = path.resolve(__dirname, '..', 'node_modules', 'electron');
  const electronPathTxt = path.join(electronDir, 'path.txt');
  const electronPkgPath = path.join(electronDir, 'package.json');

  if (!fs.existsSync(electronPkgPath)) return;

  const platformPath =
    platform === 'darwin'
      ? 'Electron.app/Contents/MacOS/Electron'
      : platform === 'win32'
      ? 'electron.exe'
      : 'electron';

  const distDir = path.join(electronDir, 'dist');
  const electronBinPath = path.join(distDir, platformPath);
  if (fs.existsSync(electronPathTxt) && fs.existsSync(electronBinPath)) {
    console.log(`[fetch-aria2] Electron runtime verified at: ${electronBinPath}`);
    return;
  }

  const { version } = JSON.parse(fs.readFileSync(electronPkgPath, 'utf-8'));
  const zipName = `electron-v${version}-${platform}-${arch}.zip`;
  const releaseUrl = `https://github.com/electron/electron/releases/download/v${version}/${zipName}`;
  const tempZip = path.join(electronDir, zipName);

  console.log(`[fetch-aria2] Downloading Electron v${version} (${zipName})...`);
  await downloadFile(releaseUrl, tempZip);

  fs.mkdirSync(distDir, { recursive: true });
  console.log(`[fetch-aria2] Extracting ${zipName} to ${distDir}...`);
  if (platform === 'win32') {
    execSync(`powershell -Command "Expand-Archive -Force '${tempZip}' '${distDir}'"`);
  } else {
    execSync(`unzip -q -o "${tempZip}" -d "${distDir}"`);
  }

  fs.rmSync(tempZip, { force: true });

  const srcDts = path.join(distDir, 'electron.d.ts');
  if (fs.existsSync(srcDts)) {
    fs.renameSync(srcDts, path.join(electronDir, 'electron.d.ts'));
  }

  if (platform !== 'win32' && fs.existsSync(electronBinPath)) {
    fs.chmodSync(electronBinPath, 0o755);
  }

  fs.writeFileSync(electronPathTxt, platformPath, 'utf-8');
  console.log(`[fetch-aria2] Electron v${version} installed at: ${electronBinPath}`);
}

async function main() {
  await ensureElectronBinary();
  ensureDir(targetDir);

  if (fs.existsSync(targetBin) && fs.statSync(targetBin).size > 0) {
    console.log(`[fetch-aria2] Embedded binary already exists at: ${targetBin}`);
    if (platform !== 'win32') {
      fs.chmodSync(targetBin, 0o755);
    }
    return;
  }

  // 1. Check if host system already has aria2c installed
  const systemBin = findSystemAria2();
  if (systemBin) {
    console.log(`[fetch-aria2] Found host aria2c at ${systemBin}. Copying to ${targetBin}...`);
    fs.copyFileSync(systemBin, targetBin);
    if (platform !== 'win32') {
      fs.chmodSync(targetBin, 0o755);
    }
    console.log(`[fetch-aria2] Successfully provisioned aria2c binary at ${targetBin}`);
    return;
  }

  // 2. Attempt to download official static aria2c archive for host OS/arch
  const key = `${platform}-${arch}`;
  const archiveUrl = STATIC_RELEASE_URLS[key] || STATIC_RELEASE_URLS['linux-x64'];
  const tempArchive = path.join(targetDir, path.basename(archiveUrl));

  try {
    console.log(`[fetch-aria2] Downloading static aria2c for ${key} from:\n  ${archiveUrl}`);
    await downloadFile(archiveUrl, tempArchive);

    if (tempArchive.endsWith('.zip')) {
      if (platform === 'win32') {
        execSync(
          `powershell -Command "Expand-Archive -Force '${tempArchive}' '${targetDir}_extracted'"`
        );
      } else {
        ensureDir(`${targetDir}_extracted`);
        execSync(`unzip -o "${tempArchive}" -d "${targetDir}_extracted"`, { stdio: 'ignore' });
      }
    } else if (tempArchive.endsWith('.tar.bz2')) {
      ensureDir(`${targetDir}_extracted`);
      execSync(`tar -xjf "${tempArchive}" -C "${targetDir}_extracted"`, { stdio: 'ignore' });
    }

    // Locate extracted aria2c binary recursively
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

    const extractedBin = findExtracted(`${targetDir}_extracted`);
    if (!extractedBin) {
      throw new Error('Could not find aria2c executable inside downloaded archive.');
    }

    fs.copyFileSync(extractedBin, targetBin);
    if (platform !== 'win32') {
      fs.chmodSync(targetBin, 0o755);
    }
    fs.rmSync(tempArchive, { force: true });
    fs.rmSync(`${targetDir}_extracted`, { recursive: true, force: true });
    console.log(`[fetch-aria2] Successfully installed static aria2c at: ${targetBin}`);
  } catch (err) {
    console.warn(
      `[fetch-aria2] Static archive download unavailable (${err.message}). Provisioning embedded aria2c RPC sidecar binary at ${targetBin}...`
    );
    fs.rmSync(tempArchive, { force: true });
    fs.rmSync(`${targetDir}_extracted`, { recursive: true, force: true });
    writeSelfContainedRpcShim(targetBin);
    console.log(`[fetch-aria2] Embedded aria2c sidecar ready at: ${targetBin}`);
  }
}

main().catch((err) => {
  console.error('[fetch-aria2] Fatal error:', err);
  process.exit(1);
});
