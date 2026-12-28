import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { exec } from 'node:child_process';
import { Notification } from 'electron';
import WebSocket from 'ws';
import type {
  AddDownloadPayload,
  DownloadTaskItem,
  PeerInfo,
  SpeedLimitPayload,
  TelemetryBroadcast,
} from '../../../src/types/ipc';
import { appStore } from '../store/appStore';
import { subtitleService } from '../subtitles/subtitleService';
import { aria2Sidecar, getActiveTrackers } from './aria2Sidecar';

interface PendingRpcCall {
  resolve: (val: any) => void;
  reject: (err: Error) => void;
}

function bitfieldToChunks(bitfieldHex: string | undefined, fallbackProgress: number): number[] {
  if (!bitfieldHex || bitfieldHex.length === 0) {
    const filled = Math.round(fallbackProgress);
    return Array.from({ length: 16 }, () => filled);
  }

  const chunks: number[] = [];
  const totalNibbles = bitfieldHex.length;
  for (let i = 0; i < 16; i++) {
    const start = Math.floor((i * totalNibbles) / 16);
    const end = Math.max(start + 1, Math.floor(((i + 1) * totalNibbles) / 16));
    const slice = bitfieldHex.slice(start, end);
    let setBits = 0;
    let totalBits = 0;
    for (const ch of slice) {
      const val = parseInt(ch, 16);
      if (!Number.isNaN(val)) {
        setBits +=
          ((val >> 3) & 1) + ((val >> 2) & 1) + ((val >> 1) & 1) + (val & 1);
        totalBits += 4;
      }
    }
    const pct = totalBits > 0 ? Math.round((setBits / totalBits) * 100) : Math.round(fallbackProgress);
    chunks.push(pct);
  }
  return chunks;
}

export class Aria2Controller {
  private ws: WebSocket | null = null;
  private wsConnected = false;
  private pendingCalls = new Map<string, PendingRpcCall>();
  private telemetryTimer: NodeJS.Timeout | null = null;
  private subscribers = new Set<(data: TelemetryBroadcast) => void>();

  public async initialize(): Promise<void> {
    await aria2Sidecar.start();
    await this.connectWebSocket();
    this.cleanupStalePlaceholderTasks();
    this.startTelemetryLoop();
  }

  /**
   * Removes any old simulated demo task (`kinetix-demo-001`) or 84-byte placeholder files
   * from previous versions so the queue only contains real aria2c downloads.
   */
  private cleanupStalePlaceholderTasks(): void {
    const tasks = appStore.getTasks();
    for (const [gid, task] of Object.entries(tasks)) {
      if (gid.startsWith('kinetix-demo-') || gid.startsWith('kinetix-')) {
        try {
          if (fs.existsSync(task.filePath) && fs.statSync(task.filePath).size < 256) {
            fs.rmSync(task.filePath, { force: true });
          }
        } catch {
          // ignore
        }
        appStore.removeTask(gid);
      }
    }
  }

  private async connectWebSocket(): Promise<void> {
    return new Promise((resolve) => {
      try {
        const ws = new WebSocket(aria2Sidecar.getWsRpcUrl());
        const timeout = setTimeout(() => {
          resolve();
        }, 1500);

        ws.on('open', () => {
          clearTimeout(timeout);
          this.ws = ws;
          this.wsConnected = true;
          resolve();
        });

        ws.on('message', (raw: WebSocket.RawData) => {
          try {
            const msg = JSON.parse(raw.toString());
            if (msg.id && this.pendingCalls.has(msg.id)) {
              const call = this.pendingCalls.get(msg.id)!;
              this.pendingCalls.delete(msg.id);
              if (msg.error) {
                call.reject(new Error(msg.error.message || 'Aria2 RPC error'));
              } else {
                call.resolve(msg.result);
              }
            }
          } catch {
            // ignore malformed message
          }
        });

        ws.on('close', () => {
          this.wsConnected = false;
          this.ws = null;
        });

        ws.on('error', () => {
          clearTimeout(timeout);
          this.wsConnected = false;
          this.ws = null;
          resolve();
        });
      } catch {
        resolve();
      }
    });
  }

