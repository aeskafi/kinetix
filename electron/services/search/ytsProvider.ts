import type { MediaRelease, MediaSearchItem, ReleaseQuality } from '../../../src/types/ipc';
import { FAST_PUBLIC_TRACKERS } from '../aria2/aria2Sidecar';

function buildMagnet(infoHash: string, title: string): string {
  const dn = encodeURIComponent(title);
  const tr = FAST_PUBLIC_TRACKERS.map((t) => `&tr=${encodeURIComponent(t)}`).join('');
  return `magnet:?xt=urn:btih:${infoHash}&dn=${dn}${tr}`;
}

function normalizeQuality(q?: string): ReleaseQuality {
  if (!q) return 'Unknown';
  if (q.includes('2160')) return '2160p';
  if (q.includes('1080')) return '1080p';
  if (q.includes('720')) return '720p';
  if (q.includes('480')) return '480p';
  return 'Unknown';
}

function normalizeSource(type?: string): string {
  if (!type) return 'WEBRip';
  const lower = type.toLowerCase();
  if (lower.includes('bluray')) return 'BluRay';
  if (lower.includes('web')) return 'WEB-DL';
  return type.toUpperCase();
}

export class YtsProvider {
  private readonly endpoints = [
    'https://yts.mx/api/v2/list_movies.json',
    'https://yts.lt/api/v2/list_movies.json',
  ];

  private mapMovie(m: any): MediaSearchItem {
    const torrents = Array.isArray(m.torrents) ? m.torrents : [];
    const releases: MediaRelease[] = torrents.map((t: any, idx: number): MediaRelease => {
      const quality = normalizeQuality(t.quality);
      const source = normalizeSource(t.type);
      const releaseTitle = `${m.title_english || m.title}.${m.year}.${quality}.${source}.x264-YIFY`
        .replace(/\s+/g, '.');
      return {
        id: `yts-${m.id}-${t.hash || idx}`,
        title: releaseTitle,
        quality,
        source,
        releaseGroup: 'YIFY',
        sizeBytes: Number(t.size_bytes) || 0,
        sizeFormatted: t.size || '1.5 GB',
        seeds: Number(t.seeds) || 0,
        peers: Number(t.peers) || 0,
        magnetUri: t.hash ? buildMagnet(t.hash, releaseTitle) : undefined,
        torrentUrl: t.url,
        provider: 'YTS',
        tracker: 'YTS Official',
        imdbId: m.imdb_code,
      };
    });

    const runtimeMin = Number(m.runtime) || 0;
    const runtime =
      runtimeMin > 0
        ? `${Math.floor(runtimeMin / 60)}h ${runtimeMin % 60}m`
        : undefined;

    return {
      id: `yts-movie-${m.id}`,
      imdbId: m.imdb_code || `tt00${m.id}`,
      title: m.title_english || m.title,
      language: m.language ? m.language.toUpperCase() : 'English',
      region: 'global',
      year: Number(m.year) || 2024,
      type: 'movie',
      rating: Number(m.rating) || 7.5,
      runtime,
      posterUrl: m.medium_cover_image || m.large_cover_image || '',
      backdropUrl: m.background_image_original || m.background_image || undefined,
      trailerYoutubeId: m.yt_trailer_code || undefined,
      synopsis: m.summary || m.synopsis || m.description_full || 'High-definition YTS release.',
      genres: Array.isArray(m.genres) ? m.genres : ['Drama'],
      releases,
    };
  }

  private async fetchFromMirrors(queryParams: string): Promise<MediaSearchItem[]> {
    for (const endpoint of this.endpoints) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6500);
      try {
        const res = await fetch(`${endpoint}?${queryParams}`, {
          signal: controller.signal,
          headers: { 'User-Agent': 'Kinetix-Desktop/1.0' },
        });
        if (!res.ok) continue;
        const json = (await res.json()) as any;
        const movies = json?.data?.movies;
        if (Array.isArray(movies) && movies.length > 0) {
          return movies.map((m: any) => this.mapMovie(m));
        }
      } catch {
        // try next mirror
      } finally {
        clearTimeout(timer);
      }
    }
    return [];
  }

  public async search(query: string): Promise<MediaSearchItem[]> {
    return this.fetchFromMirrors(
      `query_term=${encodeURIComponent(query)}&limit=18&sort_by=seeds`
    );
  }

  public async fetchPopularMovies(
    sortBy: 'download_count' | 'rating' | 'seeds' | 'year' = 'download_count',
    limit = 16
  ): Promise<MediaSearchItem[]> {
    return this.fetchFromMirrors(
      `limit=${limit}&sort_by=${sortBy}&minimum_rating=7&order_by=desc`
    );
  }
}
