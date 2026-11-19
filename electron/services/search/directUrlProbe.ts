import path from 'node:path';
import type { DirectProbeResult } from '../../../src/types/ipc';

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return 'Unknown Size';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / Math.pow(1024, i)).toFixed(i >= 2 ? 2 : 0)} ${units[i]}`;
}

export class DirectUrlProbe {
  public isDirectOrMagnetInput(input: string): boolean {
    const trimmed = input.trim();
    return (
      trimmed.startsWith('magnet:?') ||
      trimmed.startsWith('http://') ||
      trimmed.startsWith('https://') ||
      trimmed.endsWith('.torrent')
    );
  }

  public async probe(rawUrl: string): Promise<DirectProbeResult> {
    const url = rawUrl.trim();

    if (url.startsWith('magnet:?')) {
      const dnMatch = url.match(/[?&]dn=([^&]+)/i);
      const filename = dnMatch
        ? decodeURIComponent(dnMatch[1].replace(/\+/g, ' '))
        : 'Magnet.Torrent.Download';
      return {
        url,
        filename,
        sizeBytes: 0,
        sizeFormatted: 'BitTorrent Metadata',
        contentType: 'application/x-bittorrent-magnet',
        acceptRanges: true,
        isMagnet: true,
        isTorrent: true,
      };
    }

    const isTorrentFile = url.toLowerCase().endsWith('.torrent');
    let fallbackName = 'media-download.mp4';
    try {
      const parsed = new URL(url);
      const base = path.posix.basename(parsed.pathname);
      if (base && base !== '/') {
        fallbackName = decodeURIComponent(base);
      }
    } catch {
      // ignore invalid url format
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);

    try {
      const res = await fetch(url, {
        method: 'HEAD',
        signal: controller.signal,
        headers: { 'User-Agent': 'Kinetix-IDM-Probe/1.0' },
      });

      const contentLength = Number(res.headers.get('content-length') || 0);
      const contentType = res.headers.get('content-type') || 'application/octet-stream';
      const acceptRangesHeader = res.headers.get('accept-ranges') || '';
      const acceptRanges = acceptRangesHeader.toLowerCase().includes('bytes');

      let filename = fallbackName;
      const disposition = res.headers.get('content-disposition');
      if (disposition) {
        const match = disposition.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
        if (match && match[1]) {
          filename = decodeURIComponent(match[1]);
        }
      }

      return {
        url,
        filename,
        sizeBytes: contentLength,
        sizeFormatted: formatBytes(contentLength),
        contentType,
        acceptRanges,
        isMagnet: false,
        isTorrent: isTorrentFile || contentType.includes('bittorrent'),
      };
    } catch {
      return {
        url,
        filename: fallbackName,
        sizeBytes: 0,
        sizeFormatted: 'Probed at Download',
        contentType: isTorrentFile ? 'application/x-bittorrent' : 'video/mp4',
        acceptRanges: true,
        isMagnet: false,
        isTorrent: isTorrentFile,
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
