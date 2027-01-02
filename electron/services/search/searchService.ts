import type {
  DirectProbeResult,
  DiscoverCategory,
  MediaPreviewInfo,
  MediaRelease,
  MediaSearchItem,
  MediaTrailerItem,
  MediaType,
} from '../../../src/types/ipc';
import { appStore } from '../store/appStore';
import { repositoryService } from '../repository/repositoryService';
import { YtsProvider } from './ytsProvider';
import { TorrentioProvider } from './torrentioProvider';
import { EztvProvider } from './eztvProvider';
import { DirectUrlProbe, formatBytes } from './directUrlProbe';
import { ProwlarrProvider } from './prowlarrProvider';
import { IranianWorldProvider } from './iranianWorldProvider';
import { OpenSourceMediaProvider } from './openSourceProvider';

const QUALITY_ORDER: Record<string, number> = {
  '2160p': 4,
  '1080p': 3,
  '720p': 2,
  '480p': 1,
  Unknown: 0,
};

interface CacheEntry<T> {
  data: T;
  fetchedAt: number;
}

export class SearchService {
  private yts = new YtsProvider();
  private torrentio = new TorrentioProvider();
  private eztv = new EztvProvider();
  private directProbe = new DirectUrlProbe();
  private prowlarr = new ProwlarrProvider();
  private iranianWorld = new IranianWorldProvider();
  private openSource = new OpenSourceMediaProvider();

  private discoverCache = new Map<string, CacheEntry<MediaSearchItem[]>>();
  private readonly CACHE_TTL_MS = 10 * 60 * 1000;

  constructor() {
    // Automatically clear discover cache whenever the user imports/updates repositories
    repositoryService.onChanged(() => {
      this.discoverCache.clear();
    });
  }

  public clearCache(): void {
    this.discoverCache.clear();
  }

  private sortReleases(releases: MediaRelease[]): MediaRelease[] {
    return [...releases].sort((a, b) => {
      const qDiff = (QUALITY_ORDER[b.quality] || 0) - (QUALITY_ORDER[a.quality] || 0);
      if (qDiff !== 0) return qDiff;
      return b.seeds - a.seeds;
    });
  }

  private mergeItems(lists: MediaSearchItem[][]): MediaSearchItem[] {
    const mergedMap = new Map<string, MediaSearchItem>();
    for (const list of lists) {
      for (const item of list) {
        const key = item.imdbId || item.title.toLowerCase();
        const existing = mergedMap.get(key);
        if (existing) {
          const seenTitles = new Set(existing.releases.map((r) => r.title));
          for (const rel of item.releases) {
            if (!seenTitles.has(rel.title)) {
              existing.releases.push(rel);
              seenTitles.add(rel.title);
            }
          }
          existing.releases = this.sortReleases(existing.releases);
          if (existing.releases.length > 0) {
            existing.needsReleaseFetch = false;
          }
          if (!existing.posterUrl && item.posterUrl) existing.posterUrl = item.posterUrl;
          if (!existing.backdropUrl && item.backdropUrl) existing.backdropUrl = item.backdropUrl;
          if (!existing.trailerYoutubeId && item.trailerYoutubeId)
            existing.trailerYoutubeId = item.trailerYoutubeId;
          if (!existing.previewVideoUrl && item.previewVideoUrl)
            existing.previewVideoUrl = item.previewVideoUrl;
          if (!existing.nativeTitle && item.nativeTitle) existing.nativeTitle = item.nativeTitle;
          if (!existing.runtime && item.runtime) existing.runtime = item.runtime;
          if (!existing.director && item.director) existing.director = item.director;
          if (!existing.license && item.license) existing.license = item.license;
        } else {
          mergedMap.set(key, {
            ...item,
            trailerYoutubeId:
              item.trailerYoutubeId || repositoryService.getTrailerId(item.imdbId),
            releases: this.sortReleases(item.releases),
          });
        }
      }
    }
    return Array.from(mergedMap.values());
  }

  public async probeUrl(url: string): Promise<DirectProbeResult> {
    return this.directProbe.probe(url);
  }

