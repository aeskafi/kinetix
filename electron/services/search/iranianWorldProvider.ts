import type {
  MediaRelease,
  MediaSearchItem,
} from '../../../src/types/ipc';
import { buildMagnetWithTrackers } from './torrentioProvider';
import { formatBytes } from './directUrlProbe';

export const IRANIAN_MEDIA_CATALOG: MediaSearchItem[] = [
  {
    id: 'iran-series-tt3581932',
    imdbId: 'tt3581932',
    title: 'Paytakht (Capital)',
    nativeTitle: 'پایتخت (فصل ۱ تا ۶)',
    language: 'Persian (فارسی)',
    region: 'iranian',
    year: 2011,
    type: 'series',
    rating: 8.4,
    totalSeasons: 6,
    posterUrl: 'https://images.metahub.space/poster/medium/tt3581932/img',
    synopsis:
      'The beloved Iranian family comedy-drama series following Naghi Mamouli, Arastoo, Homa, and Baba Panjali through unforgettable adventures across Iran.',
    genres: ['Iranian', 'Comedy', 'Family', 'Drama'],
    releases: [
      {
        id: 'rel-paytakht-s05e01-http',
        title: 'Paytakht.S05E01.720p.HDTV.Persian-IRIB.mp4',
        quality: '720p',
        source: 'Direct HTTP',
        releaseGroup: 'Archive.org',
        sizeBytes: 428939561,
        sizeFormatted: '409.07 MB',
        seeds: 240,
        peers: 16,
        directUrl: 'https://archive.org/download/paytakht-s05/Paytakht_S05E01.mp4',
        provider: 'ArchiveOrg',
        tracker: 'Archive.org Direct HTTPS (16-Split)',
        resumable: true,
        imdbId: 'tt3581932',
      },
      {
        id: 'rel-paytakht-s05e02-http',
        title: 'Paytakht.S05E02.720p.HDTV.Persian-IRIB.mp4',
        quality: '720p',
        source: 'Direct HTTP',
        releaseGroup: 'Archive.org',
        sizeBytes: 455204563,
        sizeFormatted: '434.12 MB',
        seeds: 210,
        peers: 16,
        directUrl: 'https://archive.org/download/paytakht-s05/Paytakht_S05E02.mp4',
        provider: 'ArchiveOrg',
        tracker: 'Archive.org Direct HTTPS (16-Split)',
        resumable: true,
        imdbId: 'tt3581932',
      },
      {
        id: 'rel-paytakht-s05e03-http',
        title: 'Paytakht.S05E03.720p.HDTV.Persian-IRIB.mp4',
        quality: '720p',
        source: 'Direct HTTP',
        releaseGroup: 'Archive.org',
        sizeBytes: 432164428,
        sizeFormatted: '412.14 MB',
        seeds: 195,
        peers: 16,
        directUrl: 'https://archive.org/download/paytakht-s05/Paytakht_S05E03.mp4',
        provider: 'ArchiveOrg',
        tracker: 'Archive.org Direct HTTPS (16-Split)',
        resumable: true,
        imdbId: 'tt3581932',
      },
      {
        id: 'rel-paytakht-s03e01-http',
        title: 'Paytakht.S03E01.720p.HDTV.Persian-IRIB.mp4',
        quality: '720p',
        source: 'Direct HTTP',
        releaseGroup: 'Archive.org',
        sizeBytes: 505046016,
        sizeFormatted: '481.65 MB',
        seeds: 185,
        peers: 16,
        directUrl: 'https://archive.org/download/paytakht-s03/Paytakht_S3E01.mp4',
        provider: 'ArchiveOrg',
        tracker: 'Archive.org Direct HTTPS (16-Split)',
        resumable: true,
        imdbId: 'tt3581932',
      },
    ],
  },
  {
    id: 'iran-movie-tt1832382',
    imdbId: 'tt1832382',
    title: 'A Separation',
    nativeTitle: 'جدایی نادر از سیمین',
    language: 'Persian (فارسی)',
    region: 'iranian',
    year: 2011,
    type: 'movie',
    rating: 8.3,
    posterUrl: 'https://images.metahub.space/poster/medium/tt1832382/img',
    synopsis:
      'A married couple are faced with a difficult decision — to improve the life of their child by moving to another country or to stay in Iran and look after a deteriorating parent who has Alzheimer’s disease.',
    genres: ['Iranian', 'Drama', 'Oscar Winner'],
    releases: [
      {
        id: 'rel-separation-1080p-yts',
        title: 'A.Separation.2011.PERSIAN.1080p.BluRay.x264-YIFY',
        quality: '1080p',
        source: 'BluRay',
        releaseGroup: 'YIFY',
        sizeBytes: 2104533975,
        sizeFormatted: '1.96 GB',
        seeds: 82,
        peers: 24,
        magnetUri: buildMagnetWithTrackers(
          '36cfd95f51710792b4fc62e766d59103a78bc51c',
          'A.Separation.2011.PERSIAN.1080p.BluRay.x264-YIFY'
        ),
        provider: 'YTS',
        tracker: 'YTS Official',
        imdbId: 'tt1832382',
      },
    ],
  },
  {
    id: 'iran-movie-tt9817070',
    imdbId: 'tt9817070',
    title: 'Just 6.5 (Law of Tehran)',
    nativeTitle: 'متری شیش و نیم',
    language: 'Persian (فارسی)',
    region: 'iranian',
    year: 2019,
    type: 'movie',
    rating: 7.9,
    posterUrl: 'https://images.metahub.space/poster/medium/tt9817070/img',
    synopsis:
      'Samad, a relentless narcotics detective in Tehran, leads an intense manhunt for Naser Khakzad, an elusive drug kingpin. Directed by Saeed Roustayi, starring Payman Maadi & Navid Mohammadzadeh.',
    genres: ['Iranian', 'Crime', 'Drama', 'Thriller'],
    releases: [
      {
        id: 'rel-just65-1080p-yts',
        title: 'Just.6.5.Metri.Shesh.o.Nim.2019.PERSIAN.1080p.BluRay.x264-YIFY',
        quality: '1080p',
        source: 'BluRay',
        releaseGroup: 'YIFY',
        sizeBytes: 2652142284,
        sizeFormatted: '2.47 GB',
        seeds: 45,
        peers: 14,
        magnetUri: buildMagnetWithTrackers(
          '8161e0da3478f38b715b8b327f821711517ac0d4',
          'Just.6.5.Metri.Shesh.o.Nim.2019.PERSIAN.1080p.BluRay.x264-YIFY'
        ),
        provider: 'YTS',
        tracker: 'YTS Official',
        imdbId: 'tt9817070',
      },
    ],
  },
  {
    id: 'iran-movie-tt5186714',
    imdbId: 'tt5186714',
    title: 'The Salesman',
    nativeTitle: 'فروشنده',
    language: 'Persian (فارسی)',
    region: 'iranian',
    year: 2016,
    type: 'movie',
    rating: 7.7,
    posterUrl: 'https://images.metahub.space/poster/medium/tt5186714/img',
    synopsis:
      'While both participating in a production of "Death of a Salesman," a teacher’s wife is assaulted in her new home, which leaves him determined to find the perpetrator over his wife’s traumatized objections.',
    genres: ['Iranian', 'Drama', 'Thriller', 'Oscar Winner'],
    releases: [
      {
        id: 'rel-salesman-1080p-yts',
        title: 'The.Salesman.Forushande.2016.PERSIAN.1080p.BluRay.x264-YIFY',
        quality: '1080p',
        source: 'BluRay',
        releaseGroup: 'YIFY',
        sizeBytes: 2018634629,
        sizeFormatted: '1.88 GB',
        seeds: 54,
        peers: 18,
        magnetUri: buildMagnetWithTrackers(
          '9aa80867a3a065eb4ed492a496c7f2947bac86e9',
          'The.Salesman.Forushande.2016.PERSIAN.1080p.BluRay.x264-YIFY'
        ),
        provider: 'YTS',
        tracker: 'YTS Official',
        imdbId: 'tt5186714',
      },
    ],
  },
  {
    id: 'iran-movie-tt1360860',
    imdbId: 'tt1360860',
    title: 'About Elly',
    nativeTitle: 'درباره الی',
    language: 'Persian (فارسی)',
    region: 'iranian',
    year: 2009,
    type: 'movie',
    rating: 7.9,
    posterUrl: 'https://images.metahub.space/poster/medium/tt1360860/img',
    synopsis:
      'A mysterious drama about a group of middle-class Iranian friends whose weekend trip to the Caspian Sea unravels when a young kindergarten teacher suddenly disappears.',
    genres: ['Iranian', 'Drama', 'Mystery'],
    releases: [
      {
        id: 'rel-aboutelly-1080p-yts',
        title: 'About.Elly.Darbareye.Elly.2009.PERSIAN.1080p.BluRay.x264-YIFY',
        quality: '1080p',
        source: 'BluRay',
        releaseGroup: 'YIFY',
        sizeBytes: 2115271393,
        sizeFormatted: '1.97 GB',
        seeds: 74,
        peers: 22,
        magnetUri: buildMagnetWithTrackers(
          'fce8a9b25995a47f027891aa54e59e5ee1120c6c',
          'About.Elly.Darbareye.Elly.2009.PERSIAN.1080p.BluRay.x264-YIFY'
        ),
        provider: 'YTS',
        tracker: 'YTS Official',
        imdbId: 'tt1360860',
      },
    ],
  },
  {
    id: 'iran-movie-tt11777738',
    imdbId: 'tt11777738',
    title: 'A Hero (Ghahreman)',
    nativeTitle: 'قهرمان',
    language: 'Persian (فارسی)',
    region: 'iranian',
    year: 2021,
    type: 'movie',
    rating: 7.5,
    posterUrl: 'https://images.metahub.space/poster/medium/tt11777738/img',
    synopsis:
      'Rahim is in prison in Shiraz because of a debt he was unable to repay. During a two-day leave, he tries to convince his creditor to withdraw his complaint against the payment of part of the sum.',
    genres: ['Iranian', 'Drama'],
    releases: [
      {
        id: 'rel-ahero-2160p-amzn',
        title: 'A.Hero.Ghahreman.2021.PERSIAN.2160p.AMZN.WEBRip.x265.10bit.HDR10Plus-ViLLAiN',
        quality: '2160p',
        source: 'WEBRip',
        releaseGroup: 'RARBG',
        sizeBytes: 14892801228,
        sizeFormatted: '13.87 GB',
        seeds: 38,
        peers: 11,
        magnetUri: buildMagnetWithTrackers(
          '5127740fb8a7e6c2481220147dda7bd5fd4e5138',
          'A.Hero.Ghahreman.2021.PERSIAN.2160p.AMZN.WEBRip.x265.10bit.HDR10Plus-ViLLAiN'
        ),
        provider: 'Torrentio',
        tracker: 'RARBG / Torrentio',
        imdbId: 'tt11777738',
      },
    ],
  },
  {
    id: 'iran-movie-tt18550140',
    imdbId: 'tt18550140',
    title: 'Holy Spider',
    nativeTitle: 'عنکبوت مقدس',
    language: 'Persian (فارسی)',
    region: 'iranian',
    year: 2022,
    type: 'movie',
    rating: 7.3,
    posterUrl: 'https://images.metahub.space/poster/medium/tt18550140/img',
    synopsis:
      'A female journalist from Tehran descends into the dark underbelly of the Iranian holy city of Mashhad as she investigates the serial killings of sex workers by the so-called "Spider Killer."',
    genres: ['Iranian', 'Crime', 'Drama', 'Thriller'],
    releases: [
      {
        id: 'rel-holyspider-1080p-yts',
        title: 'Holy.Spider.2022.PERSIAN.1080p.BluRay.x264-YIFY',
        quality: '1080p',
        source: 'BluRay',
        releaseGroup: 'YIFY',
        sizeBytes: 2330019430,
        sizeFormatted: '2.17 GB',
        seeds: 48,
        peers: 15,
        magnetUri: buildMagnetWithTrackers(
          '29d0d04b8f5ff7e471ab50d7eec0092b68b057b8',
          'Holy.Spider.2022.PERSIAN.1080p.BluRay.x264-YIFY'
        ),
        provider: 'YTS',
        tracker: 'YTS Official',
        imdbId: 'tt18550140',
      },
    ],
  },
  {
    id: 'iran-movie-tt0118849',
    imdbId: 'tt0118849',
    title: 'Children of Heaven',
    nativeTitle: 'بچه‌های آسمان',
    language: 'Persian (فارسی)',
    region: 'iranian',
    year: 1997,
    type: 'movie',
    rating: 8.2,
    posterUrl: 'https://images.metahub.space/poster/medium/tt0118849/img',
    synopsis:
      'After a boy loses his sister’s pair of shoes, he goes on a series of adventures in order to find them. When he can’t, he tries a new way to "win" a new pair. Directed by Majid Majidi.',
    genres: ['Iranian', 'Drama', 'Family'],
    releases: [
      {
        id: 'rel-childrenofheaven-1080p-yts',
        title: 'Children.of.Heaven.Bacheha-Ye.Aseman.1997.PERSIAN.1080p.BluRay.x264-YIFY',
        quality: '1080p',
        source: 'BluRay',
        releaseGroup: 'YIFY',
        sizeBytes: 1492501299,
        sizeFormatted: '1.39 GB',
        seeds: 65,
        peers: 19,
        magnetUri: buildMagnetWithTrackers(
          'f72b4d2df740697456da88b38164209a26180cda',
          'Children.of.Heaven.Bacheha-Ye.Aseman.1997.PERSIAN.1080p.BluRay.x264-YIFY'
        ),
        provider: 'YTS',
        tracker: 'YTS Official',
        imdbId: 'tt0118849',
      },
    ],
  },
  {
    id: 'iran-movie-tt11697844',
    imdbId: 'tt11697844',
    title: 'There Is No Evil',
    nativeTitle: 'شیطان وجود ندارد',
    language: 'Persian (فارسی)',
    region: 'iranian',
    year: 2020,
    type: 'movie',
    rating: 7.5,
    posterUrl: 'https://images.metahub.space/poster/medium/tt11697844/img',
    synopsis:
      'The four stories that comprise "There Is No Evil" are variations on the crucial themes of moral strength and the death penalty in Iran. Golden Bear winner at the Berlin International Film Festival.',
    genres: ['Iranian', 'Drama'],
    releases: [
      {
        id: 'rel-noevil-1080p-yts',
        title: 'There.Is.No.Evil.Sheytan.Vojud.Nadarad.2020.PERSIAN.1080p.BluRay.x264-YIFY',
        quality: '1080p',
        source: 'BluRay',
        releaseGroup: 'YIFY',
        sizeBytes: 2985002598,
        sizeFormatted: '2.78 GB',
        seeds: 34,
        peers: 12,
        magnetUri: buildMagnetWithTrackers(
          '74af14e6ded1850f83a9afd05b4d78dd0595ca54',
          'There.Is.No.Evil.Sheytan.Vojud.Nadarad.2020.PERSIAN.1080p.BluRay.x264-YIFY'
        ),
        provider: 'YTS',
        tracker: 'YTS Official',
        imdbId: 'tt11697844',
      },
    ],
  },
];

