import type { MediaRelease, MediaSearchItem } from '../../../src/types/ipc';
import { repositoryService } from '../repository/repositoryService';
import { formatBytes } from './directUrlProbe';

export class OpenSourceMediaProvider {
  public getCuratedCatalog(): MediaSearchItem[] {
    return repositoryService.getCatalogItems('opensource');
  }

  /**
   * Fetches live Open-Source / Creative Commons / Public Domain video repositories
   * from the configured Archive provider (when imported/enabled in Kinetix Repositories).
   */
  public async fetchLiveOpenSourceVideos(query?: string, rows = 8): Promise<MediaSearchItem[]> {
    const archiveBase = repositoryService.getProviderUrls('archive')[0];
    if (!archiveBase) return [];

    const qExpr =
      query && query.trim().length >= 2
        ? `(${query.trim()}) AND mediatype:(movies) AND (collection:(opensource_movies) OR collection:(feature_films) OR collection:(prelinger) OR collection:(nasa))`
        : `collection:(opensource_movies OR feature_films) AND mediatype:(movies) AND format:(MPEG4)`;

    const searchUrl = `${archiveBase}/advancedsearch.php?q=${encodeURIComponent(
      qExpr
    )}&fl[]=identifier,title,year,description,downloads&sort[]=downloads+desc&rows=${rows}&page=1&output=json`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);

    try {
      const res = await fetch(searchUrl, {
        signal: controller.signal,
        headers: { 'User-Agent': 'Kinetix-Desktop/1.0' },
      });
      if (!res.ok) return [];
      const data = (await res.json()) as any;
      const docs = Array.isArray(data?.response?.docs) ? data.response.docs : [];

      const fetched = await Promise.all(
        docs.slice(0, 6).map(async (doc: any): Promise<MediaSearchItem | null> => {
          const identifier = String(doc.identifier || '');
          if (!identifier) return null;
          try {
            const metaRes = await fetch(`${archiveBase}/metadata/${identifier}`, {
              signal: controller.signal,
            });
            if (!metaRes.ok) return null;
            const metaJson = (await metaRes.json()) as any;
            const files = Array.isArray(metaJson?.files) ? metaJson.files : [];

            const videoFiles = files
              .filter(
                (f: any) =>
                  /\.(mp4|mkv|webm)$/i.test(String(f.name || '')) &&
                  !String(f.name || '').includes('thumbs') &&
                  Number(f.size) > 4 * 1024 * 1024
              )
              .sort((a: any, b: any) => (Number(b.size) || 0) - (Number(a.size) || 0))
              .slice(0, 4);

            if (videoFiles.length === 0) return null;

            const releases: MediaRelease[] = videoFiles.map((vf: any, idx: number): MediaRelease => {
              const sizeBytes = Number(vf.size) || 0;
              const fileName = String(vf.name);
              const directUrl = `${archiveBase}/download/${identifier}/${encodeURIComponent(fileName)}`;
              return {
                id: `oss-archive-${identifier}-${idx}`,
                title: fileName,
                quality: /2160p|4k/i.test(fileName)
                  ? '2160p'
                  : /1080p/i.test(fileName)
                  ? '1080p'
                  : '720p',
                source: 'Direct HTTP',
                releaseGroup: 'Archive.org',
                sizeBytes,
                sizeFormatted: formatBytes(sizeBytes),
                seeds: Math.min(999, Math.max(85, Math.round((Number(doc.downloads) || 5000) / 100))),
                peers: 16,
                directUrl,
                provider: 'ArchiveOrg',
                tracker: 'Archive.org Open CDN (16-Split HTTPS)',
                resumable: true,
              };
            });

            const previewMp4 = releases.find((r) => /\.mp4$/i.test(r.title))?.directUrl;

            return {
              id: `oss-live-${identifier}`,
              imdbId: identifier,
              title: String(doc.title || identifier),
              nativeTitle: 'Open Source / Public Domain Archive',
              language: 'Open Archive',
              region: 'opensource',
              year: parseInt(String(doc.year || '2020'), 10) || 2020,
              type: 'movie',
              rating: 8.0,
              posterUrl: `${archiveBase}/services/img/${identifier}`,
              previewVideoUrl: previewMp4,
              license: 'Open Source / Public Domain (Internet Archive)',
              synopsis:
                typeof doc.description === 'string'
                  ? doc.description.replace(/<[^>]+>/g, '').slice(0, 240)
                  : 'Open-licensed video repository from Internet Archive with 16-split direct HTTPS speed.',
              genres: ['Open Source', 'Archive.org', 'Direct HTTP'],
              releases,
            };
          } catch {
            return null;
          }
        })
      );

      return fetched.filter((x): x is MediaSearchItem => Boolean(x));
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  public async search(rawQuery: string): Promise<MediaSearchItem[]> {
    const curated = this.getCuratedCatalog();
    const q = rawQuery.trim().toLowerCase();
    if (!q) return curated;

    const isOssKeyword = /open\s*source|foss|linux|blender|ubuntu|debian|arch|public domain|creative commons|cc0|archive/i.test(
      q
    );

    const matchedCurated = isOssKeyword
      ? curated.filter(
          (item) =>
            item.title.toLowerCase().includes(q) ||
            item.genres.some((g) => g.toLowerCase().includes(q)) ||
            /open\s*source|foss|creative commons|public domain/i.test(q)
        )
      : curated.filter(
          (item) =>
            item.title.toLowerCase().includes(q) ||
            item.synopsis.toLowerCase().includes(q) ||
            item.genres.some((g) => g.toLowerCase().includes(q))
        );

    const liveItems = isOssKeyword
      ? await this.fetchLiveOpenSourceVideos(
          /open\s*source|foss|public domain|creative commons/i.test(q) ? undefined : rawQuery,
          6
        )
      : [];

    const seen = new Set(matchedCurated.map((i) => i.imdbId));
    return [...matchedCurated, ...liveItems.filter((i) => !seen.has(i.imdbId))];
  }
}