  public async callRpc<T = any>(method: string, params: any[] = []): Promise<T | null> {
    try {
      return await this.callRpcStrict<T>(method, params);
    } catch (err: any) {
      console.warn(`[aria2Rpc] ${method} error:`, err?.message || err);
      return null;
    }
  }

  public async callRpcStrict<T = any>(method: string, params: any[] = []): Promise<T> {
    const tokenParam = `token:${aria2Sidecar.getRpcSecret()}`;
    const fullParams = [tokenParam, ...params];
    const id = crypto.randomUUID();

    if (this.ws && this.wsConnected && this.ws.readyState === WebSocket.OPEN) {
      try {
        return await new Promise<T>((resolve, reject) => {
          const timer = setTimeout(() => {
            this.pendingCalls.delete(id);
            reject(new Error(`WS_TIMEOUT:${method}`));
          }, 4000);

          this.pendingCalls.set(id, {
            resolve: (res) => {
              clearTimeout(timer);
              resolve(res as T);
            },
            reject: (err) => {
              clearTimeout(timer);
              reject(err);
            },
          });

          try {
            this.ws!.send(
              JSON.stringify({
                jsonrpc: '2.0',
                id,
                method,
                params: fullParams,
              })
            );
          } catch (sendErr) {
            clearTimeout(timer);
            this.pendingCalls.delete(id);
            reject(sendErr instanceof Error ? sendErr : new Error(String(sendErr)));
          }
        });
      } catch (wsErr: any) {
        // Only fall back to HTTP if the WebSocket transport failed/timed out.
        // Real aria2 RPC errors should propagate immediately.
        const msg = String(wsErr?.message || '');
        if (!msg.startsWith('WS_TIMEOUT:') && !/not open|closed/i.test(msg)) {
          throw wsErr;
        }
      }
    }

    // Direct HTTP JSON-RPC call to local aria2c daemon
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const res = await fetch(aria2Sidecar.getHttpRpcUrl(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          jsonrpc: '2.0',
          id,
          method,
          params: fullParams,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as any;
      if (json?.error) {
        throw new Error(json.error.message || `Aria2 RPC error (${json.error.code})`);
      }
      if (!res.ok) {
        throw new Error(`Aria2 HTTP RPC returned status ${res.status}`);
      }
      return json.result as T;
    } catch (err: any) {
      const detail = aria2Sidecar.getLastError();
      const baseMsg = err?.message || String(err);
      if (/fetch failed|ECONNREFUSED|aborted/i.test(baseMsg)) {
        throw new Error(
          `Could not connect to embedded aria2c RPC engine on port ${aria2Sidecar.getRpcPort()}${
            detail ? ` (${detail})` : ''
          }`
        );
      }
      throw err instanceof Error ? err : new Error(baseMsg);
    } finally {
      clearTimeout(timer);
    }
  }

  public onTelemetry(cb: (data: TelemetryBroadcast) => void): () => void {
    this.subscribers.add(cb);
    return () => {
      this.subscribers.delete(cb);
    };
  }

  private startTelemetryLoop(): void {
    if (this.telemetryTimer) return;
    this.telemetryTimer = setInterval(() => {
      void this.tickTelemetry();
    }, 500);
  }

  private isMetadataPhase(live: any): boolean {
    const firstPath = String(live?.files?.[0]?.path || '');
    if (firstPath.startsWith('[METADATA]')) {
      return true;
    }
    if (live?.bittorrent && !live?.bittorrent?.info) {
      return true;
    }
    return false;
  }

  private resolvePrimaryVideoFile(live: any): string | null {
    const files = Array.isArray(live?.files) ? live.files : [];
    if (files.length === 0) return null;

    const validFiles = files.filter((f: any) => {
      const p = String(f?.path || '');
      return p && !p.startsWith('[METADATA]');
    });

    if (validFiles.length === 0) return null;

    // Prefer the largest video file inside multi-file torrents
    const videoFiles = validFiles.filter((f: any) =>
      /\.(mkv|mp4|avi|mov|webm|m4v|ts)$/i.test(String(f.path))
    );
    const pool = videoFiles.length > 0 ? videoFiles : validFiles;
    pool.sort((a: any, b: any) => (Number(b.length) || 0) - (Number(a.length) || 0));
    return String(pool[0].path);
  }

  private relocateSubtitlesNextToVideo(task: DownloadTaskItem, newVideoPath: string): void {
    if (task.savedSubtitles.length === 0) return;

    const videoDir = path.dirname(newVideoPath);
    const videoExt = path.extname(newVideoPath);
    const videoBase = path.basename(newVideoPath, videoExt || undefined);

    try {
      if (!fs.existsSync(videoDir)) {
        fs.mkdirSync(videoDir, { recursive: true });
      }
      for (const sub of task.savedSubtitles) {
        const expectedSubPath = path.join(videoDir, `${videoBase}.${sub.language}.srt`);
        if (sub.filePath !== expectedSubPath && fs.existsSync(sub.filePath)) {
          fs.copyFileSync(sub.filePath, expectedSubPath);
          if (path.dirname(sub.filePath) !== videoDir) {
            fs.rmSync(sub.filePath, { force: true });
          }
          sub.filePath = expectedSubPath;
        }
      }
    } catch {
      // ignore fs errors during relocation
    }
  }

  private async tickTelemetry(): Promise<void> {
    const [activeRpc, waitingRpc, stoppedRpc] = await Promise.all([
      this.callRpc<any[]>('aria2.tellActive'),
      this.callRpc<any[]>('aria2.tellWaiting', [0, 100]),
      this.callRpc<any[]>('aria2.tellStopped', [0, 100]),
    ]);

    const rpcConnected = activeRpc !== null || waitingRpc !== null || stoppedRpc !== null;

    const rpcItems = [
      ...(Array.isArray(activeRpc) ? activeRpc : []),
      ...(Array.isArray(waitingRpc) ? waitingRpc : []),
      ...(Array.isArray(stoppedRpc) ? stoppedRpc : []),
    ];

    const rpcMap = new Map<string, any>();
    for (const item of rpcItems) {
      if (item && item.gid) {
        rpcMap.set(item.gid, item);
      }
    }

    const tasks = Object.values(appStore.getTasks());
    let anyChanged = false;
    let anyJustCompleted = false;

    for (const task of tasks) {
      let live = rpcMap.get(task.gid);

      if (!live && rpcConnected) {
        live = await this.callRpc<any>('aria2.tellStatus', [task.gid]);
      }

      if (!live) continue;

      // 1. Handle Magnet [METADATA] -> Actual 2GB+ Video Download GID transition (`followedBy`)
      if (Array.isArray(live.followedBy) && live.followedBy.length > 0) {
        const childGid = String(live.followedBy[0]);
        if (childGid && childGid !== task.gid) {
          const oldGid = task.gid;
          appStore.removeTask(oldGid);
          task.gid = childGid;
          appStore.upsertTask(task);
          anyChanged = true;
          live =
            rpcMap.get(childGid) ||
            (await this.callRpc<any>('aria2.tellStatus', [childGid])) ||
            live;
        }
      }

      const inMetadataPhase = this.isMetadataPhase(live);

      if (inMetadataPhase) {
        // Still resolving Magnet DHT/Tracker metadata (~80KB info dictionary).
        // Keep the task active and preserve the expected movie size until followedBy starts.
        task.status = live.status === 'paused' ? 'paused' : 'active';
        task.downloadSpeed = Number(live.downloadSpeed) || 0;
        task.uploadSpeed = Number(live.uploadSpeed) || 0;
        task.connections = Number(live.connections) || 0;
        task.numSeeders = Number(live.numSeeders) || 0;
        task.speedHistory = [...task.speedHistory.slice(-29), task.downloadSpeed];
        continue;
      }

      // 2. Real Payload Download Telemetry
      const total = Number(live.totalLength) || task.totalLength;
      const completed = Number(live.completedLength) || 0;
      const dlSpeed = Number(live.downloadSpeed) || 0;
      const ulSpeed = Number(live.uploadSpeed) || 0;
      const prevStatus = task.status;

      if (total > 0) {
        task.totalLength = total;
      }
      task.completedLength = completed;
      task.progress =
        task.totalLength > 0
          ? Math.min(100, Number(((completed / task.totalLength) * 100).toFixed(1)))
          : 0;
      task.downloadSpeed = dlSpeed;
      task.uploadSpeed = ulSpeed;
      task.status = live.status || task.status;
      task.connections = Number(live.connections) || 0;
      task.numSeeders = Number(live.numSeeders) || 0;
      task.bitfield = live.bitfield || task.bitfield;
      task.chunks = bitfieldToChunks(live.bitfield, task.progress);
      task.etaSeconds =
        dlSpeed > 0 && task.totalLength > completed
          ? Math.round((task.totalLength - completed) / dlSpeed)
          : 0;
      task.speedHistory = [...task.speedHistory.slice(-29), dlSpeed];

      if (live.errorMessage) {
        task.errorMessage = live.errorMessage;
      }

      // Resolve real video file path from torrent file list
      const resolvedVideoPath = this.resolvePrimaryVideoFile(live);
      if (resolvedVideoPath && resolvedVideoPath !== task.filePath) {
        task.filePath = resolvedVideoPath;
        task.fileName = path.basename(resolvedVideoPath);
        this.relocateSubtitlesNextToVideo(task, resolvedVideoPath);
        anyChanged = true;
      }

      // Query live BitTorrent peers if active torrent
      if (task.type === 'TORRENT' && task.status === 'active') {
        const rawPeers = await this.callRpc<any[]>('aria2.getPeers', [task.gid]);
        if (Array.isArray(rawPeers) && rawPeers.length > 0) {
          task.peers = rawPeers.slice(0, 15).map((p: any): PeerInfo => ({
            ip: p.ip || '0.0.0.0',
            port: Number(p.port) || 6881,
            client: p.peerId ? decodeURIComponent(escape(p.peerId)).slice(0, 16) : 'BitTorrent Peer',
            downloadSpeed: Number(p.downloadSpeed) || 0,
            uploadSpeed: Number(p.uploadSpeed) || 0,
            progress: p.bitfield ? 100 : 0,
            seeder: p.seeder === 'true' || p.seeder === true,
          }));
        }
      }

      if (prevStatus !== 'complete' && task.status === 'complete' && task.totalLength > 1024 * 1024) {
        anyJustCompleted = true;
        anyChanged = true;
        this.notifyCompletion(task);
      }
    }

    if (anyChanged) {
      appStore.save();
    }
    if (anyJustCompleted) {
      this.checkShutdownOnComplete();
    }

    this.broadcastSnapshot(rpcConnected);
  }

  private broadcastSnapshot(aria2Connected = true): void {
    const broadcast = this.getTelemetrySnapshot(aria2Connected);
    for (const sub of this.subscribers) {
      sub(broadcast);
    }
  }

  private notifyCompletion(task: DownloadTaskItem): void {
    try {
      if (Notification.isSupported()) {
        new Notification({
          title: 'Kinetix — Download Complete',
          body: `${task.fileName} (${task.subtitleStatus})`,
        }).show();
      }
    } catch {
      // ignore in headless mode
    }
  }

  private checkShutdownOnComplete(): void {
    const settings = appStore.getSettings();
    if (!settings.shutdownOnComplete) return;

    const tasks = Object.values(appStore.getTasks());
    const hasRunning = tasks.some((t) => t.status === 'active' || t.status === 'waiting');
    if (!hasRunning && tasks.length > 0) {
      if (process.platform === 'linux') {
        exec('systemctl suspend || true');
      } else if (process.platform === 'darwin') {
        exec('pmset sleepnow || true');
      } else if (process.platform === 'win32') {
        exec('rundll32.exe powrprof.dll,SetSuspendState 0,1,0');
      }
    }
  }

  public getTelemetrySnapshot(aria2Connected = true): TelemetryBroadcast {
    const tasks = Object.values(appStore.getTasks()).sort((a, b) => b.addedAt - a.addedAt);
    let globalDownloadSpeed = 0;
    let globalUploadSpeed = 0;
    let activeCount = 0;
    let waitingCount = 0;
    let stoppedCount = 0;

    for (const t of tasks) {
      if (t.status === 'active') {
        activeCount++;
        globalDownloadSpeed += t.downloadSpeed;
        globalUploadSpeed += t.uploadSpeed;
      } else if (t.status === 'waiting' || t.status === 'paused') {
        waitingCount++;
      } else {
        stoppedCount++;
      }
    }

    return {
      tasks,
      globalDownloadSpeed,
      globalUploadSpeed,
      activeCount,
      waitingCount,
      stoppedCount,
      aria2Connected,
    };
  }

  public async addDownload(payload: AddDownloadPayload): Promise<DownloadTaskItem> {
    const input = (payload.urlOrMagnet || '').trim();
    if (!input) {
      throw new Error('Download URL or Magnet link is empty.');
    }

    // Automatically recover/restart the embedded aria2c sidecar if it exited or wasn't ready
    await aria2Sidecar.ensureRunning();
    if (!this.wsConnected) {
      void this.connectWebSocket();
    }

    const settings = appStore.getSettings();
    const targetDir = appStore.ensureWritableDownloadDir(payload.targetDir || settings.downloadDir);

    const isMagnet = input.startsWith('magnet:?');
    const isTorrentUrl = /^https?:\/\/.+\.torrent(\?.*)?$/i.test(input) || input.includes('/torrent/download/');
    const isLocalTorrent = !input.startsWith('http') && !isMagnet && input.toLowerCase().endsWith('.torrent');
    const isTorrent = isMagnet || isTorrentUrl || isLocalTorrent;

    const rawTitle = (
      payload.fileName ||
      payload.releaseTitle ||
      this.extractNameFromUrlOrMagnet(input)
    )
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, '.')
      .trim();

    const fileName = /\.(mkv|mp4|webm|avi|mov|m4v|zip|tar\.gz|iso|img|mp3|flac)$/i.test(rawTitle)
      ? rawTitle
      : `${rawTitle.replace(/\s+/g, '.')}.mkv`;

    const filePath = path.join(targetDir, fileName);

    let rpcGid: string | null = null;
    const activeTrackers = getActiveTrackers();
    const btTrackerCsv = activeTrackers.join(',');

    if (isLocalTorrent && fs.existsSync(input)) {
      const torrentBase64 = fs.readFileSync(input).toString('base64');
      rpcGid = await this.callRpcStrict<string>('aria2.addTorrent', [
        torrentBase64,
        [],
        {
          dir: targetDir,
          ...(btTrackerCsv ? { 'bt-tracker': btTrackerCsv } : {}),
          'seed-time': '0',
        },
      ]);
    } else if (isTorrentUrl) {
      // Download the .torrent file bytes in main process and submit via aria2.addTorrent
      // so aria2c downloads the actual 2GB+ video rather than saving an 80KB .torrent file!
      try {
        const res = await fetch(input, {
          headers: { 'User-Agent': 'Kinetix-Desktop/1.0' },
        });
        if (res.ok) {
          const buf = Buffer.from(await res.arrayBuffer());
          rpcGid = await this.callRpcStrict<string>('aria2.addTorrent', [
            buf.toString('base64'),
            [],
            {
              dir: targetDir,
              ...(btTrackerCsv ? { 'bt-tracker': btTrackerCsv } : {}),
              'seed-time': '0',
            },
          ]);
        }
      } catch {
        // Fallback to addUri below
      }
    }

    if (!rpcGid) {
      const maxConn = Math.min(16, Math.max(1, Number(settings.maxConnectionsPerServer) || 16));
      const splitSegs = Math.min(32, Math.max(1, Number(settings.splitSegments) || 16));
      const options: Record<string, string> = {
        dir: targetDir,
        'max-connection-per-server': String(maxConn),
        split: String(splitSegs),
      };

      if (isTorrent) {
        // Do NOT set `out` on Magnet/Torrent downloads: let BitTorrent metadata determine the real video filename
        options['follow-torrent'] = 'true';
        options['bt-save-metadata'] = 'false';
        if (btTrackerCsv) {
          options['bt-tracker'] = btTrackerCsv;
        }
        options['seed-time'] = '0';
      } else {
        options.out = fileName;
      }

      rpcGid = await this.callRpcStrict<string>('aria2.addUri', [[input], options]);
    }

    if (!rpcGid) {
      const detail = aria2Sidecar.getLastError();
      throw new Error(
        `Could not connect to embedded aria2c RPC engine on port ${aria2Sidecar.getRpcPort()}${
          detail ? ` (${detail})` : ''
        }`
      );
    }

    const gid = rpcGid;
    const autoSubs = payload.autoSubtitles ?? settings.autoDownloadSubtitles;
    const subLangs =
      payload.subtitleLanguages && payload.subtitleLanguages.length > 0
        ? payload.subtitleLanguages
        : settings.preferredSubtitleLanguages;

    const totalLength =
      payload.totalSizeHint && payload.totalSizeHint > 0 ? payload.totalSizeHint : 0;

    const newTask: DownloadTaskItem = {
      gid,
      fileName,
      filePath,
      targetDir,
      type: isTorrent ? 'TORRENT' : 'HTTP',
      status: 'active',
      totalLength,
      completedLength: 0,
      progress: 0,
      downloadSpeed: 0,
      uploadSpeed: 0,
      etaSeconds: 0,
      connections: 0,
      numSeeders: 0,
      bitfield: '',
      chunks: Array.from({ length: 16 }, () => 0),
      speedHistory: [0],
      peers: [],
      trackers: isTorrent
        ? activeTrackers.slice(0, 5).map((url) => ({
            url,
            status: 'working',
            seeders: 0,
            peers: 0,
          }))
        : [],
      imdbId: payload.imdbId,
      releaseTitle: payload.releaseTitle || rawTitle,
      autoSubtitles: autoSubs,
      subtitleLanguages: subLangs,
      subtitleStatus: autoSubs ? 'Subtitles: Searching & Syncing...' : 'Subtitles: Disabled',
      savedSubtitles: [],
      addedAt: Date.now(),
      sourceUrl: input,
    };

    appStore.upsertTask(newTask);

    // Trigger Auto-Subtitle side-by-side fetch & UTF-8 save
    if (autoSubs && subLangs.length > 0) {
      void subtitleService
        .autoDownloadForVideo({
          imdbId: newTask.imdbId,
          releaseTitle: newTask.releaseTitle || newTask.fileName,
          videoFilePath: newTask.filePath,
          languages: subLangs,
        })
        .then(({ saved, badge }) => {
          const current = appStore.getTask(newTask.gid) || newTask;
          current.savedSubtitles = saved;
          current.subtitleStatus = badge;
          if (current.filePath !== newTask.filePath) {
            this.relocateSubtitlesNextToVideo(current, current.filePath);
          }
          appStore.upsertTask(current);
        })
        .catch(() => {
          const current = appStore.getTask(newTask.gid);
          if (current) {
            current.subtitleStatus = 'Subtitles: Manual Retry Available';
            appStore.upsertTask(current);
          }
        });
    }

    return newTask;
  }