export const WORLD_MEDIA_CATALOG: MediaSearchItem[] = [
  {
    id: 'world-series-tt10919420',
    imdbId: 'tt10919420',
    title: 'Squid Game',
    nativeTitle: '오징어 게임 (South Korea)',
    language: 'Korean / Multi-Audio',
    region: 'international',
    year: 2021,
    type: 'series',
    rating: 8.0,
    totalSeasons: 2,
    posterUrl: 'https://images.metahub.space/poster/medium/tt10919420/img',
    synopsis:
      'Hundreds of cash-strapped players accept a strange invitation to compete in children’s games. Inside, a tempting prize awaits with deadly high stakes.',
    genres: ['Korean', 'Action', 'Drama', 'Mystery'],
    releases: [
      {
        id: 'rel-squidgame-1080p-nf',
        title: 'Squid.Game.S01E01.KOREAN.1080p.NF.WEB-DL.DUAL.DDP5.1.Atmos.HDR.HEVC-AGLET',
        quality: '1080p',
        source: 'WEB-DL',
        releaseGroup: 'EVO',
        sizeBytes: 1850000000,
        sizeFormatted: '1.72 GB',
        seeds: 412,
        peers: 98,
        magnetUri: buildMagnetWithTrackers(
          'e4417825697625e5f5925101c7e06b9cc9981969',
          'Squid.Game.S01E01.KOREAN.1080p.NF.WEB-DL.DUAL.DDP5.1.Atmos.HDR.HEVC-AGLET'
        ),
        provider: 'Torrentio',
        tracker: 'EZTV / RARBG',
        imdbId: 'tt10919420',
      },
    ],
  },
  {
    id: 'world-series-tt5753856',
    imdbId: 'tt5753856',
    title: 'Dark',
    nativeTitle: 'Dark (Germany)',
    language: 'German / Dual-Audio',
    region: 'international',
    year: 2017,
    type: 'series',
    rating: 8.7,
    totalSeasons: 3,
    posterUrl: 'https://images.metahub.space/poster/medium/tt5753856/img',
    synopsis:
      'A family saga with a supernatural twist, set in a German town where the disappearance of two young children exposes the relationships among four families across three generations.',
    genres: ['German', 'Crime', 'Drama', 'Sci-Fi'],
    releases: [
      {
        id: 'rel-dark-1080p-psa',
        title: 'Dark.S01E01.Secrets.DUAL-AUDIO.GER-ENG.1080p.10bit.WEBRip.6CH.x265.HEVC-PSA',
        quality: '1080p',
        source: 'WEBRip',
        releaseGroup: 'PSA',
        sizeBytes: 790000000,
        sizeFormatted: '753 MB',
        seeds: 318,
        peers: 74,
        magnetUri: buildMagnetWithTrackers(
          '219c284787cc22a1eeb129c3857eb26fb4ac0e1c',
          'Dark.S01E01.Secrets.DUAL-AUDIO.GER-ENG.1080p.10bit.WEBRip.6CH.x265.HEVC-PSA'
        ),
        provider: 'Torrentio',
        tracker: 'PSArips / 1337x',
        imdbId: 'tt5753856',
      },
    ],
  },
  {
    id: 'world-movie-tt0245429',
    imdbId: 'tt0245429',
    title: 'Spirited Away',
    nativeTitle: '千と千尋の神隠し (Studio Ghibli)',
    language: 'Japanese / Dual-Audio',
    region: 'international',
    year: 2001,
    type: 'movie',
    rating: 8.6,
    posterUrl: 'https://images.metahub.space/poster/medium/tt0245429/img',
    synopsis:
      'During her family’s move to the suburbs, a sullen 10-year-old girl wanders into a world ruled by gods, witches, and spirits, and where humans are changed into beasts.',
    genres: ['Japanese', 'Anime', 'Adventure', 'Fantasy'],
    releases: [
      {
        id: 'rel-spiritedaway-1080p-qxr',
        title: 'Spirited.Away.2001.1080p.BluRay.x265.HEVC.10bit.EAC3.7.1.DUAL-QxR',
        quality: '1080p',
        source: 'BluRay',
        releaseGroup: 'RARBG',
        sizeBytes: 3850000000,
        sizeFormatted: '3.58 GB',
        seeds: 285,
        peers: 64,
        magnetUri: buildMagnetWithTrackers(
          '332ba3c7a47e6d443737be3867de5f6a1f2d1d47',
          'Spirited.Away.2001.1080p.BluRay.x265.HEVC.10bit.EAC3.7.1.DUAL-QxR'
        ),
        provider: 'Torrentio',
        tracker: '1337x / QxR',
        imdbId: 'tt0245429',
      },
    ],
  },
];

