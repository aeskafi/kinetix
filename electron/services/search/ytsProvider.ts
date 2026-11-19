import type { MediaRelease, MediaSearchItem, ReleaseQuality } from '../../../src/types/ipc';

const PUBLIC_TRACKERS = [
  'udp://open.demonii.com:1337/announce',
  'udp://tracker.openbittorrent.com:80',
  'udp://tracker.coppersurfer.tk:6969',
  'udp://glotorrents.pw:6969/announce',
  'udp://tracker.opentrackr.org:1337/announce',
  'udp://torrent.gresille.org:80/announce',
  'udp://p4p.arenabg.com:1337',
  'udp://tracker.leechers-paradise.org:6969',
];

function buildMagnet(infoHash: string, title: string): string {
  const dn = encodeURIComponent(title);
  const tr = PUBLIC_TRACKERS.map((t) => `&tr=${encodeURIComponent(t)}`).join('');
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
  private readonly endpoint = 'https://yts.mx/api/v2/list_movies.json';

  public async search(query: string): Promise<MediaSearchItem[]> {
    const url = `${this.endpoint}?query_term=${encodeURIComponent(query)}&limit=15&sort_by=seeds`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);

    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { 'User-Agent': 'Kinetix-Desktop/1.0' },
      });
      if (!res.ok) return [];

      const json = (await res.json()) as any;
      const movies = json?.data?.movies;
      if (!Array.isArray(movies)) return [];

      return movies.map((m: any): MediaSearchItem => {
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
            tracker: 'YTS.mx Official',
            imdbId: m.imdb_code,
          };
        });

        return {
          id: `yts-movie-${m.id}`,
          imdbId: m.imdb_code || `tt00${m.id}`,
          title: m.title_english || m.title,
          year: Number(m.year) || 2024,
          type: 'movie',
          rating: Number(m.rating) || 7.5,
          posterUrl: m.medium_cover_image || m.large_cover_image || '',
          synopsis: m.summary || m.synopsis || 'High-definition YTS release.',
          genres: Array.isArray(m.genres) ? m.genres : ['Drama'],
          releases,
        };
      });
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }
}
