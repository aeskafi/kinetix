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
import { YtsProvider } from './ytsProvider';
import { TorrentioProvider, buildMagnetWithTrackers } from './torrentioProvider';
import { EztvProvider } from './eztvProvider';
import { DirectUrlProbe, formatBytes } from './directUrlProbe';
import { ProwlarrProvider } from './prowlarrProvider';
import {
  IranianWorldProvider,
  IRANIAN_MEDIA_CATALOG,
  WORLD_MEDIA_CATALOG,
} from './iranianWorldProvider';
import {
  OpenSourceMediaProvider,
  OPEN_SOURCE_MEDIA_CATALOG,
} from './openSourceProvider';

const QUALITY_ORDER: Record<string, number> = {
  '2160p': 4,
  '1080p': 3,
  '720p': 2,
  '480p': 1,
  Unknown: 0,
};

// Verified high-seed famous global movies & prestige TV series with official trailers
const BUILTIN_SHOWCASE_CATALOG: MediaSearchItem[] = [
  {
    id: 'showcase-tt15239678',
    imdbId: 'tt15239678',
    title: 'Dune: Part Two',
    language: 'English',
    region: 'global',
    year: 2024,
    type: 'movie',
    rating: 8.6,
    runtime: '2h 46m',
    director: 'Denis Villeneuve',
    cast: ['Timothée Chalamet', 'Zendaya', 'Rebecca Ferguson', 'Javier Bardem'],
    posterUrl: 'https://images.metahub.space/poster/medium/tt15239678/img',
    backdropUrl: 'https://images.metahub.space/background/medium/tt15239678/img',
    trailerYoutubeId: 'Way9Dexny3w',
    featured: true,
    synopsis:
      'Paul Atreides unites with Chani and the Fremen while on a warpath of revenge against the conspirators who destroyed his family.',
    genres: ['Sci-Fi', 'Adventure', 'Drama'],
    releases: [
      {
        id: 'rel-dune2-1080p-yify',
        title: 'Dune.Part.Two.2024.1080p.WEBRip.x264.AAC5.1-YIFY',
        quality: '1080p',
        source: 'WEBRip',
        releaseGroup: 'YIFY',
        sizeBytes: 2963527434,
        sizeFormatted: '2.76 GB',
        seeds: 1341,
        peers: 320,
        magnetUri: buildMagnetWithTrackers(
          '2770fe270845674966e184be60ed1be0fe494f3a',
          'Dune.Part.Two.2024.1080p.WEBRip.x264.AAC5.1-YIFY'
        ),
        provider: 'YTS',
        tracker: 'YTS Official',
        imdbId: 'tt15239678',
      },
      {
        id: 'rel-dune2-720p-bluray',
        title: 'Dune.Part.Two.2024.720p.BluRay.x264-YIFY',
        quality: '720p',
        source: 'BluRay',
        releaseGroup: 'YIFY',
        sizeBytes: 1599875317,
        sizeFormatted: '1.49 GB',
        seeds: 337,
        peers: 84,
        magnetUri: buildMagnetWithTrackers(
          '82322840619ece8bb1722acfd815828b93f76557',
          'Dune.Part.Two.2024.720p.BluRay.x264-YIFY'
        ),
        provider: 'YTS',
        tracker: 'YTS / ThePirateBay',
        imdbId: 'tt15239678',
      },
      {
        id: 'rel-dune2-2160p-flux',
        title: 'Dune.Part.Two.2024.2160p.WEB-DL.DDP5.1.Atmos.DV.HDR.H.265-FLUX',
        quality: '2160p',
        source: 'WEB-DL',
        releaseGroup: 'FLUX',
        sizeBytes: 31417681510,
        sizeFormatted: '29.26 GB',
        seeds: 593,
        peers: 140,
        magnetUri: buildMagnetWithTrackers(
          '4950a74e1461e71a356c1919026e8c0bbdc4d2ed',
          'Dune.Part.Two.2024.2160p.WEB-DL.DDP5.1.Atmos.DV.HDR.H.265-FLUX'
        ),
        provider: 'Torrentio',
        tracker: 'TorrentGalaxy',
        imdbId: 'tt15239678',
      },
    ],
  },
  {
    id: 'showcase-tt15398776',
    imdbId: 'tt15398776',
    title: 'Oppenheimer',
    language: 'English',
    region: 'global',
    year: 2023,
    type: 'movie',
    rating: 8.9,
    runtime: '3h 00m',
    director: 'Christopher Nolan',
    cast: ['Cillian Murphy', 'Emily Blunt', 'Matt Damon', 'Robert Downey Jr.'],
    posterUrl: 'https://images.metahub.space/poster/medium/tt15398776/img',
    backdropUrl: 'https://images.metahub.space/background/medium/tt15398776/img',
    trailerYoutubeId: 'uYPbbksJxIg',
    featured: true,
    synopsis:
      'The story of American scientist J. Robert Oppenheimer and his role in the development of the atomic bomb.',
    genres: ['Biography', 'Drama', 'History'],
    releases: [
      {
        id: 'rel-opp-1080p-galaxyrg',
        title: 'Oppenheimer.2023.1080p.BluRay.DD5.1.x264-GalaxyRG',
        quality: '1080p',
        source: 'BluRay',
        releaseGroup: 'GalaxyRG',
        sizeBytes: 2168958484,
        sizeFormatted: '2.02 GB',
        seeds: 1111,
        peers: 280,
        magnetUri: buildMagnetWithTrackers(
          '491aa0e19cbdb03b100961db82315c08643a6139',
          'Oppenheimer.2023.1080p.BluRay.DD5.1.x264-GalaxyRG'
        ),
        provider: 'Torrentio',
        tracker: 'TorrentGalaxy / TPB',
        imdbId: 'tt15398776',
      },
      {
        id: 'rel-opp-720p-yify',
        title: 'Oppenheimer.2023.720p.BluRay.x264.AAC-YIFY',
        quality: '720p',
        source: 'BluRay',
        releaseGroup: 'YIFY',
        sizeBytes: 1739461754,
        sizeFormatted: '1.62 GB',
        seeds: 257,
        peers: 65,
        magnetUri: buildMagnetWithTrackers(
          '7d2e222138aef25ffe38577e4cb9ad04e7d30356',
          'Oppenheimer.2023.720p.BluRay.x264.AAC-YIFY'
        ),
        provider: 'YTS',
        tracker: 'YTS Official',
        imdbId: 'tt15398776',
      },
      {
        id: 'rel-opp-2160p-qxr',
        title: 'Oppenheimer.2023.2160p.BluRay.x265.HEVC.10bit.HDR.AAC5.1-QxR',
        quality: '2160p',
        source: 'BluRay',
        releaseGroup: 'QxR',
        sizeBytes: 18253611008,
        sizeFormatted: '17.00 GB',
        seeds: 194,
        peers: 52,
        magnetUri: buildMagnetWithTrackers(
          'ed624ad789ccae4494fc9bc75f249c1dd54ce764',
          'Oppenheimer.2023.2160p.BluRay.x265.HEVC.10bit.HDR.AAC5.1-QxR'
        ),
        provider: 'Torrentio',
        tracker: '1337x',
        imdbId: 'tt15398776',
      },
    ],
  },
  {
    id: 'showcase-tt0816692',
    imdbId: 'tt0816692',
    title: 'Interstellar',
    language: 'English',
    region: 'global',
    year: 2014,
    type: 'movie',
    rating: 8.7,
    runtime: '2h 49m',
    director: 'Christopher Nolan',
    cast: ['Matthew McConaughey', 'Anne Hathaway', 'Jessica Chastain', 'Michael Caine'],
    posterUrl: 'https://images.metahub.space/poster/medium/tt0816692/img',
    backdropUrl: 'https://images.metahub.space/background/medium/tt0816692/img',
    trailerYoutubeId: 'zSWdZVtXT7E',
    featured: true,
    synopsis:
      'When Earth becomes uninhabitable in the future, a farmer and ex-NASA pilot, Joseph Cooper, is tasked to pilot a spacecraft, along with a team of researchers, to find a new planet for humans.',
    genres: ['Adventure', 'Drama', 'Sci-Fi'],
    releases: [
      {
        id: 'rel-inter-1080p-yify',
        title: 'Interstellar.2014.1080p.BluRay.x264-YIFY',
        quality: '1080p',
        source: 'BluRay',
        releaseGroup: 'YIFY',
        sizeBytes: 2426656440,
        sizeFormatted: '2.26 GB',
        seeds: 1036,
        peers: 215,
        magnetUri: buildMagnetWithTrackers(
          '89599bf4dc369a3a8eca26411c5ccf922d78b486',
          'Interstellar.2014.1080p.BluRay.x264-YIFY'
        ),
        provider: 'YTS',
        tracker: 'YTS Official',
        imdbId: 'tt0816692',
      },
      {
        id: 'rel-inter-720p-yify',
        title: 'Interstellar.2014.720p.BluRay.x264-YIFY',
        quality: '720p',
        source: 'BluRay',
        releaseGroup: 'YIFY',
        sizeBytes: 1095216660,
        sizeFormatted: '1.02 GB',
        seeds: 224,
        peers: 48,
        magnetUri: buildMagnetWithTrackers(
          '6e88b3f25ba49d483d740a652bf013c341bc5373',
          'Interstellar.2014.720p.BluRay.x264-YIFY'
        ),
        provider: 'YTS',
        tracker: 'YTS Official',
        imdbId: 'tt0816692',
      },
      {
        id: 'rel-inter-2160p-uhd',
        title: 'Interstellar.2014.2160p.UHD.BluRay.x265.10bit.HDR.DTS-HD.MA.5.1-RARBG',
        quality: '2160p',
        source: 'BluRay',
        releaseGroup: 'RARBG',
        sizeBytes: 18114024570,
        sizeFormatted: '16.87 GB',
        seeds: 183,
        peers: 40,
        magnetUri: buildMagnetWithTrackers(
          'abf5451366b96d8c518a7f56820f7d247b11222d',
          'Interstellar.2014.2160p.UHD.BluRay.x265.10bit.HDR.DTS-HD.MA.5.1-RARBG'
        ),
        provider: 'Torrentio',
        tracker: '1337x / RARBG',
        imdbId: 'tt0816692',
      },
    ],
  },
  {
    id: 'showcase-tt0903747',
    imdbId: 'tt0903747',
    title: 'Breaking Bad',
    language: 'English',
    region: 'global',
    year: 2008,
    type: 'series',
    rating: 9.5,
    totalSeasons: 5,
    runtime: '49m / ep',
    director: 'Vince Gilligan',
    cast: ['Bryan Cranston', 'Aaron Paul', 'Anna Gunn', 'Bob Odenkirk'],
    posterUrl: 'https://images.metahub.space/poster/medium/tt0903747/img',
    backdropUrl: 'https://images.metahub.space/background/medium/tt0903747/img',
    trailerYoutubeId: 'HhesaQXLuRY',
    featured: true,
    synopsis:
      'A high school chemistry teacher diagnosed with inoperable lung cancer turns to manufacturing and selling methamphetamine in order to secure his family’s future.',
    genres: ['Crime', 'Drama', 'Thriller'],
    needsReleaseFetch: true,
    releases: [],
  },
  {
    id: 'showcase-tt11198330',
    imdbId: 'tt11198330',
    title: 'House of the Dragon',
    language: 'English',
    region: 'global',
    year: 2022,
    type: 'series',
    rating: 8.4,
    totalSeasons: 2,
    runtime: '60m / ep',
    director: 'Ryan Condal & George R.R. Martin',
    cast: ['Matt Smith', 'Emma D’Arcy', 'Olivia Cooke', 'Rhys Ifans'],
    posterUrl: 'https://images.metahub.space/poster/medium/tt11198330/img',
    backdropUrl: 'https://images.metahub.space/background/medium/tt11198330/img',
    trailerYoutubeId: 'DotnJ7tTA34',
    synopsis:
      'An internal succession war within House Targaryen at the height of its power, 172 years before the birth of Daenerys Targaryen.',
    genres: ['Action', 'Adventure', 'Drama'],
    releases: [
      {
        id: 'rel-hotd-1080p-ntb',
        title: 'House.of.the.Dragon.S02E01.1080p.AMZN.WEB-DL.DDP5.1.H.264-NTb',
        quality: '1080p',
        source: 'WEB-DL',
        releaseGroup: 'NTb',
        sizeBytes: 3120000000,
        sizeFormatted: '2.91 GB',
        seeds: 640,
        peers: 150,
        magnetUri: buildMagnetWithTrackers(
          '60ed5e183b690d9d0bfcf204a30ab6e7da3748da',
          'House.of.the.Dragon.S02E01.1080p.AMZN.WEB-DL.DDP5.1.H.264-NTb'
        ),
        provider: 'Torrentio',
        tracker: 'TorrentGalaxy / EZTV',
        imdbId: 'tt11198330',
      },
      {
        id: 'rel-hotd-720p-galaxytv',
        title: 'House.of.the.Dragon.S02E01.720p.AMZN.WEBRip.x264-GalaxyRG',
        quality: '720p',
        source: 'WEBRip',
        releaseGroup: 'GalaxyRG',
        sizeBytes: 1120000000,
        sizeFormatted: '1.04 GB',
        seeds: 410,
        peers: 95,
        magnetUri: buildMagnetWithTrackers(
          '9d5cc01233fe77fd8e26e0a6c6becce0e826c3cd',
          'House.of.the.Dragon.S02E01.720p.AMZN.WEBRip.x264-GalaxyRG'
        ),
        provider: 'Torrentio',
        tracker: 'TorrentGalaxy',
        imdbId: 'tt11198330',
      },
    ],
  },
  {
    id: 'showcase-tt11280740',
    imdbId: 'tt11280740',
    title: 'Severance',
    language: 'English',
    region: 'global',
    year: 2022,
    type: 'series',
    rating: 8.7,
    totalSeasons: 2,
    runtime: '50m / ep',
    director: 'Ben Stiller & Dan Erickson',
    cast: ['Adam Scott', 'Britt Lower', 'Zach Cherry', 'John Turturro'],
    posterUrl: 'https://images.metahub.space/poster/medium/tt11280740/img',
    backdropUrl: 'https://images.metahub.space/background/medium/tt11280740/img',
    trailerYoutubeId: 'xEQP4VVuyrY',
    synopsis:
      'Mark leads a team of office workers whose memories have been surgically divided between their work and personal lives. When a mysterious colleague appears outside of work, he begins a journey to discover the truth.',
    genres: ['Sci-Fi', 'Mystery', 'Thriller', 'Drama'],
    needsReleaseFetch: true,
    releases: [],
  },
];