  /**
   * Fetches live famous movies, TV series, Iranian hits, World cinema & Open-Source repositories
   * strictly from user-imported repositories & configured providers (zero hardcoded torrent links).
   */
  public async getDiscoverFeed(
    category: DiscoverCategory = 'trending',
    forceRefresh = false,
    page = 1
  ): Promise<MediaSearchItem[]> {
    const safePage = Math.max(1, Math.floor(page));
    const cacheKey = `${category}:p${safePage}`;
    const cached = this.discoverCache.get(cacheKey);
    if (!forceRefresh && cached && Date.now() - cached.fetchedAt < this.CACHE_TTL_MS) {
      return cached.data;
    }

    const isFirstPage = safePage === 1;
    const globalItems = isFirstPage ? repositoryService.getCatalogItems('global') : [];
    const iranianItems = isFirstPage ? repositoryService.getCatalogItems('iranian') : [];
    const worldItems = isFirstPage ? repositoryService.getCatalogItems('international') : [];
    const ossItems = isFirstPage ? repositoryService.getCatalogItems('opensource') : [];

    let result: MediaSearchItem[] = [];

    if (category === 'opensource') {
      const liveOss = isFirstPage
        ? await this.openSource.fetchLiveOpenSourceVideos(undefined, 12)
        : [];
      result = this.mergeItems([ossItems, liveOss]);
    } else if (category === 'iranian') {
      result = this.mergeItems([iranianItems]);
    } else if (category === 'international') {
      result = this.mergeItems([worldItems, iranianItems]);
    } else if (category === 'movies') {
      const [ytsPopular, ytsTopRated, cinemetaMovies] = await Promise.all([
        this.yts.fetchPopularMovies('download_count', 20, safePage),
        this.yts.fetchPopularMovies('rating', 12, safePage),
        this.torrentio.fetchPopularCatalog('movie', 'top', 20, safePage),
      ]);
      const curatedMovies = globalItems.filter((m) => m.type === 'movie');
      result = this.mergeItems([curatedMovies, ytsPopular, ytsTopRated, cinemetaMovies]);
    } else if (category === 'series') {
      const [cinemetaSeries, cinemetaTopRatedSeries] = await Promise.all([
        this.torrentio.fetchPopularCatalog('series', 'top', 20, safePage),
        this.torrentio.fetchPopularCatalog('series', 'imdbRating', 12, safePage),
      ]);
      const curatedSeries = [
        ...globalItems.filter((m) => m.type === 'series'),
        ...worldItems.filter((m) => m.type === 'series'),
        ...iranianItems.filter((m) => m.type === 'series'),
      ];
      result = this.mergeItems([curatedSeries, cinemetaSeries, cinemetaTopRatedSeries]);
    } else {
      const [ytsPopular, cinemetaMovies, cinemetaSeries, liveOss] = await Promise.all([
        this.yts.fetchPopularMovies('download_count', 16, safePage),
        this.torrentio.fetchPopularCatalog('movie', 'top', 14, safePage),
        this.torrentio.fetchPopularCatalog('series', 'top', 14, safePage),
        isFirstPage ? this.openSource.fetchLiveOpenSourceVideos(undefined, 4) : Promise.resolve([]),
      ]);

      result = this.mergeItems([
        globalItems,
        ytsPopular,
        cinemetaMovies,
        cinemetaSeries,
        iranianItems.slice(0, 5),
        worldItems,
        ossItems.slice(0, 6),
        liveOss,
      ]);
    }

    this.discoverCache.set(cacheKey, { data: result, fetchedAt: Date.now() });
    return result;
  }

  public async fetchMediaReleases(
    imdbId: string,
    type: MediaType,
    title?: string
  ): Promise<MediaRelease[]> {
    if (!imdbId || imdbId === 'direct') return [];

    const tasks: Array<Promise<MediaRelease[]>> = [];
    if (imdbId.startsWith('tt')) {
      tasks.push(this.torrentio.fetchStreamsForImdb(imdbId, type, 1, 1));
      if (type === 'series') {
        tasks.push(this.eztv.fetchByImdb(imdbId, 1, 1));
      } else if (type === 'movie') {
        tasks.push(
          this.yts.search(imdbId).then((items) => items.flatMap((it) => it.releases))
        );
      }
    } else if (title) {
      tasks.push(
        this.openSource.search(title).then((items) => items.flatMap((it) => it.releases))
      );
    }

    const batches = await Promise.all(tasks);
    const seen = new Set<string>();
    const combined: MediaRelease[] = [];
    for (const batch of batches) {
      for (const rel of batch) {
        if (!seen.has(rel.title)) {
          seen.add(rel.title);
          combined.push(rel);
        }
      }
    }

    return this.sortReleases(combined);
  }

