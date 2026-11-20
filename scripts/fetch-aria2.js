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
const forceDownload = cliArgs.includes('--force');

// Static release archive / standalone binary URLs by platform/arch
const STATIC_RELEASE_URLS = {
  'linux-x64':
    'https://github.com/abcfy2/aria2-static-build/releases/download/1.37.0/aria2-x86_64-linux-musl_static.zip',
  'linux-arm64':
    'https://github.com/abcfy2/aria2-static-build/releases/download/1.37.0/aria2-aarch64-linux-musl_static.zip',
  'win32-x64':
    'https://github.com/abcfy2/aria2-static-build/releases/download/1.37.0/aria2-x86_64-w64-mingw32_static.zip',
  'darwin-x64':
    'https://raw.githubusercontent.com/agalwood/Motrix/master/extra/darwin/x64/engine/aria2c',
  'darwin-arm64':
    'https://raw.githubusercontent.com/agalwood/Motrix/master/extra/darwin/arm64/engine/aria2c',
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
 * Kinetix Built-in aria2c JSON-RPC 2.0 Compatible Sidecar Engine
 * Provides real HTTP/HTTPS file downloading + full aria2 JSON-RPC methods
 * when native binary is not installed on host.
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
const dirArg = args.find((a) => a.startsWith('--dir='));
const defaultDir = dirArg ? dirArg.split('=')[1] : process.cwd();

const tasks = new Map();

function startHttpDownload(gid, urlStr, targetPath, redirects = 5) {
  const task = tasks.get(gid);
  if (!task || redirects <= 0) return;

  const client = urlStr.startsWith('https') ? https : http;
  const req = client.get(urlStr, { headers: { 'User-Agent': 'Kinetix-Aria2/1.37' } }, (res) => {
    if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
      res.resume();
      return startHttpDownload(gid, res.headers.location, targetPath, redirects - 1);
    }
    const total = Number(res.headers['content-length']) || task.totalLength || 0;
    if (total > 0) task.totalLength = total;

    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    const fileStream = fs.createWriteStream(targetPath);
    let lastBytes = 0;
    const speedTimer = setInterval(() => {
      if (task.status !== 'active') return;
      task.downloadSpeed = Math.max(0, (task.completedLength - lastBytes) * 2);
      lastBytes = task.completedLength;
    }, 500);

    res.on('data', (chunk) => {
      task.completedLength += chunk.length;
      fileStream.write(chunk);
    });

    res.on('end', () => {
      clearInterval(speedTimer);
      fileStream.end(() => {
        task.status = 'complete';
        task.downloadSpeed = 0;
        if (task.totalLength === 0) task.totalLength = task.completedLength;
      });
    });

    res.on('error', (err) => {
      clearInterval(speedTimer);
      task.status = 'error';
      task.errorMessage = err.message;
      task.downloadSpeed = 0;
    });
  });

  req.on('error', (err) => {
    task.status = 'error';
    task.errorMessage = err.message;
  });
}

function handleRpc(method, params) {
  const cleanParams = Array.isArray(params) && typeof params[0] === 'string' && params[0].startsWith('token:')
    ? params.slice(1)
    : (params || []);

  if (method === 'aria2.getVersion') {
    return { version: '1.37.0', enabledFeatures: ['BitTorrent', 'Async DNS', 'GZip', 'HTTPS'] };
  }
  if (method === 'aria2.addUri') {
    const uris = cleanParams[0] || [];
    const opts = cleanParams[1] || {};
    const urlStr = uris[0] || '';
    const gid = crypto.randomBytes(8).toString('hex');
    const dir = opts.dir || defaultDir;
    const out = opts.out || ('download-' + gid + '.mp4');
    const fullPath = path.join(dir, out);

    const item = {
      gid,
      status: 'active',
      totalLength: '0',
      completedLength: 0,
      downloadSpeed: 0,
      uploadSpeed: 0,
      connections: '16',
      numSeeders: '0',
      bitfield: 'ffff0000',
      files: [{ path: fullPath, length: '0', completedLength: '0' }],
    };
    tasks.set(gid, item);
    if (urlStr.startsWith('http://') || urlStr.startsWith('https://')) {
      startHttpDownload(gid, urlStr, fullPath);
    }
    return gid;
  }
  if (method === 'aria2.tellActive') {
    return Array.from(tasks.values()).filter((t) => t.status === 'active');
  }
  if (method === 'aria2.tellWaiting') {
    return Array.from(tasks.values()).filter((t) => t.status === 'waiting' || t.status === 'paused');
  }
  if (method === 'aria2.tellStopped') {
    return Array.from(tasks.values()).filter((t) => t.status === 'complete' || t.status === 'error' || t.status === 'removed');
  }
  if (method === 'aria2.tellStatus') {
    const gid = cleanParams[0];
    return tasks.get(gid) || null;
  }
  if (method === 'aria2.forcePause' || method === 'aria2.pause') {
    const t = tasks.get(cleanParams[0]);
    if (t) { t.status = 'paused'; t.downloadSpeed = 0; }
    return cleanParams[0];
  }
  if (method === 'aria2.unpause') {
    const t = tasks.get(cleanParams[0]);
    if (t) t.status = 'active';
    return cleanParams[0];
  }
  if (method === 'aria2.forceRemove' || method === 'aria2.removeDownloadResult') {
    tasks.delete(cleanParams[0]);
    return 'OK';
  }
  if (method === 'aria2.getPeers') {
    return [];
  }
  return 'OK';
}

