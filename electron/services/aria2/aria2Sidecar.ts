import { spawn, execSync, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { app } from 'electron';
import { appStore } from '../store/appStore';
import { repositoryService } from '../repository/repositoryService';

export function getActiveTrackers(): string[] {
  return Array.from(
    new Set(
      repositoryService
        .getEnabledTrackers()
        .map((t) => t.trim())
        .filter((t) => /^(udp|http|https|ws|wss):\/\/[^\s,]+$/i.test(t))
    )
  ).slice(0, 40);
}

export class Aria2Sidecar {
  private child: ChildProcess | null = null;
  private rpcPort = 6800;
  private readonly rpcSecret: string;
  private lastError: string | null = null;
  private startPromise: Promise<void> | null = null;

  constructor() {
    this.rpcSecret = crypto.randomBytes(16).toString('hex');
  }

  public isRunning(): boolean {
    return this.child !== null && this.child.exitCode === null && !this.child.killed;
  }

  public getLastError(): string | null {
    return this.lastError;
  }

  public async ensureRunning(): Promise<void> {
    if (this.isRunning() && (await this.isRpcHealthy())) {
      return;
    }
    if (this.child) {
      await this.stop();
    }
    await this.start();
  }

  public async isRpcHealthy(timeoutMs = 1500): Promise<boolean> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(this.getHttpRpcUrl(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 'health',
          method: 'aria2.getVersion',
          params: [`token:${this.rpcSecret}`],
        }),
      });
      return res.ok;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  public getRpcPort(): number {
    return this.rpcPort;
  }

  public getRpcSecret(): string {
    return this.rpcSecret;
  }

  public getWsRpcUrl(): string {
    return `ws://127.0.0.1:${this.rpcPort}/jsonrpc`;
  }

  public getHttpRpcUrl(): string {
    return `http://127.0.0.1:${this.rpcPort}/jsonrpc`;
  }

  public resolveBinaryPath(): { command: string; isNodeShim: boolean } {
    const platform = process.platform;
    const binName = platform === 'win32' ? 'aria2c.exe' : 'aria2c';

    // 1. Prioritize Kinetix's bundled standalone binary inside extraResources or workspace resources/bin
    const bundledCandidates = [
      process.resourcesPath ? path.join(process.resourcesPath, 'bin', platform, binName) : '',
      path.resolve(__dirname, '..', 'resources', 'bin', platform, binName),
      path.resolve(process.cwd(), 'resources', 'bin', platform, binName),
    ].filter(Boolean);

    let resolvedPath = '';
    for (const candidate of bundledCandidates) {
      if (fs.existsSync(candidate)) {
        resolvedPath = candidate;
        break;
      }
    }

    // 2. Fallback to system / Homebrew paths if bundled binary is not found
    if (!resolvedPath) {
      for (const sysCandidate of [
        '/opt/homebrew/bin/aria2c',
        '/usr/local/bin/aria2c',
        '/usr/bin/aria2c',
      ]) {
        if (fs.existsSync(sysCandidate)) {
          resolvedPath = sysCandidate;
          break;
        }
      }
    }

    if (!resolvedPath) {
      resolvedPath = binName;
    }

    // Ensure executable permissions & macOS Apple Silicon ad-hoc code signature / quarantine removal
    if (platform !== 'win32' && fs.existsSync(resolvedPath)) {
      try {
        fs.chmodSync(resolvedPath, 0o755);
      } catch {
        // ignore read-only mount
      }
      if (platform === 'darwin') {
        try {
          execSync(`/usr/bin/xattr -cr "${resolvedPath}" 2>/dev/null || true`, {
            stdio: 'ignore',
          });
          execSync(`/usr/bin/codesign --force --sign - "${resolvedPath}" 2>/dev/null || true`, {
            stdio: 'ignore',
          });
        } catch {
          // ignore
        }
      }
    }

    // Detect if the resolved file is our embedded Node.js RPC shim script
    let isNodeShim = false;
    try {
      if (fs.existsSync(resolvedPath)) {
        const head = fs.readFileSync(resolvedPath).subarray(0, 64).toString('utf8');
        if (head.startsWith('#!/usr/bin/env node')) {
          isNodeShim = true;
        }
      }
    } catch {
      // ignore
    }

    return { command: resolvedPath, isNodeShim };
  }

  private cleanupOrphanedAria2(): void {
    try {
      if (process.platform === 'win32') {
        execSync('taskkill /F /IM aria2c.exe', { stdio: 'ignore' });
      } else {
        execSync('pkill -f "aria2c.*--rpc-listen-port="', { stdio: 'ignore' });
      }
    } catch {
      // No orphaned process found
    }
  }

  private checkPortFree(port: number): Promise<boolean> {
    return new Promise((resolve) => {
      const srv = net.createServer();
      srv.once('error', () => resolve(false));
      srv.once('listening', () => {
        srv.close(() => resolve(true));
      });
      srv.listen(port, '127.0.0.1');
    });
  }

  private async resolveAvailablePort(preferredPort = 6800): Promise<number> {
    if (await this.checkPortFree(preferredPort)) {
      return preferredPort;
    }

    // Attempt to clean up any orphaned aria2c daemon from an earlier session
    this.cleanupOrphanedAria2();
    await new Promise((r) => setTimeout(r, 350));

    if (await this.checkPortFree(preferredPort)) {
      return preferredPort;
    }

    // Probe ports 6801..6820 if 6800 is occupied by another application
    for (let p = preferredPort + 1; p <= preferredPort + 20; p++) {
      if (await this.checkPortFree(p)) {
        return p;
      }
    }
    return preferredPort;
  }

  private async waitForRpcReady(timeoutMs = 5000): Promise<boolean> {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      try {
        const res = await fetch(this.getHttpRpcUrl(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 'ping',
            method: 'aria2.getVersion',
            params: [`token:${this.rpcSecret}`],
          }),
        });
        if (res.ok) {
          return true;
        }
      } catch {
        // Still booting
      }
      await new Promise((r) => setTimeout(r, 150));
    }
    return false;
  }

  public async start(): Promise<void> {
    if (this.child) return;
    if (this.startPromise) return this.startPromise;

    this.startPromise = this.doStart().finally(() => {
      this.startPromise = null;
    });
    return this.startPromise;
  }

  private async doStart(): Promise<void> {
    this.lastError = null;
    this.rpcPort = await this.resolveAvailablePort(6800);
    const { command: binaryPath, isNodeShim } = this.resolveBinaryPath();
    const settings = appStore.getSettings();
    const sessionFile = appStore.getSessionFilePath();

    // Ensure download dir and session file always exist before spawning aria2c
    // (aria2c exits immediately if --input-file does not exist)
    try {
      if (settings.downloadDir && !fs.existsSync(settings.downloadDir)) {
        fs.mkdirSync(settings.downloadDir, { recursive: true });
      }
      const sessionDir = path.dirname(sessionFile);
      if (!fs.existsSync(sessionDir)) {
        fs.mkdirSync(sessionDir, { recursive: true });
      }
      if (!fs.existsSync(sessionFile)) {
        fs.writeFileSync(sessionFile, '', 'utf-8');
      }
    } catch (fsErr: any) {
      this.lastError = `Failed to prepare download/session directory: ${fsErr?.message || fsErr}`;
      console.warn('[aria2c]', this.lastError);
    }

    const maxConn = Math.min(16, Math.max(1, Number(settings.maxConnectionsPerServer) || 16));
    const splitSegs = Math.min(32, Math.max(1, Number(settings.splitSegments) || 16));
    const activeTrackers = getActiveTrackers();

    const args = [
      '--enable-rpc=true',
      '--rpc-listen-all=false',
      `--rpc-listen-port=${this.rpcPort}`,
      `--rpc-secret=${this.rpcSecret}`,
      '--disable-ipv6=true',
      `--stop-with-process=${process.pid}`,
      '--continue=true',
      `--max-connection-per-server=${maxConn}`,
      `--split=${splitSegs}`,
      '--min-split-size=1M',
      `--dir=${settings.downloadDir}`,
      `--save-session=${sessionFile}`,
      `--input-file=${sessionFile}`,
      '--save-session-interval=15',
      '--allow-overwrite=true',
      '--auto-file-renaming=false',
      '--seed-time=0',
      '--enable-dht=true',
      '--bt-enable-lpd=true',
      '--enable-peer-exchange=true',
      '--follow-torrent=true',
      '--bt-save-metadata=false',
      '--bt-remove-unselected-file=true',
      '--check-certificate=false',
      ...(activeTrackers.length > 0
        ? [`--bt-tracker=${activeTrackers.join(',')}`]
        : []),
      '--console-log-level=warn',
    ];

    try {
      const spawnCmd = isNodeShim ? process.execPath : binaryPath;
      const spawnArgs = isNodeShim ? [binaryPath, ...args] : args;
      const spawnEnv = isNodeShim
        ? { ...process.env, ELECTRON_RUN_AS_NODE: '1' }
        : { ...process.env };

      this.child = spawn(spawnCmd, spawnArgs, {
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
        env: spawnEnv,
      });

      this.child.stdout?.on('data', (chunk: Buffer) => {
        const msg = chunk.toString().trim();
        if (msg) {
          console.log(`[aria2c] ${msg}`);
        }
      });

      this.child.stderr?.on('data', (chunk: Buffer) => {
        const msg = chunk.toString().trim();
        if (msg) {
          this.lastError = msg.split(/\r?\n/)[0];
          console.warn(`[aria2c:err] ${msg}`);
        }
      });

      this.child.on('exit', (code, signal) => {
        if (code && code !== 0) {
          this.lastError =
            this.lastError || `aria2c exited with code ${code}${signal ? ` (${signal})` : ''}`;
        }
        console.log(`[aria2c] Sidecar exited (code=${code}, signal=${signal})`);
        this.child = null;
      });

      this.child.on('error', (err) => {
        this.lastError = err.message;
        console.warn('[aria2c] Sidecar spawn warning:', err.message);
        this.child = null;
      });

      const ready = await this.waitForRpcReady(5000);
      if (!ready && !this.lastError) {
        this.lastError = `Timed out waiting for aria2c RPC on port ${this.rpcPort} (binary: ${binaryPath})`;
      }
    } catch (err: any) {
      this.lastError = err?.message || String(err);
      console.warn('[aria2c] Could not spawn sidecar process:', err);
    }
  }

  public async stop(): Promise<void> {
    if (!this.child) return;

    return new Promise((resolve) => {
      const proc = this.child!;
      const killTimer = setTimeout(() => {
        try {
          proc.kill('SIGKILL');
        } catch {
          // ignore
        }
        this.child = null;
        resolve();
      }, 1500);

      proc.once('exit', () => {
        clearTimeout(killTimer);
        this.child = null;
        resolve();
      });

      try {
        proc.kill('SIGTERM');
      } catch {
        clearTimeout(killTimer);
        this.child = null;
        resolve();
      }
    });
  }
}

export const aria2Sidecar = new Aria2Sidecar();
