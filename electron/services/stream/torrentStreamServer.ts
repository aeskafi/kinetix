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

interface Aria2FileEntry {
  index?: string;
  path?: string;
  length?: string;
  completedLength?: string;
}

interface StreamSession {
  streamId: string;
  gid: string;
  dir: string;
  title: string;
  filePath: string | null;
  fileName: string;
  fileIndex: number;
  fileOffset: number;
  fileLength: number;
  pieceLength: number;
  numPieces: number;
  bitfield: string;
  totalLength: number;
  completedLength: number;
  downloadSpeed: number;
  numSeeders: number;
  optionsApplied: boolean;
  isComplete: boolean;
  state: TorrentStreamStatus['state'];
  error?: string;
}

const VIDEO_EXTS = new Set(['.mp4', '.mkv', '.webm', '.mov', '.m4v', '.avi']);
const MIN_CONTIGUOUS_HEAD_BYTES = 2 * 1024 * 1024; // 2 MB contiguous head before auto-starting player
const PIECE_WAIT_POLL_MS = 350;
const PIECE_WAIT_TIMEOUT_MS = 90_000;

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

function isPieceComplete(bitfieldHex: string, pieceIndex: number): boolean {
  if (!bitfieldHex || pieceIndex < 0) return false;
  const charIdx = Math.floor(pieceIndex / 4);
  if (charIdx >= bitfieldHex.length) return false;
  const nibble = parseInt(bitfieldHex[charIdx], 16);
  if (Number.isNaN(nibble)) return false;
  const bitOffset = 3 - (pieceIndex % 4);
  return ((nibble >> bitOffset) & 1) === 1;
}