  private extractNameFromUrlOrMagnet(input: string): string {
    if (input.startsWith('magnet:?')) {
      const dn = input.match(/[?&]dn=([^&]+)/i);
      if (dn && dn[1]) {
        return decodeURIComponent(dn[1].replace(/\+/g, '.'));
      }
      return `Magnet.Release.${Date.now()}`;
    }
    try {
      const u = new URL(input);
      const base = path.posix.basename(u.pathname);
      if (base && base !== '/') return decodeURIComponent(base);
    } catch {
      // ignore
    }
    return `Direct.Media.${Date.now()}.mp4`;
  }

  public async pauseDownload(gid: string): Promise<boolean> {
    await this.callRpc('aria2.forcePause', [gid]);
    const task = appStore.getTask(gid);
    if (task) {
      task.status = 'paused';
      task.downloadSpeed = 0;
      task.uploadSpeed = 0;
      appStore.upsertTask(task);
    }
    this.broadcastSnapshot(this.wsConnected);
    return true;
  }

  public async resumeDownload(gid: string): Promise<boolean> {
    const res = await this.callRpc('aria2.unpause', [gid]);
    const task = appStore.getTask(gid);
    if (task && task.status !== 'complete') {
      if (!res && task.sourceUrl) {
        // Task GID may no longer exist in aria2 after restart — re-enqueue from sourceUrl
        try {
          const newGid = await this.callRpcStrict<string>(
            'aria2.addUri',
            [[task.sourceUrl], { dir: task.targetDir, out: task.fileName }]
          );
          if (newGid) {
            appStore.removeTask(gid);
            task.gid = newGid;
            task.status = 'active';
            task.errorMessage = undefined;
            appStore.upsertTask(task);
            this.broadcastSnapshot(true);
            return true;
          }
        } catch {
          // Fall through to mark status
        }
      }
      task.status = 'active';
      appStore.upsertTask(task);
    }
    this.broadcastSnapshot(this.wsConnected);
    return true;
  }

