import type { MediaRelease, MediaSearchItem } from '../../../src/types/ipc';
import { repositoryService } from '../repository/repositoryService';
import { formatBytes } from './directUrlProbe';

export class IranianWorldProvider {
  /**
   * Translates a Persian script or transliterated query using imported repository bilingual aliases.
   */
  public resolveBilingualQuery(rawQuery: string): {
    translatedQuery: string;
    matchedImdbId?: string;
  } {
    const lower = rawQuery.trim().toLowerCase();
    for (const entry of repositoryService.getBilingualAliases()) {
      if (entry.keywords.some((kw) => lower.includes(kw.toLowerCase()))) {
        return { translatedQuery: entry.englishQuery, matchedImdbId: entry.imdbId };
      }
    }
    return { translatedQuery: rawQuery.trim() };
  }

  /**
   * Searches imported Iranian & World catalog packs plus live Archive provider if enabled.
   */
  public async search(rawQuery: string): Promise<MediaSearchItem[]> {
    const q = rawQuery.trim().toLowerCase();
    const iranianItems = repositoryService.getCatalogItems('iranian');
    const worldItems = repositoryService.getCatalogItems('international');
    const allCurated = [...iranianItems, ...worldItems];

    if (!q) {
      return allCurated;
    }

    if (
      q === 'iranian' ||
      q === 'persian' ||
      q === 'farsi' ||
      q === 'ایرانی' ||
      q === 'فارسی' ||
      q === 'فیلم ایرانی' ||
      q === 'سریال ایرانی'
    ) {
      return iranianItems;
    }

    const { translatedQuery, matchedImdbId } = this.resolveBilingualQuery(rawQuery);
    const lowerTranslated = translatedQuery.toLowerCase();

    const matchedCurated = allCurated.filter(
      (item) =>
        item.imdbId === matchedImdbId ||
        item.title.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(lowerTranslated) ||
        (item.nativeTitle && item.nativeTitle.toLowerCase().includes(q)) ||
        (item.language && item.language.toLowerCase().includes(q)) ||
        item.genres.some((g) => g.toLowerCase().includes(q))
    );

    const archiveResults = await this.searchArchiveOrgVideos(translatedQuery);
    return [...matchedCurated, ...archiveResults];
  }

  public async searchArchiveOrgVideos(query: string): Promise<MediaSearchItem[]> {
    const archiveBase = repositoryService.getProviderUrls('archive')[0];
    if (!archiveBase || !query || query.length < 3) return [];

    const encoded = encodeURIComponent(`title:(${query}) AND mediatype:(movies)`);
    const searchUrl = `${archiveBase}/advancedsearch.php?q=${encoded}&fl[]=identifier,title,year,description&sort[]=downloads+desc&rows=3&page=1&output=json`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);

    try {
      const res = await fetch(searchUrl, {
        signal: controller.signal,
        headers: { 'User-Agent': 'Kinetix-Desktop/1.0' },
      });
      if (!res.ok) return [];
      const data = (await res.json()) as any;
      const docs = Array.isArray(data?.response?.docs) ? data.response.docs : [];

      const items: MediaSearchItem[] = [];

      for (const doc of docs) {
        const identifier = doc.identifier;
        if (!identifier) continue;

        const metaRes = await fetch(`${archiveBase}/metadata/${identifier}`, {
          signal: controller.signal,
        });
        if (!metaRes.ok) continue;
        const metaJson = (await metaRes.json()) as any;
        const files = Array.isArray(metaJson?.files) ? metaJson.files : [];

        const videoFiles = files
          .filter(
            (f: any) =>
              /\.(mp4|mkv)$/i.test(String(f.name || '')) &&
              !String(f.name || '').includes('thumbs') &&
              Number(f.size) > 5 * 1024 * 1024
          )
          .slice(0, 8);

        if (videoFiles.length === 0) continue;

        const releases: MediaRelease[] = videoFiles.map((vf: any, idx: number): MediaRelease => {
          const sizeBytes = Number(vf.size) || 0;
          const fileName = String(vf.name);
          const directUrl = `${archiveBase}/download/${identifier}/${encodeURIComponent(fileName)}`;
          return {
            id: `archive-${identifier}-${idx}`,
            title: fileName,
            quality: /1080p/i.test(fileName) ? '1080p' : '720p',
            source: 'Direct HTTP',
            releaseGroup: 'Archive.org',
            sizeBytes,
            sizeFormatted: formatBytes(sizeBytes),
            seeds: 160,
            peers: 16,
            directUrl,
            provider: 'ArchiveOrg',
            tracker: 'Archive.org Direct HTTPS (16-Split)',
            resumable: true,
          };
        });

        const previewMp4 = releases.find((r) => /\.mp4$/i.test(r.title))?.directUrl;

        items.push({
          id: `archive-item-${identifier}`,
          imdbId: identifier,
          title: String(doc.title || identifier),
          language: 'Multi-Language / Archive',
          region: 'international',
          year: parseInt(String(doc.year || '2020'), 10) || 2020,
          type: videoFiles.length > 1 ? 'series' : 'movie',
          rating: 7.8,
          posterUrl: `${archiveBase}/services/img/${identifier}`,
          previewVideoUrl: previewMp4,
          synopsis:
            typeof doc.description === 'string'
              ? doc.description.replace(/<[^>]+>/g, '').slice(0, 240)
              : 'Direct high-speed HTTP media collection from configured archive provider.',
          genres: ['Direct HTTP', 'Archive.org'],
          releases,
        });
      }

      return items;
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }
}
