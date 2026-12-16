import type { MediaRelease, ReleaseQuality } from '../../../src/types/ipc';
import { FAST_PUBLIC_TRACKERS } from '../aria2/aria2Sidecar';
import { formatBytes } from './directUrlProbe';

function detectQuality(text: string): ReleaseQuality {
  if (/2160p|4k|uhd/i.test(text)) return '2160p';
  if (/1080p/i.test(text)) return '1080p';
  if (/720p/i.test(text)) return '720p';
  if (/480p/i.test(text)) return '480p';
  return '720p';
}

function appendFastTrackers(magnetUrl: string): string {
  if (!magnetUrl) return magnetUrl;
  const extra = FAST_PUBLIC_TRACKERS.slice(0, 12)
    .map((t) => `&tr=${encodeURIComponent(t)}`)
    .join('');
  return `${magnetUrl}${extra}`;
}

export class EztvProvider {
  private readonly baseUrl = 'https://eztvx.to/api/get-torrents';

  public async fetchByImdb(
    imdbId: string,
    season?: number,
    episode?: number
  ): Promise<MediaRelease[]> {
    const numericId = imdbId.replace(/^tt/i, '');
    if (!/^\d+$/.test(numericId)) return [];

    const url = `${this.baseUrl}?imdb_id=${numericId}&limit=40`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);

    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { 'User-Agent': 'Kinetix-Desktop/1.0' },
      });
      if (!res.ok) return [];
      const data = (await res.json()) as any;
      const torrents = Array.isArray(data?.torrents) ? data.torrents : [];

      const filtered = torrents.filter((t: any) => {
        if (!t.magnet_url) return false;
        if (season !== undefined && Number(t.season) !== season) return false;
        if (episode !== undefined && Number(t.episode) !== episode) return false;
        return true;
      });

      return filtered
        .sort((a: any, b: any) => (Number(b.seeds) || 0) - (Number(a.seeds) || 0))
        .slice(0, 10)
        .map((t: any, idx: number): MediaRelease => {
          const title = String(t.title || t.filename || `EZTV.${imdbId}`);
          const sizeBytes = Number(t.size_bytes) || 0;
          const quality = detectQuality(title);
          return {
            id: `eztv-${imdbId}-${t.id || idx}`,
            title,
            quality,
            source: /web-dl|webdl/i.test(title)
              ? 'WEB-DL'
              : /bluray/i.test(title)
              ? 'BluRay'
              : 'WEBRip',
            releaseGroup: 'EZTV',
            sizeBytes,
            sizeFormatted: formatBytes(sizeBytes),
            seeds: Number(t.seeds) || 0,
            peers: Number(t.peers) || 0,
            magnetUri: appendFastTrackers(String(t.magnet_url)),
            torrentUrl: t.torrent_url || undefined,
            provider: 'EZTV',
            tracker: 'EZTV Official',
            imdbId,
          };
        });
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }
}