// Known fallback YouTube trailers for curated Iranian & World titles
const KNOWN_TRAILER_IDS: Record<string, string> = {
  tt15239678: 'Way9Dexny3w',
  tt15398776: 'uYPbbksJxIg',
  tt0816692: 'zSWdZVtXT7E',
  tt0903747: 'HhesaQXLuRY',
  tt11198330: 'DotnJ7tTA34',
  tt11280740: 'xEQP4VVuyrY',
  tt1832382: '58Onuy5USTc',
  tt9817070: 'R5p20xH86v4',
  tt5186714: '2k3A2t9sK_0',
  tt1360860: 'p4M4t2g6T0U',
  tt11777738: '3H2B3g3E9yA',
  tt18550140: 'wT9r4sH8x4Y',
  tt0118849: 'dq2-7dI6z4E',
  tt10919420: 'oqxAJKy0ii4',
  tt5753856: 'rrwycJ08PSA',
  tt0245429: 'ByXuk9QqQkk',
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
            trailerYoutubeId: item.trailerYoutubeId || KNOWN_TRAILER_IDS[item.imdbId],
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
   * for the Discover home screen.
   */
  public async getDiscoverFeed(
    category: DiscoverCategory = 'trending',
    forceRefresh = false
  ): Promise<MediaSearchItem[]> {
    const cached = this.discoverCache.get(category);
    if (!forceRefresh && cached && Date.now() - cached.fetchedAt < this.CACHE_TTL_MS) {
      return cached.data;
    }

    let result: MediaSearchItem[] = [];

    if (category === 'opensource') {
      const liveOss = await this.openSource.fetchLiveOpenSourceVideos(undefined, 8);
      result = this.mergeItems([OPEN_SOURCE_MEDIA_CATALOG, liveOss]);
    } else if (category === 'iranian') {
      result = this.mergeItems([IRANIAN_MEDIA_CATALOG]);
    } else if (category === 'international') {
      result = this.mergeItems([WORLD_MEDIA_CATALOG, IRANIAN_MEDIA_CATALOG]);
    } else if (category === 'movies') {
      const [ytsPopular, ytsTopRated, cinemetaMovies] = await Promise.all([
        this.yts.fetchPopularMovies('download_count', 14),
        this.yts.fetchPopularMovies('rating', 10),
        this.torrentio.fetchPopularCatalog('movie', 'top', 14),
      ]);
      const curatedMovies = BUILTIN_SHOWCASE_CATALOG.filter((m) => m.type === 'movie');
      result = this.mergeItems([curatedMovies, ytsPopular, ytsTopRated, cinemetaMovies]);
    } else if (category === 'series') {
      const [cinemetaSeries, cinemetaTopRatedSeries] = await Promise.all([
        this.torrentio.fetchPopularCatalog('series', 'top', 16),
        this.torrentio.fetchPopularCatalog('series', 'imdbRating', 10),
      ]);
      const curatedSeries = [
        ...BUILTIN_SHOWCASE_CATALOG.filter((m) => m.type === 'series'),
        ...WORLD_MEDIA_CATALOG.filter((m) => m.type === 'series'),
        ...IRANIAN_MEDIA_CATALOG.filter((m) => m.type === 'series'),
      ];
      result = this.mergeItems([curatedSeries, cinemetaSeries, cinemetaTopRatedSeries]);
    } else {
      // 'trending' — Rich Discover Home Screen combining famous live Movies, TV Series, Iranian, World & Open-Source
      const [ytsPopular, cinemetaMovies, cinemetaSeries, liveOss] = await Promise.all([
        this.yts.fetchPopularMovies('download_count', 12),
        this.torrentio.fetchPopularCatalog('movie', 'top', 10),
        this.torrentio.fetchPopularCatalog('series', 'top', 10),
        this.openSource.fetchLiveOpenSourceVideos(undefined, 4),
      ]);

      result = this.mergeItems([
        BUILTIN_SHOWCASE_CATALOG,
        ytsPopular,
        cinemetaMovies,
        cinemetaSeries,
        IRANIAN_MEDIA_CATALOG.slice(0, 5),
        WORLD_MEDIA_CATALOG,
        OPEN_SOURCE_MEDIA_CATALOG.slice(0, 6),
        liveOss,
      ]);
    }

    this.discoverCache.set(category, { data: result, fetchedAt: Date.now() });
    return result;
  }

  /**
   * On-demand release fetcher for Discover cards whose releases weren't prefetched yet.
   */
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
          this.yts
            .search(imdbId)
            .then((items) => items.flatMap((it) => it.releases))
        );
      }
    } else if (title) {
      tasks.push(
        this.openSource
          .search(title)
          .then((items) => items.flatMap((it) => it.releases))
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

  /**
   * Builds rich Preview / Trailer info for a movie, TV series, or open-source video.
   */
  public async getMediaPreview(item: MediaSearchItem): Promise<MediaPreviewInfo> {
    const trailers: MediaTrailerItem[] = [];

    // 1. Direct HTML5 playable video stream (Open Source / Archive.org / Direct HTTP MP4/WebM)
    const directPlayableUrl =
      item.previewVideoUrl ||
      item.releases.find(
        (r) => r.directUrl && /\.(mp4|webm|m4v|mov)(\?|$)/i.test(r.directUrl)
      )?.directUrl;

    if (directPlayableUrl) {
      trailers.push({
        title: item.region === 'opensource' ? 'Full Open Video Stream (Direct Trial)' : 'Direct Video Preview',
        directVideoUrl: directPlayableUrl,
        type: 'direct',
      });
    }

    // 2. Known YouTube trailer ID from item or curated map
    const seenYt = new Set<string>();
    const initialYt = item.trailerYoutubeId || KNOWN_TRAILER_IDS[item.imdbId];
    if (initialYt) {
      seenYt.add(initialYt);
      trailers.push({
        title: 'Official Trailer (HD)',
        youtubeId: initialYt,
        type: 'youtube',
      });
    }

    // 3. Live Cinemeta rich metadata + official trailers lookup for IMDb titles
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
      cast:
        item.cast && item.cast.length > 0
          ? item.cast
          : richMeta?.cast || [],
      genres:
        item.genres && item.genres.length > 0
          ? item.genres
          : richMeta?.genres || [],
      synopsis:
        item.synopsis && item.synopsis.length > 35
          ? item.synopsis
          : richMeta?.synopsis || item.synopsis,
      posterUrl: item.posterUrl || richMeta?.posterUrl || '',
      backdropUrl:
        item.backdropUrl ||
        richMeta?.backdropUrl ||
        (item.imdbId.startsWith('tt')
          ? `https://images.metahub.space/background/medium/${item.imdbId}/img`
          : undefined),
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

    // Special direct HTTP support for Paytakht seasons on Archive.org
    if (imdbId === 'tt3581932') {
      const archiveId = `paytakht-s0${season}`;
      try {
        const res = await fetch(`https://archive.org/metadata/${archiveId}`);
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
                directUrl: `https://archive.org/download/${archiveId}/${encodeURIComponent(name)}`,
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

    // 1. Check if the user pasted a direct HTTP/HTTPS link or magnet/torrent URL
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
        magnetUri: probed.isMagnet ? probed.url : undefined,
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

    // 3. Query all providers concurrently (Iranian/World, OpenSource, Torrentio, YTS, Prowlarr)
    const settings = appStore.getSettings();
    const [iranianWorldItems, openSourceItems, ytsItems, torrentioItems, prowlarrItems] =
      await Promise.all([
        this.iranianWorld.search(query),
        this.openSource.search(query),
        this.yts.search(translatedQuery),
        this.torrentio.search(translatedQuery),
        this.prowlarr.search(translatedQuery, settings.prowlarrUrl, settings.prowlarrApiKey),
      ]);

    const liveResults = this.mergeItems([
      iranianWorldItems,
      openSourceItems,
      torrentioItems,
      ytsItems,
      prowlarrItems,
    ]);

    if (liveResults.length > 0) {
      return liveResults;
    }

    const fullFallback = [
      ...BUILTIN_SHOWCASE_CATALOG,
      ...IRANIAN_MEDIA_CATALOG,
      ...WORLD_MEDIA_CATALOG,
      ...OPEN_SOURCE_MEDIA_CATALOG,
    ];
    const lowerQ = query.toLowerCase();
    const matchedFallback = fullFallback.filter(
      (item) =>
        item.title.toLowerCase().includes(lowerQ) ||
        (item.nativeTitle && item.nativeTitle.toLowerCase().includes(lowerQ)) ||
        item.imdbId.toLowerCase().includes(lowerQ) ||
        item.genres.some((g) => g.toLowerCase().includes(lowerQ))
    );

    return matchedFallback.length > 0 ? matchedFallback : fullFallback;
  }
}

export const searchService = new SearchService();
