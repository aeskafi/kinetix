import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type {
  TorrentStreamStartResult,
  TorrentStreamStatus,
} from '../../../src/types/ipc';
import { aria2Controller } from '../aria2/aria2RpcClient';
import { getActiveTrackers } from '../aria2/aria2Sidecar';

interface StreamSession {
  streamId: string;
  gid: string;
  dir: string;
  title: string;
  filePath: string | null;
  fileName: string;
  totalLength: number;
  completedLength: number;
  downloadSpeed: number;
  numSeeders: number;
  state: TorrentStreamStatus['state'];
  error?: string;
}

const VIDEO_EXTS = new Set(['.mp4', '.mkv', '.webm', '.mov', '.m4v', '.avi']);
const MIN_READY_BYTES = 512 * 1024; // 512 KB initial buffer before launching playback

function getContentType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.mp4':
    case '.m4v':
      return 'video/mp4';
    case '.mkv':
      return 'video/x-matroska';
    case '.webm':
      return 'video/webm';
    case '.mov':
      return 'video/quicktime';
    case '.avi':
      return 'video/x-msvideo';
    default:
      return 'application/octet-stream';
  }
}

function findLargestVideoFile(files: Array<{ path?: string; length?: string }>): string | null {
  let bestPath: string | null = null;
  let bestSize = -1;
  for (const f of files) {
    const p = f.path;
    if (!p) continue;
    const ext = path.extname(p).toLowerCase();
    const len = parseInt(f.length || '0', 10) || 0;
    if (VIDEO_EXTS.has(ext) && len > bestSize) {
      bestPath = p;
      bestSize = len;
    }
  }
  return bestPath;
}

export class TorrentStreamServer {
  private server: http.Server | null = null;
  private port = 0;
  private sessions = new Map<string, StreamSession>();
  private readonly baseTempDir = path.join(os.tmpdir(), 'kinetix-streams');