// Bilingual Persian/Transliteration keyword mappings so searching in Persian script
// or English transliteration resolves the exact IMDb & Cinemeta title!
const PERSIAN_QUERY_ALIASES: Array<{ keywords: string[]; englishQuery: string; imdbId?: string }> = [
  { keywords: ['پایتخت', 'paytakht', 'capital iranian', 'نقی معمولی'], englishQuery: 'Paytakht', imdbId: 'tt3581932' },
  { keywords: ['شهرزاد', 'shahrzad'], englishQuery: 'Shahrzad', imdbId: 'tt5136722' },
  { keywords: ['زخم کاری', 'zakhm kari', 'zakhme kari', 'mortal wound'], englishQuery: 'Mortal Wound', imdbId: 'tt14792896' },
  { keywords: ['پوست شیر', 'poost e shir', 'pooste shir', 'lion skin'], englishQuery: 'The Lion Skin', imdbId: 'tt22443202' },
  { keywords: ['جدایی نادر از سیمین', 'jodaeiye nader', 'a separation', 'اصغر فرهادی'], englishQuery: 'A Separation', imdbId: 'tt1832382' },
  { keywords: ['متری شیش و نیم', 'metri shesh', 'just 6.5', 'law of tehran', 'سعید روستایی', 'نوید محمدزاده'], englishQuery: 'Just 6.5', imdbId: 'tt9817070' },
  { keywords: ['فروشنده', 'forushande', 'the salesman'], englishQuery: 'The Salesman', imdbId: 'tt5186714' },
  { keywords: ['قهرمان', 'ghahreman', 'a hero'], englishQuery: 'A Hero', imdbId: 'tt11777738' },
  { keywords: ['درباره الی', 'darbareye elly', 'about elly'], englishQuery: 'About Elly', imdbId: 'tt1360860' },
  { keywords: ['عنکبوت مقدس', 'holy spider', 'ankaboot'], englishQuery: 'Holy Spider', imdbId: 'tt18550140' },
  { keywords: ['بچه های آسمان', 'بچه‌های آسمان', 'children of heaven', 'bacheha'], englishQuery: 'Children of Heaven', imdbId: 'tt0118849' },
  { keywords: ['طعم گیلاس', 'taste of cherry', 'kiarostami', 'کیارستمی'], englishQuery: 'Taste of Cherry', imdbId: 'tt0120265' },
  { keywords: ['شیطان وجود ندارد', 'there is no evil'], englishQuery: 'There Is No Evil', imdbId: 'tt11697844' },
  { keywords: ['تاکسی', 'taxi tehran', 'پناهی'], englishQuery: 'Taxi', imdbId: 'tt4359416' },
  { keywords: ['ابد و یک روز', 'abad va yek rooz', 'life and a day'], englishQuery: 'Life and a Day', imdbId: 'tt5460658' },
];