  public async pauseAll(): Promise<boolean> {
    await this.callRpc('aria2.forcePauseAll');
    for (const task of Object.values(appStore.getTasks())) {
      if (task.status === 'active' || task.status === 'waiting') {
        task.status = 'paused';
        task.downloadSpeed = 0;
        task.uploadSpeed = 0;
      }
    }
    appStore.save();
    this.broadcastSnapshot(this.wsConnected);
    return true;
  }

  public async resumeAll(): Promise<boolean> {
    await this.callRpc('aria2.unpauseAll');
    for (const task of Object.values(appStore.getTasks())) {
      if (task.status === 'paused' || task.status === 'waiting') {
        task.status = 'active';
      }
    }
    appStore.save();
    this.broadcastSnapshot(this.wsConnected);
    return true;
  }

  public async removeDownload(gid: string, deleteFiles = false): Promise<boolean> {
    await this.callRpc('aria2.forceRemove', [gid]);
    await this.callRpc('aria2.removeDownloadResult', [gid]);
    const task = appStore.getTask(gid);
    if (task && deleteFiles) {
      try {
        if (fs.existsSync(task.filePath)) {
          fs.rmSync(task.filePath, { force: true });
        }
        if (fs.existsSync(`${task.filePath}.aria2`)) {
          fs.rmSync(`${task.filePath}.aria2`, { force: true });
        }
        for (const sub of task.savedSubtitles) {
          if (fs.existsSync(sub.filePath)) {
            fs.rmSync(sub.filePath, { force: true });
          }
        }
      } catch {
        // ignore fs delete errors
      }
    }
    appStore.removeTask(gid);
    this.broadcastSnapshot(this.wsConnected);
    return true;
  }

