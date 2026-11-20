import type {
  MediaRelease,
  MediaSearchItem,
  MediaType,
  ReleaseQuality,
} from '../../../src/types/ipc';
import { FAST_PUBLIC_TRACKERS } from '../aria2/aria2Sidecar';

const KNOWN_GROUPS = ['YIFY', 'YTS', 'RARBG', 'PSA', 'GalaxyRG', 'EVO', 'NTb', 'FLUX', 'CMRG', 'AMZN', 'MeGusta', 'QxR'];

export function buildMagnetWithTrackers(infoHash: string, releaseTitle: string): string {
  const dn = encodeURIComponent(releaseTitle);
  const tr = FAST_PUBLIC_TRACKERS.map((t) => `&tr=${encodeURIComponent(t)}`).join('');
  return `magnet:?xt=urn:btih:${infoHash}&dn=${dn}${tr}`;
}

function parseSizeToBytes(sizeStr: string): number {
  const match = sizeStr.match(/([\d.]+)\s*(GB|MB|KB)/i);
  if (!match) return 0;
  const val = parseFloat(match[1]);
  const unit = match[2].toUpperCase();
  if (unit === 'GB') return Math.round(val * 1024 * 1024 * 1024);
  if (unit === 'MB') return Math.round(val * 1024 * 1024);
  if (unit === 'KB') return Math.round(val * 1024);
  return 0;
}

function detectQuality(text: string): ReleaseQuality {
  if (/2160p|4k|uhd/i.test(text)) return '2160p';
  if (/1080p/i.test(text)) return '1080p';
  if (/720p/i.test(text)) return '720p';
  if (/480p/i.test(text)) return '480p';
  return '1080p';
}

function detectSource(text: string): string {
  if (/bluray|blu-ray|bdrip|brrip/i.test(text)) return 'BluRay';
  if (/web-dl|webdl/i.test(text)) return 'WEB-DL';
  if (/webrip/i.test(text)) return 'WEBRip';
  if (/hdrip/i.test(text)) return 'HDRip';
  return 'WEB-DL';
}

function detectReleaseGroup(text: string): string {
  for (const grp of KNOWN_GROUPS) {
    if (new RegExp(`\\b${grp}\\b`, 'i').test(text)) {
      return grp.toUpperCase() === 'YTS' ? 'YIFY' : grp;
    }
  }
  const dashMatch = text.match(/-([A-Za-z0-9]+)(?:\[.*\])?(?:\.[a-z]{3})?$/);
  return dashMatch ? dashMatch[1] : 'RARBG';
}

export class TorrentioProvider {
  private readonly cinemetaBase = 'https://v3-cinemeta.strem.io/catalog';
  private readonly torrentioBase = 'https://torrentio.strem.fun/stream';

  private async searchCatalog(query: string, type: 'movie' | 'series'): Promise<any[]> {
    const url = `${this.cinemetaBase}/${type}/top/search=${encodeURIComponent(query)}.json`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { 'User-Agent': 'Kinetix-Desktop/1.0' },
      });
      if (!res.ok) return [];
      const data = (await res.json()) as any;
      return Array.isArray(data?.metas) ? data.metas.slice(0, 4) : [];
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  private async fetchStreamsForImdb(
    imdbId: string,
    type: MediaType,
    season = 1,
    episode = 1
  ): Promise<MediaRelease[]> {
    const streamTarget =
      type === 'series' ? `series/${imdbId}:${season}:${episode}` : `movie/${imdbId}`;
    const url = `${this.torrentioBase}/${streamTarget}.json`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { 'User-Agent': 'Kinetix-Desktop/1.0' },
      });
      if (!res.ok) return [];
      const data = (await res.json()) as any;
      const rawStreams = Array.isArray(data?.streams) ? data.streams : [];

      // Filter out non-Latin/Cyrillic multi-dub remuxes and parse all qualities
      const parsed: MediaRelease[] = rawStreams
        .filter((s: any) => s.infoHash && !/[А-Яа-яЁё]/.test(String(s.title || '')))
        .map((s: any, idx: number): MediaRelease => {
          const lines = String(s.title || '').split('\n');
          const releaseTitle = (lines[0] || `Release.${imdbId}`).trim();
          const metaLine = lines.slice(1).join(' ');

          const seedMatch = metaLine.match(/👤\s*(\d+)/);
          const sizeMatch = metaLine.match(/💾\s*([\d.]+\s*(?:GB|MB))/i);
          const trackerMatch = metaLine.match(/⚙️\s*([^\s\n]+)/);

          const sizeFormatted = sizeMatch ? sizeMatch[1] : '2.1 GB';
          const seeds = seedMatch ? parseInt(seedMatch[1], 10) : 45;
          const quality = detectQuality(`${s.name || ''} ${releaseTitle}`);
          const source = detectSource(releaseTitle);
          const tracker = trackerMatch ? trackerMatch[1] : 'Torrentio';
          const releaseGroup = tracker === 'YTS' ? 'YIFY' : detectReleaseGroup(releaseTitle);

          return {
            id: `torrentio-${imdbId}-${s.infoHash}-${idx}`,
            title: releaseTitle,
            quality,
            source,
            releaseGroup,
            sizeBytes: parseSizeToBytes(sizeFormatted),
            sizeFormatted,
            seeds,
            peers: Math.max(5, Math.round(seeds * 0.35)),
            magnetUri: buildMagnetWithTrackers(s.infoHash, releaseTitle),
            provider: tracker === 'YTS' ? 'YTS' : 'Torrentio',
            tracker,
            imdbId,
          };
        });

      // Pick balanced releases across 2160p, 1080p, and 720p sorted by highest seeders
      const byQuality = (q: ReleaseQuality, limit: number) =>
        parsed
          .filter((r) => r.quality === q)
          .sort((a, b) => b.seeds - a.seeds)
          .slice(0, limit);

      return [
        ...byQuality('2160p', 3),
        ...byQuality('1080p', 6),
        ...byQuality('720p', 4),
      ];
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  public async fetchEpisodeStreams(
    imdbId: string,
    season: number,
    episode: number
  ): Promise<MediaRelease[]> {
    return this.fetchStreamsForImdb(imdbId, 'series', season, episode);
  }

  public async search(query: string): Promise<MediaSearchItem[]> {
    const [movies, series] = await Promise.all([
      this.searchCatalog(query, 'movie'),
      this.searchCatalog(query, 'series'),
    ]);

    const metas = [
      ...movies.map((m) => ({ ...m, mediaType: 'movie' as MediaType })),
      ...series.map((s) => ({ ...s, mediaType: 'series' as MediaType })),
    ].slice(0, 6);

    const results = await Promise.all(
      metas.map(async (meta): Promise<MediaSearchItem> => {
        const imdbId = meta.imdb_id || meta.id;
        const releases = await this.fetchStreamsForImdb(imdbId, meta.mediaType);
        const yearNum = parseInt(String(meta.releaseInfo || meta.year || '2024'), 10) || 2024;

        return {
          id: `cinemeta-${imdbId}`,
          imdbId,
          title: meta.name || 'Untitled',
          year: yearNum,
          type: meta.mediaType,
          rating: parseFloat(meta.imdbRating) || 8.0,
          posterUrl: meta.poster || '',
          synopsis: meta.description || 'Multi-source torrent catalog stream via Cinemeta & Torrentio.',
          genres: Array.isArray(meta.genres) ? meta.genres : ['Sci-Fi', 'Thriller'],
          releases,
        };
      })
    );

    return results.filter((item) => item.releases.length > 0);
  }
}