  private async ensureServer(): Promise<number> {
    if (this.server && this.port > 0) {
      return this.port;
    }
    return new Promise<number>((resolve, reject) => {
      const server = http.createServer((req, res) => {
        void this.handleRequest(req, res);
      });
      server.on('error', reject);
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          this.server = server;
          this.port = addr.port;
          resolve(this.port);
        } else {
          reject(new Error('Failed to bind local torrent streaming server'));
        }
      });
    });
  }

  private getStreamUrl(streamId: string): string {
    return `http://127.0.0.1:${this.port}/stream/${streamId}`;
  }

  public async startStream(
    magnetOrUrl: string,
    title?: string
  ): Promise<TorrentStreamStartResult> {
    const port = await this.ensureServer();
    const streamId = crypto.randomBytes(6).toString('hex');
    const dir = path.join(this.baseTempDir, streamId);
    fs.mkdirSync(dir, { recursive: true });

    const trackers = getActiveTrackers();
    const options: Record<string, string> = {
      dir,
      'follow-torrent': 'true',
      'bt-save-metadata': 'false',
      'bt-prioritize-piece': 'head=20M,tail=20M',
      'file-allocation': 'none',
      'seed-time': '0',
      'max-connection-per-server': '16',
    };
    if (trackers.length > 0) {
      options['bt-tracker'] = trackers.join(',');
    }

    const gid = await aria2Controller.callRpcStrict<string>('aria2.addUri', [
      [magnetOrUrl],
      options,
    ]);

    const session: StreamSession = {
      streamId,
      gid,
      dir,
      title: title || 'P2P Stream',
      filePath: null,
      fileName: title || 'Fetching metadata...',
      totalLength: 0,
      completedLength: 0,
      downloadSpeed: 0,
      numSeeders: 0,
      state: 'metadata',
    };
    this.sessions.set(streamId, session);

    return {
      streamId,
      gid,
      url: `http://127.0.0.1:${port}/stream/${streamId}`,
      title: session.title,
    };
  }

  private async refreshSession(session: StreamSession): Promise<void> {
    const status = await aria2Controller.callRpc<any>('aria2.tellStatus', [
      session.gid,
      [
        'gid',
        'status',
        'totalLength',
        'completedLength',
        'downloadSpeed',
        'numSeeders',
        'files',
        'followedBy',
        'errorMessage',
      ],
    ]);

    if (!status) {
      return;
    }

    // Follow magnet metadata GID to the actual BitTorrent download GID
    if (Array.isArray(status.followedBy) && status.followedBy.length > 0) {
      session.gid = status.followedBy[0];
      return this.refreshSession(session);
    }

    session.totalLength = parseInt(status.totalLength || '0', 10) || 0;
    session.completedLength = parseInt(status.completedLength || '0', 10) || 0;
    session.downloadSpeed = parseInt(status.downloadSpeed || '0', 10) || 0;
    session.numSeeders = parseInt(status.numSeeders || '0', 10) || 0;

    if (status.status === 'error') {
      session.state = 'error';
      session.error = status.errorMessage || 'Torrent download failed';
      return;
    }

    const files = Array.isArray(status.files) ? status.files : [];
    const videoPath = findLargestVideoFile(files);
    if (videoPath) {
      session.filePath = videoPath;
      session.fileName = path.basename(videoPath);
    }

    const exists = session.filePath ? fs.existsSync(session.filePath) : false;
    const minNeeded =
      session.totalLength > 0
        ? Math.min(MIN_READY_BYTES, session.totalLength)
        : MIN_READY_BYTES;

    if (exists && (session.completedLength >= minNeeded || status.status === 'complete')) {
      session.state = 'ready';
    } else if (session.filePath) {
      session.state = 'buffering';
    } else {
      session.state = 'metadata';
    }
  }

  public async getStreamStatus(streamId: string): Promise<TorrentStreamStatus> {
    const session = this.sessions.get(streamId);
    if (!session) {
      return {
        streamId,
        ready: false,
        state: 'error',
        fileName: '',
        totalLength: 0,
        completedLength: 0,
        progress: 0,
        downloadSpeed: 0,
        numSeeders: 0,
        url: '',
        error: 'Stream session not found',
      };
    }

    await this.refreshSession(session);
    const progress =
      session.totalLength > 0
        ? Math.min(100, Number(((session.completedLength / session.totalLength) * 100).toFixed(1)))
        : 0;

    return {
      streamId: session.streamId,
      ready: session.state === 'ready',
      state: session.state,
      fileName: session.fileName,
      totalLength: session.totalLength,
      completedLength: session.completedLength,
      progress,
      downloadSpeed: session.downloadSpeed,
      numSeeders: session.numSeeders,
      url: this.getStreamUrl(session.streamId),
      error: session.error,
    };
  }

  public async stopStream(streamId: string): Promise<boolean> {
    const session = this.sessions.get(streamId);
    if (!session) return false;
    this.sessions.delete(streamId);

    try {
      await aria2Controller.callRpc('aria2.forceRemove', [session.gid]);
    } catch {
      // ignore
    }
    try {
      fs.rmSync(session.dir, { recursive: true, force: true });
    } catch {
      // ignore
    }
    return true;
  }

  public stopAll(): void {
    for (const streamId of Array.from(this.sessions.keys())) {
      void this.stopStream(streamId);
    }
    if (this.server) {
      try {
        this.server.close();
      } catch {
        // ignore
      }
      this.server = null;
      this.port = 0;
    }
  }

  private async handleRequest(
    req: http.IncomingMessage,
    res: http.ServerResponse
  ): Promise<void> {
    const urlPath = (req.url || '').split('?')[0];
    const match = urlPath.match(/^\/stream\/([a-f0-9]+)$/i);
    if (!match) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }

    const streamId = match[1];
    const session = this.sessions.get(streamId);
    if (!session) {
      res.writeHead(404);
      res.end('Stream not found');
      return;
    }

    // Wait briefly (up to 20s) if the player connects while metadata/head buffer is arriving
    const deadline = Date.now() + 20_000;
    while (this.sessions.has(streamId) && Date.now() < deadline) {
      await this.refreshSession(session);
      if (session.state === 'ready' && session.filePath && fs.existsSync(session.filePath)) {
        break;
      }
      if (session.state === 'error') {
        res.writeHead(502);
        res.end(session.error || 'Stream error');
        return;
      }
      await new Promise((r) => setTimeout(r, 400));
    }

    if (!session.filePath || !fs.existsSync(session.filePath)) {
      res.writeHead(504);
      res.end('Timed out waiting for torrent metadata');
      return;
    }

    const stat = fs.statSync(session.filePath);
    const totalSize = session.totalLength > 0 ? Math.max(session.totalLength, stat.size) : stat.size;
    const contentType = getContentType(session.filePath);
    const rangeHeader = req.headers.range;

    if (rangeHeader) {
      const m = rangeHeader.match(/bytes=(\d*)-(\d*)/);
      const start = m && m[1] ? parseInt(m[1], 10) : 0;
      const requestedEnd = m && m[2] ? parseInt(m[2], 10) : Math.max(totalSize - 1, 0);
      const maxAvailableEnd = Math.max(stat.size - 1, 0);
      const end = Math.min(requestedEnd, maxAvailableEnd);

      if (start > end || start >= stat.size) {
        res.writeHead(416, {
          'Content-Range': `bytes */${totalSize}`,
        });
        res.end();
        return;
      }

      const chunkSize = end - start + 1;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${totalSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': String(chunkSize),
        'Content-Type': contentType,
        'Cache-Control': 'no-cache',
      });

      if (req.method === 'HEAD') {
        res.end();
        return;
      }

      const readStream = fs.createReadStream(session.filePath, { start, end });
      req.on('close', () => readStream.destroy());
      readStream.on('error', () => {
        if (!res.headersSent) res.writeHead(500);
        res.end();
      });
      readStream.pipe(res);
      return;
    }

    res.writeHead(200, {
      'Accept-Ranges': 'bytes',
      'Content-Length': String(stat.size),
      'Content-Type': contentType,
      'Cache-Control': 'no-cache',
    });

    if (req.method === 'HEAD') {
      res.end();
      return;
    }

    const readStream = fs.createReadStream(session.filePath);
    req.on('close', () => readStream.destroy());
    readStream.on('error', () => {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
    readStream.pipe(res);
  }
}

export const torrentStreamServer = new TorrentStreamServer();