export class IranianWorldProvider {
  /**
   * Translates a Persian script or transliterated query into an English Cinemeta/Torrentio query
   */
  public resolveBilingualQuery(rawQuery: string): { translatedQuery: string; matchedImdbId?: string } {
    const lower = rawQuery.trim().toLowerCase();
    for (const entry of PERSIAN_QUERY_ALIASES) {
      if (entry.keywords.some((kw) => lower.includes(kw.toLowerCase()))) {
        return { translatedQuery: entry.englishQuery, matchedImdbId: entry.imdbId };
      }
    }
    return { translatedQuery: rawQuery.trim() };
  }

  /**
   * Searches the built-in Iranian & World catalogs plus live Internet Archive open video collections
   */
  public async search(rawQuery: string): Promise<MediaSearchItem[]> {
    const q = rawQuery.trim().toLowerCase();
    const allCurated = [...IRANIAN_MEDIA_CATALOG, ...WORLD_MEDIA_CATALOG];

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
      return IRANIAN_MEDIA_CATALOG;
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

    // Also query live Archive.org video collections for direct HTTP episodes/movies
    const archiveResults = await this.searchArchiveOrgVideos(translatedQuery);
    return [...matchedCurated, ...archiveResults];
  }

  /**
   * Queries Archive.org's open video API for direct multi-connection HTTP (.mp4 / .mkv) files
   */
  public async searchArchiveOrgVideos(query: string): Promise<MediaSearchItem[]> {
    if (!query || query.length < 3) return [];

    const encoded = encodeURIComponent(`title:(${query}) AND mediatype:(movies)`);
    const searchUrl = `https://archive.org/advancedsearch.php?q=${encoded}&fl[]=identifier,title,year,description&sort[]=downloads+desc&rows=3&page=1&output=json`;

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

        const metaRes = await fetch(`https://archive.org/metadata/${identifier}`, {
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
          const directUrl = `https://archive.org/download/${identifier}/${encodeURIComponent(fileName)}`;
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

        items.push({
          id: `archive-item-${identifier}`,
          imdbId: identifier,
          title: String(doc.title || identifier),
          language: 'Multi-Language / Archive',
          region: 'international',
          year: parseInt(String(doc.year || '2020'), 10) || 2020,
          type: videoFiles.length > 1 ? 'series' : 'movie',
          rating: 7.8,
          posterUrl: `https://archive.org/services/img/${identifier}`,
          synopsis:
            typeof doc.description === 'string'
              ? doc.description.replace(/<[^>]+>/g, '').slice(0, 240)
              : 'Direct high-speed HTTP media collection from Internet Archive.',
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
