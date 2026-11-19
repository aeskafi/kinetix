import type { MediaRelease, MediaSearchItem, ReleaseQuality } from '../../../src/types/ipc';
import { formatBytes } from './directUrlProbe';

function inferQuality(title: string): ReleaseQuality {
  if (/2160p|4k/i.test(title)) return '2160p';
  if (/1080p/i.test(title)) return '1080p';
  if (/720p/i.test(title)) return '720p';
  return '1080p';
}

export class ProwlarrProvider {
  public async search(
    query: string,
    prowlarrUrl: string,
    prowlarrApiKey: string
  ): Promise<MediaSearchItem[]> {
    if (!prowlarrUrl || !prowlarrApiKey) return [];

    const baseUrl = prowlarrUrl.replace(/\/+$/, '');
    const url = `${baseUrl}/api/v1/search?query=${encodeURIComponent(query)}&type=search`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);

    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          'X-Api-Key': prowlarrApiKey,
          Accept: 'application/json',
        },
      });
      if (!res.ok) return [];
      const items = (await res.json()) as any[];
      if (!Array.isArray(items) || items.length === 0) return [];

      const releases: MediaRelease[] = items.slice(0, 15).map((item, idx): MediaRelease => {
        const title = item.title || `Prowlarr.Release.${idx}`;
        const sizeBytes = Number(item.size) || 0;
        return {
          id: `prowlarr-${item.guid || idx}`,
          title,
          quality: inferQuality(title),
          source: /bluray/i.test(title) ? 'BluRay' : 'WEB-DL',
          releaseGroup: item.indexer || 'Prowlarr',
          sizeBytes,
          sizeFormatted: formatBytes(sizeBytes),
          seeds: Number(item.seeders) || 10,
          peers: Number(item.leechers) || 5,
          magnetUri: item.magnetUrl || (item.downloadUrl?.startsWith('magnet:') ? item.downloadUrl : undefined),
          torrentUrl: item.downloadUrl,
          provider: 'Prowlarr',
          tracker: item.indexer || 'Custom Torznab',
          imdbId: item.imdbId ? `tt${String(item.imdbId).replace(/^tt/, '')}` : undefined,
        };
      });

      return [
        {
          id: `prowlarr-group-${query}`,
          imdbId: releases[0]?.imdbId || 'tt0000000',
          title: `${query} (Prowlarr Indexers)`,
          year: new Date().getFullYear(),
          type: 'movie',
          rating: 8.2,
          posterUrl: '',
          synopsis: `Aggregated custom indexer results from Prowlarr (${releases.length} releases).`,
          genres: ['Indexer'],
          releases,
        },
      ];
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }
}