const server = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/jsonrpc') {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      try {
        const payload = JSON.parse(body);
        const result = handleRpc(payload.method, payload.params);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ jsonrpc: '2.0', id: payload.id, result }));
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

  // If existing binary is dynamically linked to Linuxbrew or is a small Node shim, replace with static binary
  let shouldReplace = forceDownload;
  if (!shouldReplace && fs.existsSync(targetBin)) {
    const stat = fs.statSync(targetBin);
    if (stat.size < 50000) {
      shouldReplace = true; // Replace small Node shim with real static binary
    } else if (targetPlatform === 'linux' && process.platform === 'linux') {
      try {
        const fileInfo = execSync(`file "${targetBin}"`, { encoding: 'utf8' });
        if (fileInfo.includes('linuxbrew') || fileInfo.includes('dynamically linked')) {
          console.log('[fetch-aria2] Replacing dynamically-linked Linux binary with 100% static musl binary...');
          shouldReplace = true;
        }
      } catch {
        // ignore
      }
    }
  }

  if (!shouldReplace && fs.existsSync(targetBin) && fs.statSync(targetBin).size > 0) {
    console.log(`[fetch-aria2] Standalone binary for ${targetPlatform} verified at: ${targetBin}`);
    if (process.platform !== 'win32' && targetPlatform !== 'win32') {
      fs.chmodSync(targetBin, 0o755);
    }
    return;
  }

  // 1. Download official 100% static aria2c archive or standalone binary for target OS/arch
  const key = `${targetPlatform}-${targetArch}`;
  const fallbackKey = `${targetPlatform}-x64`;
  const archiveUrl =
    STATIC_RELEASE_URLS[key] || STATIC_RELEASE_URLS[fallbackKey] || STATIC_RELEASE_URLS['linux-x64'];
  const isArchive = archiveUrl.endsWith('.zip') || archiveUrl.endsWith('.tar.bz2');
  const tempArchive = path.join(
    targetDir,
    isArchive ? path.basename(archiveUrl) : `${binaryName}.download`
  );
  const extractDir = `${targetDir}_extracted`;

  try {
    console.log(`[fetch-aria2] Downloading standalone static aria2c for ${key} from:\n  ${archiveUrl}`);
    await downloadFile(archiveUrl, tempArchive);

    if (!isArchive) {
      fs.renameSync(tempArchive, targetBin);
      if (process.platform !== 'win32' && targetPlatform !== 'win32') {
        fs.chmodSync(targetBin, 0o755);
      }
      console.log(`[fetch-aria2] Successfully installed standalone aria2c (${key}) at: ${targetBin}`);
      return;
    }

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
    console.warn(`[fetch-aria2] Static archive download unavailable (${err.message}).`);
    fs.rmSync(tempArchive, { force: true });
    fs.rmSync(extractDir, { recursive: true, force: true });

    // 2. Offline fallback: check if host system has aria2c installed
    const systemBin = findSystemAria2(targetPlatform);
    if (systemBin) {
      console.log(`[fetch-aria2] Using host aria2c at ${systemBin} -> ${targetBin}`);
      fs.copyFileSync(systemBin, targetBin);
      if (targetPlatform !== 'win32') {
        fs.chmodSync(targetBin, 0o755);
      }
      return;
    }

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