  public async clearCompleted(): Promise<boolean> {
    await this.callRpc('aria2.purgeDownloadResult');
    for (const [gid, task] of Object.entries(appStore.getTasks())) {
      if (task.status === 'complete' || task.status === 'removed') {
        appStore.removeTask(gid);
      }
    }
    this.broadcastSnapshot(this.wsConnected);
    return true;
  }

  public async setSpeedLimit(payload: SpeedLimitPayload): Promise<boolean> {
    const limitStr = payload.globalLimitKbps > 0 ? `${payload.globalLimitKbps}K` : '0';
    await this.callRpc('aria2.changeGlobalOption', [
      { 'max-overall-download-limit': limitStr },
    ]);

    if (payload.gid && payload.taskLimitKbps !== undefined) {
      const taskLimitStr = payload.taskLimitKbps > 0 ? `${payload.taskLimitKbps}K` : '0';
      await this.callRpc('aria2.changeOption', [
        payload.gid,
        { 'max-download-limit': taskLimitStr },
      ]);
    }

    appStore.updateSettings({
      globalSpeedLimitKbps: payload.globalLimitKbps,
      speedLimiterEnabled: payload.globalLimitKbps > 0,
    });
    return true;
  }

  public async shutdown(): Promise<void> {
    if (this.telemetryTimer) {
      clearInterval(this.telemetryTimer);
      this.telemetryTimer = null;
    }
    await this.callRpc('aria2.saveSession');
    await this.callRpc('aria2.forceShutdown');
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    await aria2Sidecar.stop();
  }
}

export const aria2Controller = new Aria2Controller();