  public async getMediaPreview(item: MediaSearchItem): Promise<MediaPreviewInfo> {
    const trailers: MediaTrailerItem[] = [];

    const directPlayableUrl =
      item.previewVideoUrl ||
      item.releases.find(
        (r) => r.directUrl && /\.(mp4|webm|m4v|mov)(\?|$)/i.test(r.directUrl)
      )?.directUrl;

    if (directPlayableUrl) {
      trailers.push({
        title:
          item.region === 'opensource'
            ? 'Full Open Video Stream (Direct Trial)'
            : 'Direct Video Preview',
        directVideoUrl: directPlayableUrl,
        type: 'direct',
      });
    }

    const seenYt = new Set<string>();
    const initialYt =
      item.trailerYoutubeId || repositoryService.getTrailerId(item.imdbId);
    if (initialYt) {
      seenYt.add(initialYt);
      trailers.push({
        title: 'Official Trailer (HD)',
        youtubeId: initialYt,
        type: 'youtube',
      });
    }

    let richMeta = null;
    if (item.imdbId && item.imdbId.startsWith('tt') && item.type !== 'direct') {
      richMeta = await this.torrentio.fetchMetadataWithTrailers(
        item.imdbId,
        item.type === 'series' ? 'series' : 'movie'
      );
      if (richMeta?.trailers) {
        for (const tr of richMeta.trailers) {
          if (tr.youtubeId && !seenYt.has(tr.youtubeId)) {
            seenYt.add(tr.youtubeId);
            trailers.push(tr);
          }
        }
      }
    }

    return {
      imdbId: item.imdbId,
      title: item.title,
      nativeTitle: item.nativeTitle,
      year: item.year || richMeta?.year || 2024,
      rating: item.rating || richMeta?.rating || 8.0,
      runtime: item.runtime || richMeta?.runtime,
      director: item.director || richMeta?.director,
      cast: item.cast && item.cast.length > 0 ? item.cast : richMeta?.cast || [],
      genres: item.genres && item.genres.length > 0 ? item.genres : richMeta?.genres || [],
      synopsis:
        item.synopsis && item.synopsis.length > 35
          ? item.synopsis
          : richMeta?.synopsis || item.synopsis,
      posterUrl: item.posterUrl || richMeta?.posterUrl || '',
      backdropUrl: item.backdropUrl || richMeta?.backdropUrl,
      trailers,
      license: item.license,
      totalSeasons: item.totalSeasons || richMeta?.totalSeasons,
    };
  }

  public async fetchEpisodeReleases(
    imdbId: string,
    season: number,
    episode: number
  ): Promise<MediaRelease[]> {
    const sPad = String(season).padStart(2, '0');
    const ePad = String(episode).padStart(2, '0');
    const archiveBase = repositoryService.getProviderUrls('archive')[0];

    if (imdbId === 'tt3581932' && archiveBase) {
      const archiveId = `paytakht-s0${season}`;
      try {
        const res = await fetch(`${archiveBase}/metadata/${archiveId}`);
        if (res.ok) {
          const json = (await res.json()) as any;
          const files = Array.isArray(json?.files) ? json.files : [];
          const epRegex = new RegExp(`E0?${episode}\\.mp4$`, 'i');
          const matchedFiles = files.filter((f: any) =>
            /\.(mp4|mkv)$/i.test(String(f.name || ''))
          );
          const targetFiles = matchedFiles.filter((f: any) => epRegex.test(String(f.name)));
          const pool = targetFiles.length > 0 ? targetFiles : matchedFiles.slice(0, 6);

          if (pool.length > 0) {
            return pool.map((vf: any, idx: number): MediaRelease => {
              const sizeBytes = Number(vf.size) || 440000000;
              const name = String(vf.name);
              return {
                id: `paytakht-${season}-${episode}-${idx}`,
                title: `Paytakht.S${sPad}E${ePad}.720p.HDTV.Persian-${name}`,
                quality: '720p',
                source: 'Direct HTTP',
                releaseGroup: 'Archive.org',
                sizeBytes,
                sizeFormatted: formatBytes(sizeBytes),
                seeds: 220,
                peers: 16,
                directUrl: `${archiveBase}/download/${archiveId}/${encodeURIComponent(name)}`,
                provider: 'ArchiveOrg',
                tracker: 'Archive.org Direct HTTPS (16-Split)',
                resumable: true,
                imdbId,
              };
            });
          }
        }
      } catch {
        // fallback below
      }
    }

    const [torrentioStreams, eztvStreams] = await Promise.all([
      this.torrentio.fetchEpisodeStreams(imdbId, season, episode),
      this.eztv.fetchByImdb(imdbId, season, episode),
    ]);

    const seen = new Set<string>();
    const combined: MediaRelease[] = [];
    for (const rel of [...torrentioStreams, ...eztvStreams]) {
      if (!seen.has(rel.title)) {
        seen.add(rel.title);
        combined.push(rel);
      }
    }
    return this.sortReleases(combined);
  }