function selectLargestVideoFile(files: Aria2FileEntry[]): {
  filePath: string;
  fileIndex: number;
  fileOffset: number;
  fileLength: number;
} | null {
  let runningOffset = 0;
  let best: {
    filePath: string;
    fileIndex: number;
    fileOffset: number;
    fileLength: number;
  } | null = null;

  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const len = parseInt(f.length || '0', 10) || 0;
    const p = f.path || '';
    const ext = path.extname(p).toLowerCase();
    const idx = parseInt(f.index || String(i + 1), 10) || i + 1;

    if (p && VIDEO_EXTS.has(ext) && len > (best?.fileLength ?? -1)) {
      best = {
        filePath: p,
        fileIndex: idx,
        fileOffset: runningOffset,
        fileLength: len,
      };
    }
    runningOffset += len;
  }

  return best;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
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
      'bt-prioritize-piece': 'head=32M,tail=16M',
      'file-allocation': 'none',
      'seed-time': '0',
      'enable-dht': 'true',
      'bt-enable-lpd': 'true',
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
      fileIndex: 1,
      fileOffset: 0,
      fileLength: 0,
      pieceLength: 0,
      numPieces: 0,
      bitfield: '',
      totalLength: 0,
      completedLength: 0,
      downloadSpeed: 0,
      numSeeders: 0,
      optionsApplied: false,
      isComplete: false,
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

  private isByteRangeReady(session: StreamSession, fileStart: number, fileEnd: number): boolean {
    if (session.isComplete) return true;
    if (!session.pieceLength || !session.bitfield) return false;
    const firstPiece = Math.floor((session.fileOffset + fileStart) / session.pieceLength);
    const lastPiece = Math.floor((session.fileOffset + fileEnd) / session.pieceLength);
    for (let p = firstPiece; p <= lastPiece; p++) {
      if (!isPieceComplete(session.bitfield, p)) return false;
    }
    return true;
  }

  private getContiguousHeadBytes(session: StreamSession): number {
    if (session.isComplete) return session.fileLength;
    if (!session.pieceLength || !session.bitfield || session.fileLength <= 0) return 0;

    const firstPiece = Math.floor(session.fileOffset / session.pieceLength);
    const lastPiece = Math.floor(
      (session.fileOffset + Math.max(0, session.fileLength - 1)) / session.pieceLength
    );
    let contiguousEnd = 0;

    for (let p = firstPiece; p <= lastPiece; p++) {
      if (!isPieceComplete(session.bitfield, p)) break;
      const pieceEndInTorrent = (p + 1) * session.pieceLength;
      contiguousEnd = Math.min(session.fileLength, pieceEndInTorrent - session.fileOffset);
      if (contiguousEnd >= MIN_CONTIGUOUS_HEAD_BYTES) break;
    }
    return Math.max(0, contiguousEnd);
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
        'pieceLength',
        'numPieces',
        'bitfield',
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
      session.optionsApplied = false;
      return this.refreshSession(session);
    }

    session.totalLength = parseInt(status.totalLength || '0', 10) || 0;
    session.completedLength = parseInt(status.completedLength || '0', 10) || 0;
    session.downloadSpeed = parseInt(status.downloadSpeed || '0', 10) || 0;
    session.numSeeders = parseInt(status.numSeeders || '0', 10) || 0;
    session.pieceLength = parseInt(status.pieceLength || '0', 10) || 0;
    session.numPieces = parseInt(status.numPieces || '0', 10) || 0;
    session.bitfield = typeof status.bitfield === 'string' ? status.bitfield : '';
    session.isComplete = status.status === 'complete';

    if (status.status === 'error') {
      session.state = 'error';
      session.error = status.errorMessage || 'Torrent download failed';
      return;
    }

    const files: Aria2FileEntry[] = Array.isArray(status.files) ? status.files : [];
    const selected = selectLargestVideoFile(files);
    if (selected) {
      session.filePath = selected.filePath;
      session.fileName = path.basename(selected.filePath);
      session.fileIndex = selected.fileIndex;
      session.fileOffset = selected.fileOffset;
      session.fileLength = selected.fileLength;

      // Focus aria2c bandwidth on ONLY the selected video file and prioritize head/tail pieces
      if (!session.optionsApplied && files.length > 0) {
        session.optionsApplied = true;
        const changeOpts: Record<string, string> = {
          'bt-prioritize-piece': 'head=32M,tail=16M',
        };
        if (files.length > 1) {
          changeOpts['select-file'] = String(selected.fileIndex);
        }
        void aria2Controller.callRpc('aria2.changeOption', [session.gid, changeOpts]);
      }
    }

    const exists = session.filePath ? fs.existsSync(session.filePath) : false;
    const headReadyBytes = this.getContiguousHeadBytes(session);
    const neededHead =
      session.fileLength > 0
        ? Math.min(MIN_CONTIGUOUS_HEAD_BYTES, session.fileLength)
        : MIN_CONTIGUOUS_HEAD_BYTES;

    if (exists && (session.isComplete || headReadyBytes >= neededHead)) {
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
    const effectiveTotal = session.fileLength || session.totalLength;
    const progress =
      effectiveTotal > 0
        ? Math.min(100, Number(((session.completedLength / effectiveTotal) * 100).toFixed(1)))
        : 0;

    return {
      streamId: session.streamId,
      ready: session.state === 'ready',
      state: session.state,
      fileName: session.fileName,
      totalLength: effectiveTotal,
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

  private async waitForMetadata(
    session: StreamSession,
    streamId: string,
    isClosed: () => boolean
  ): Promise<boolean> {
    const deadline = Date.now() + 45_000;
    while (this.sessions.has(streamId) && !isClosed() && Date.now() < deadline) {
      await this.refreshSession(session);
      if (session.state === 'error') return false;
      if (session.filePath && session.fileLength > 0 && fs.existsSync(session.filePath)) {
        return true;
      }
      await sleep(PIECE_WAIT_POLL_MS);
    }
    return Boolean(session.filePath && session.fileLength > 0 && fs.existsSync(session.filePath));
  }

  private async waitForPieceAtOffset(
    session: StreamSession,
    streamId: string,
    filePos: number,
    isClosed: () => boolean
  ): Promise<boolean> {
    const deadline = Date.now() + PIECE_WAIT_TIMEOUT_MS;
    while (this.sessions.has(streamId) && !isClosed() && Date.now() < deadline) {
      if (this.isByteRangeReady(session, filePos, filePos)) {
        return true;
      }
      await sleep(PIECE_WAIT_POLL_MS);
      await this.refreshSession(session);
      if (session.state === 'error') return false;
    }
    return this.isByteRangeReady(session, filePos, filePos);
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

    let clientClosed = false;
    req.on('close', () => {
      clientClosed = true;
    });
    res.on('close', () => {
      clientClosed = true;
    });

    const hasMeta = await this.waitForMetadata(session, streamId, () => clientClosed);
    if (clientClosed) return;
    if (!hasMeta || !session.filePath) {
      res.writeHead(session.state === 'error' ? 502 : 504);
      res.end(session.error || 'Timed out waiting for torrent metadata');
      return;
    }

    const totalSize = session.fileLength;
    const contentType = getContentType(session.filePath);
    const rangeHeader = req.headers.range;

    let start = 0;
    let end = Math.max(0, totalSize - 1);
    let isPartial = false;

    if (rangeHeader) {
      const m = rangeHeader.match(/bytes=(\d*)-(\d*)/);
      if (m) {
        if (m[1] === '' && m[2] !== '') {
          // Suffix range: bytes=-500
          const suffixLen = parseInt(m[2], 10) || 0;
          start = Math.max(0, totalSize - suffixLen);
          end = Math.max(0, totalSize - 1);
        } else {
          start = m[1] ? parseInt(m[1], 10) : 0;
          end = m[2] ? Math.min(parseInt(m[2], 10), Math.max(0, totalSize - 1)) : Math.max(0, totalSize - 1);
        }
        isPartial = true;
      }
    }

    if (start >= totalSize || start > end) {
      res.writeHead(416, {
        'Content-Range': `bytes */${totalSize}`,
      });
      res.end();
      return;
    }

    const contentLength = end - start + 1;
    const headers: http.OutgoingHttpHeaders = {
      'Accept-Ranges': 'bytes',
      'Content-Length': String(contentLength),
      'Content-Type': contentType,
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    };
    if (isPartial) {
      headers['Content-Range'] = `bytes ${start}-${end}/${totalSize}`;
    }

    // Respond immediately to HEAD probes with real metadata length so VLC/mpv can seek cleanly
    if (req.method === 'HEAD') {
      res.writeHead(isPartial ? 206 : 200, headers);
      res.end();
      return;
    }

    // Ensure the VERY first requested byte is actually downloaded before sending headers
    const firstReady = await this.waitForPieceAtOffset(session, streamId, start, () => clientClosed);
    if (clientClosed) return;
    if (!firstReady) {
      res.writeHead(session.state === 'error' ? 502 : 504);
      res.end(session.error || 'Timed out waiting for requested video piece');
      return;
    }

    res.writeHead(isPartial ? 206 : 200, headers);

    // Piece-aware streaming loop: NEVER read un-downloaded sparse-file zeros!
    let fd: number | null = null;
    try {
      fd = fs.openSync(session.filePath, 'r');
      let pos = start;
      const maxReadChunk = 512 * 1024; // 512 KB chunks for smooth backpressure

      while (pos <= end && this.sessions.has(streamId) && !clientClosed) {
        if (!this.isByteRangeReady(session, pos, pos)) {
          const pieceReady = await this.waitForPieceAtOffset(
            session,
            streamId,
            pos,
            () => clientClosed
          );
          if (!pieceReady || clientClosed) break;
        }

        // Determine the contiguous end of the current downloaded piece
        let pieceEndInFile = end;
        if (!session.isComplete && session.pieceLength > 0) {
          const currentPiece = Math.floor((session.fileOffset + pos) / session.pieceLength);
          pieceEndInFile = Math.min(
            end,
            (currentPiece + 1) * session.pieceLength - session.fileOffset - 1
          );
        }

        const chunkEnd = Math.min(pieceEndInFile, pos + maxReadChunk - 1);
        const bytesToRead = chunkEnd - pos + 1;
        if (bytesToRead <= 0) break;

        const buf = Buffer.allocUnsafe(bytesToRead);
        const bytesRead = fs.readSync(fd, buf, 0, bytesToRead, pos);
        if (bytesRead <= 0) break;

        const slice = bytesRead === bytesToRead ? buf : buf.subarray(0, bytesRead);
        const canContinue = res.write(slice);
        pos += bytesRead;

        if (!canContinue) {
          await new Promise<void>((resolve) => {
            const onDone = () => {
              res.removeListener('drain', onDone);
              res.removeListener('close', onDone);
              resolve();
            };
            res.once('drain', onDone);
            res.once('close', onDone);
          });
        }
      }
    } catch {
      // client disconnect or torrent removed mid-stream
    } finally {
      if (fd !== null) {
        try {
          fs.closeSync(fd);
        } catch {
          // ignore
        }
      }
      if (!res.writableEnded) {
        res.end();
      }
    }
  }
}

export const torrentStreamServer = new TorrentStreamServer();