  public async search(rawQuery: string): Promise<MediaSearchItem[]> {
    const query = rawQuery.trim();
    if (!query) {
      return this.getDiscoverFeed('trending');
    }

    // 1. Direct HTTP/HTTPS URL or Magnet/Torrent link always works even with zero imported repos
    if (this.directProbe.isDirectOrMagnetInput(query)) {
      const probed = await this.directProbe.probe(query);
      const isDirectVideo =
        !probed.isTorrent &&
        !probed.isMagnet &&
        (/\.(mp4|webm|m4v|mov)(\?|$)/i.test(probed.url) ||
          probed.contentType.startsWith('video/'));

      const release: MediaRelease = {
        id: `direct-${Date.now()}`,
        title: probed.filename,
        quality: /2160p|4k/i.test(probed.filename)
          ? '2160p'
          : /720p/i.test(probed.filename)
          ? '720p'
          : '1080p',
        source: probed.isMagnet ? 'BitTorrent Magnet' : 'Direct HTTP/S',
        releaseGroup: probed.acceptRanges ? 'Resumable (Accept-Ranges)' : 'Direct Stream',
        sizeBytes: probed.sizeBytes,
        sizeFormatted: probed.sizeFormatted,
        seeds: probed.isMagnet ? 100 : 16,
        peers: 0,
        magnetUri: probed.isMagnet
          ? repositoryService.enrichMagnetWithTrackers(probed.url)
          : undefined,
        torrentUrl: probed.isTorrent && !probed.isMagnet ? probed.url : undefined,
        directUrl: !probed.isTorrent && !probed.isMagnet ? probed.url : undefined,
        provider: 'DirectProbe',
        tracker: probed.contentType,
        resumable: probed.acceptRanges,
      };

      return [
        {
          id: `direct-item-${Date.now()}`,
          imdbId: 'direct',
          title: probed.filename,
          region: 'global',
          language: 'Direct Link',
          year: new Date().getFullYear(),
          type: 'direct',
          rating: 9.9,
          posterUrl: '',
          previewVideoUrl: isDirectVideo ? probed.url : undefined,
          synopsis: `Direct URL / Magnet Probe — Type: ${probed.contentType} • Size: ${probed.sizeFormatted} • Resumable: ${
            probed.acceptRanges ? 'Yes (Multi-Connection Segmented)' : 'Single Stream'
          }`,
          genres: [probed.isMagnet ? 'Magnet URI' : 'Direct HTTP'],
          releases: [release],
        },
      ];
    }

    // 2. Bilingual Persian / International Query Resolution
    const { translatedQuery } = this.iranianWorld.resolveBilingualQuery(query);

    // 3. Query enabled repository providers concurrently
    const settings = appStore.getSettings();
    const [iranianWorldItems, openSourceItems, ytsItems, torrentioItems, prowlarrItems] =
      await Promise.all([
        this.iranianWorld.search(query),
        this.openSource.search(query),
        this.yts.search(translatedQuery),
        this.torrentio.search(translatedQuery),
        this.prowlarr.search(translatedQuery, settings.prowlarrUrl, settings.prowlarrApiKey),
      ]);

    const allImportedCatalog = repositoryService.getCatalogItems();
    const lowerQ = query.toLowerCase();
    const matchedLocal = allImportedCatalog.filter(
      (item) =>
        item.title.toLowerCase().includes(lowerQ) ||
        (item.nativeTitle && item.nativeTitle.toLowerCase().includes(lowerQ)) ||
        item.imdbId.toLowerCase().includes(lowerQ) ||
        item.genres.some((g) => g.toLowerCase().includes(lowerQ))
    );

    return this.mergeItems([
      matchedLocal,
      iranianWorldItems,
      openSourceItems,
      torrentioItems,
      ytsItems,
      prowlarrItems,
    ]);
  }
}

export const searchService = new SearchService();
