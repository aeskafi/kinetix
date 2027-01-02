import { Capacitor, CapacitorHttp, registerPlugin } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Preferences } from '@capacitor/preferences';

interface NativeTorrentStat {
  gid: string;
  fileName: string;
  totalLength: number;
  completedLength: number;
  progress: number;
  downloadSpeed: number;
  uploadSpeed: number;
  numSeeders: number;
  connections: number;
  saveDir: string;
  status: 'active' | 'paused' | 'complete';
  hasMetadata: boolean;
}

interface KinetixMediaNativePlugin {
  addTorrent(options: { gid: string; magnetUri: string }): Promise<{
    ok: boolean;
    infoHash: string;
    saveDir: string;
  }>;
  pauseTorrent(options: { gid: string }): Promise<{ ok: boolean }>;
  resumeTorrent(options: { gid: string }): Promise<{ ok: boolean }>;
  removeTorrent(options: { gid: string; deleteFiles?: boolean }): Promise<{ ok: boolean }>;
  getTorrentStats(): Promise<{ torrents: NativeTorrentStat[] }>;
  startProxy(options: {
    url: string;
    referer?: string;
    origin?: string;
  }): Promise<{ proxyUrl: string; port: number }>;
  playVideo(options: {
    url: string;
    title?: string;
    player?: string;
  }): Promise<{ ok: boolean; usedPackage: string }>;
  openMagnet(options: { url: string }): Promise<{ ok: boolean }>;
  openFileOrFolder(options: { path?: string }): Promise<{ ok: boolean; location: string }>;
  exportToDownloads(options: { path: string; fileName?: string }): Promise<{
    ok: boolean;
    location: string;
  }>;
}

const KinetixMedia = registerPlugin<KinetixMediaNativePlugin>('KinetixMedia');
import type {
  AddDownloadPayload,
  AnimeAudioMode,
  AnimeCategory,
  AnimeEpisodeListResult,
  AnimeEpisodeSource,
  AnimeLaunchCliPayload,
  AnimeLaunchResult,
  AnimePlayExternalPayload,
  AnimeResolvePayload,
  AnimeStreamResolveResult,
  AnimeTitleItem,
  AnimeToolInfo,
  AppSettings,
  DiscoverCategory,
  DownloadTaskItem,
  KinetixElectronAPI,
  KinetixRepositoryBundle,
  MediaPreviewInfo,
  MediaRelease,
  MediaSearchItem,
  MediaType,
  ProviderEndpointConfig,
  RepositoryExportOptions,
  RepositoryImportMode,
  RepositoryImportResult,
  RepositorySummary,
  SavedSubtitleInfo,
  SecurityStatus,
  TelemetryBroadcast,
} from '../types/ipc';

const SETTINGS_KEY = 'kinetix_mobile_settings_v1';
const REPO_KEY = 'kinetix_mobile_repo_v1';
const TASKS_KEY = 'kinetix_mobile_tasks_v1';
const SECURITY_KEY = 'kinetix_mobile_security_v1';

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';
const JIKAN_BASE = 'https://api.jikan.moe/v4';
const MIRURO_BASE = 'https://miruro.cx';
const CINEMETA_BASE = 'https://v3-cinemeta.strem.io';
const USER_AGENT =
  'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  uiLanguage: 'en',
  downloadDir: 'Downloads/Kinetix',
  maxConnectionsPerServer: 8,
  splitSegments: 8,
  globalSpeedLimitKbps: 0,
  speedLimiterEnabled: false,
  autoDownloadSubtitles: true,
  preferredSubtitleLanguages: ['fa', 'en'],
  autoStreamSubtitles: true,
  detectSystemSubtitleLanguage: true,
  streamSubtitleMode: 'multi',
  preferredAudioLanguage: 'original',
  shutdownOnComplete: false,
  realDebridApiKey: '',
  openSubtitlesApiKey: '',
  subdlApiKey: '',
  prowlarrUrl: '',
  prowlarrApiKey: '',
};

const EMPTY_REPO: KinetixRepositoryBundle = {
  schema: 'kinetix-repository-v1',
  name: 'Mobile Repository',
  version: '1.0.0',
  updatedAt: new Date().toISOString(),
  trackerSubscriptions: [],
  trackers: [],
  providers: [],
  catalogPacks: [],
  trailerIds: {},
  bilingualAliases: [],
};

// ============================================================================
// Storage Helpers (in-memory singleton cache + Preferences & localStorage mirror)
// Prevents large imported repositories (68KB+) from ever vanishing on Android.
// ============================================================================

const memoryCache = new Map<string, unknown>();

async function readJson<T>(key: string, fallback: T): Promise<T> {
  if (memoryCache.has(key)) {
    return memoryCache.get(key) as T;
  }
  // 1. Try @capacitor/preferences
  try {
    const { value } = await Preferences.get({ key });
    if (value) {
      const parsed = JSON.parse(value) as T;
      memoryCache.set(key, parsed);
      return parsed;
    }
  } catch {
    // fall through to localStorage
  }
  // 2. Fallback / mirror from localStorage
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as T;
      memoryCache.set(key, parsed);
      return parsed;
    }
  } catch {
    // ignore
  }
  return fallback;
}

async function writeJson(key: string, value: unknown): Promise<void> {
  memoryCache.set(key, value);
  const serialized = JSON.stringify(value);
  // Mirror to both localStorage and @capacitor/preferences for rock-solid persistence
  try {
    localStorage.setItem(key, serialized);
  } catch {
    // ignore quota errors on very large bundles
  }
  try {
    await Preferences.set({ key, value: serialized });
  } catch {
    // ignore
  }
}

// ============================================================================
// Native HTTP Helper (uses CapacitorHttp on Android/iOS to bypass CORS)
// ============================================================================

async function httpGetText(
  url: string,
  headers: Record<string, string> = {}
): Promise<string> {
  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.get({
      url,
      headers: { 'User-Agent': USER_AGENT, ...headers },
      responseType: 'text',
    });
    if (res.status >= 400) throw new Error(`HTTP ${res.status} from ${url}`);
    return typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
  }
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
  return res.text();
}

async function httpGetJson<T>(
  url: string,
  headers: Record<string, string> = {}
): Promise<T> {
  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.get({
      url,
      headers: { Accept: 'application/json', 'User-Agent': USER_AGENT, ...headers },
    });
    if (res.status >= 400) throw new Error(`HTTP ${res.status} from ${url}`);
    return (typeof res.data === 'string' ? JSON.parse(res.data) : res.data) as T;
  }
  const res = await fetch(url, { headers: { Accept: 'application/json', ...headers } });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
  return (await res.json()) as T;
}

async function httpPostJson<T>(
  url: string,
  body: Record<string, unknown>,
  headers: Record<string, string> = {}
): Promise<T> {
  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.post({
      url,
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...headers },
      data: body,
    });
    if (res.status >= 400) throw new Error(`HTTP ${res.status} from ${url}`);
    return (typeof res.data === 'string' ? JSON.parse(res.data) : res.data) as T;
  }
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
  return (await res.json()) as T;
}

function stripHtml(input?: string | null): string {
  if (!input) return '';
  return input
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function buildRepoSummary(repo: KinetixRepositoryBundle): RepositorySummary {
  const totalCatalogItems = repo.catalogPacks.reduce((s, p) => s + p.items.length, 0);
  return {
    totalTrackers: repo.trackers.length,
    enabledTrackers: repo.trackers.filter((t) => t.enabled).length,
    totalProviders: repo.providers.length,
    enabledProviders: repo.providers.filter((p) => p.enabled).length,
    totalCatalogPacks: repo.catalogPacks.length,
    enabledCatalogPacks: repo.catalogPacks.filter((p) => p.enabled).length,
    totalCatalogItems,
    isEmpty:
      repo.trackers.length === 0 &&
      repo.providers.length === 0 &&
      totalCatalogItems === 0,
    updatedAt: repo.updatedAt,
  };
}

// ============================================================================
// Pure AniList / Jikan / Miruro helpers for mobile
// ============================================================================

const ANILIST_QUERY = `
  query ($page: Int, $perPage: Int, $sort: [MediaSort], $status: MediaStatus, $format: MediaFormat, $genre: String, $search: String) {
    Page(page: $page, perPage: $perPage) {
      media(type: ANIME, isAdult: false, sort: $sort, status: $status, format: $format, genre: $genre, search: $search) {
        id idMal
        title { english romaji native }
        season seasonYear status format episodes duration averageScore genres
        description(asHtml: false)
        coverImage { extraLarge large }
        bannerImage
        trailer { id site }
        nextAiringEpisode { episode airingAt }
        studios(isMain: true) { nodes { name } }
      }
    }
  }
`;

function mapAniList(raw: any): AnimeTitleItem {
  return {
    id: `anilist:${raw.id}`,
    anilistId: raw.id,
    malId: raw.idMal,
    title: raw.title?.english || raw.title?.romaji || raw.title?.native || `Anime #${raw.id}`,
    romajiTitle: raw.title?.romaji || undefined,
    nativeTitle: raw.title?.native || undefined,
    year: raw.seasonYear || 0,
    season: raw.season || undefined,
    status: raw.status || 'UNKNOWN',
    format: raw.format || 'TV',
    episodes: raw.episodes ?? null,
    nextAiringEpisode: raw.nextAiringEpisode ?? null,
    rating: raw.averageScore ? Number((raw.averageScore / 10).toFixed(1)) : 0,
    duration: raw.duration || undefined,
    genres: raw.genres || [],
    studios: (raw.studios?.nodes || []).map((n: any) => n.name).filter(Boolean),
    synopsis: stripHtml(raw.description) || 'No synopsis available.',
    posterUrl: raw.coverImage?.extraLarge || raw.coverImage?.large || '',
    bannerUrl: raw.bannerImage || undefined,
    trailerYoutubeId:
      raw.trailer?.site === 'youtube' && raw.trailer.id ? raw.trailer.id : undefined,
    source: 'AniList',
  };
}

function parseMiruroSearch(html: string) {
  const startIdx = html.indexOf('items:[');
  if (startIdx === -1) return [];
  const endIdx = html.indexOf('],entityItems:', startIdx);
  const slice =
    endIdx !== -1 ? html.slice(startIdx + 7, endIdx) : html.slice(startIdx + 7, startIdx + 80000);
  return slice
    .split(/\},\s*\{id:"/)
    .map((c, idx) => (idx === 0 ? c : `{id:"${c}`))
    .map((chunk) => {
      const id = chunk.match(/id:"([^"]+)"/)?.[1];
      if (!id) return null;
      return {
        id,
        english: chunk.match(/english:"([^"]+)"/)?.[1],
        romaji: chunk.match(/romaji:"([^"]+)"/)?.[1],
        anilistId: chunk.match(/anilist:\["([^"]+)"\]/)?.[1],
        malId: chunk.match(/mal:\["([^"]+)"\]/)?.[1],
        subCount: parseInt(chunk.match(/sub:(\d+)/)?.[1] || '0', 10),
        dubCount: parseInt(chunk.match(/dub:(\d+)/)?.[1] || '0', 10),
        totalCount: parseInt(chunk.match(/episode_count:(\d+)/)?.[1] || '0', 10),
      };
    })
    .filter(Boolean) as Array<{
    id: string;
    english?: string;
    romaji?: string;
    anilistId?: string;
    malId?: string;
    subCount: number;
    dubCount: number;
    totalCount: number;
  }>;
}

function parseMiruroEpisodes(html: string): string[] {
  const nums = new Set<string>();
  const re = /(?:[,{;]number:|[.]number=)(\d+(?:\.\d+)?)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) nums.add(m[1]);
  return Array.from(nums).sort((a, b) => parseFloat(a) - parseFloat(b));
}

function parseMiruroTracks(html: string, audio: AnimeAudioMode): AnimeEpisodeSource[] {
  const tracksIdx = html.indexOf('tracks:[');
  if (tracksIdx === -1) return [];
  const configIdx = html.indexOf('],config:', tracksIdx);
  const slice =
    configIdx !== -1
      ? html.slice(tracksIdx + 8, configIdx)
      : html.slice(tracksIdx + 8, tracksIdx + 120000);
  const blocks = slice.split(/\{track:"/).slice(1).map((b) => `{track:"${b}`);
  const wanted = audio === 'dub' ? ['dub'] : ['ssub', 'sub'];
  const out: AnimeEpisodeSource[] = [];

  for (const kind of wanted) {
    const block = blocks.find((b) => b.startsWith(`{track:"${kind}"`));
    if (!block) continue;
    const provs = block.split(/\{provider:"/).slice(1).map((p) => `{provider:"${p}`);
    for (const prov of provs) {
      const provName = prov.match(/^\{provider:"([^"]+)"/)?.[1] || 'miruro';
      const srvs = prov.split(/\{server:"/).slice(1).map((s) => `{server:"${s}`);
      for (const srv of srvs) {
        const srvName = srv.match(/^\{server:"([^"]+)"/)?.[1] || provName;
        const referer = srv.match(/Referer:"([^"]+)"/)?.[1];
        const origin =
          srv.match(/Origin:"([^"]+)"/)?.[1] ||
          (referer ? referer.match(/^(https?:\/\/[^/]+)/)?.[1] : undefined);
        const streamsMatch = srv.match(/streams:\[([^\]]*)\]/);
        if (!streamsMatch) continue;
        const stObjs = streamsMatch[1]
          .split(/\},\{url:"/)
          .map((s, idx) => (idx === 0 ? s : `{url:"${s}`));
        for (const st of stObjs) {
          const url = st.match(/url:"([^"]+)"/)?.[1];
          if (!url || !/^https?:\/\//i.test(url)) continue;
          const fmt = (st.match(/format:"([^"]+)"/)?.[1] || '').toLowerCase();
          const type: 'hls' | 'mp4' | 'embed' =
            fmt.includes('hls') || /\.m3u8(\?|$)/i.test(url)
              ? 'hls'
              : fmt.includes('mp4') || /\.mp4(\?|$)/i.test(url)
              ? 'mp4'
              : 'embed';
          out.push({
            provider: `${provName} • ${srvName}`,
            url,
            quality: st.match(/quality:"([^"]+)"/)?.[1] || (type === 'hls' ? 'HLS Auto' : 'Auto'),
            type,
            referer,
            origin,
            audio,
          });
        }
      }
    }
    if (out.length > 0) break;
  }
  return out;
}

// ============================================================================
// Mobile Platform API Factory
// ============================================================================

export function createMobileKinetixApi(): KinetixElectronAPI {
  const telemetrySubs = new Set<(data: TelemetryBroadcast) => void>();

  const getTasks = async (): Promise<DownloadTaskItem[]> => {
    return readJson<DownloadTaskItem[]>(TASKS_KEY, []);
  };

  const buildSnapshot = (tasks: DownloadTaskItem[]): TelemetryBroadcast => ({
    tasks,
    globalDownloadSpeed: 0,
    globalUploadSpeed: 0,
    activeCount: tasks.filter((t) => t.status === 'active').length,
    waitingCount: tasks.filter((t) => t.status === 'waiting' || t.status === 'paused').length,
    stoppedCount: tasks.filter((t) => t.status === 'complete' || t.status === 'removed').length,
    aria2Connected: true,
  });

  const emitTasks = (tasks: DownloadTaskItem[]) => {
    const snap = buildSnapshot(tasks);
    for (const cb of telemetrySubs) cb(snap);
  };

  // Live 1s poller for embedded Android libtorrent4j engine
  let torrentPollTimer: ReturnType<typeof setInterval> | null = null;
  const ensureTorrentPoller = () => {
    if (torrentPollTimer || Capacitor.getPlatform() !== 'android') return;
    torrentPollTimer = setInterval(() => {
      void KinetixMedia.getTorrentStats()
        .then(async (res) => {
          const stats = res?.torrents || [];
          if (stats.length === 0) return;
          const byGid = new Map(stats.map((s) => [s.gid, s]));
          const tasks = await getTasks();
          let changed = false;
          const next = tasks.map((t) => {
            const st = byGid.get(t.gid);
            if (!st) return t;
            changed = true;
            const remaining = Math.max(0, st.totalLength - st.completedLength);
            const etaSeconds =
              st.downloadSpeed > 0 ? Math.round(remaining / st.downloadSpeed) : 0;
            return {
              ...t,
              fileName: st.hasMetadata && st.fileName ? st.fileName : t.fileName,
              targetDir: st.saveDir || t.targetDir,
              totalLength: st.totalLength,
              completedLength: st.completedLength,
              progress: st.progress,
              downloadSpeed: st.downloadSpeed,
              uploadSpeed: st.uploadSpeed,
              numSeeders: st.numSeeders,
              connections: st.connections,
              etaSeconds,
              status: st.status,
              subtitleStatus:
                st.status === 'complete'
                  ? 'Saved in Downloads/Kinetix'
                  : st.hasMetadata
                  ? `${st.numSeeders} seeds • ${st.connections} peers`
                  : 'Fetching metadata...',
            };
          });
          if (changed) {
            await writeJson(TASKS_KEY, next);
            let globalDown = 0;
            let globalUp = 0;
            for (const s of stats) {
              globalDown += s.downloadSpeed || 0;
              globalUp += s.uploadSpeed || 0;
            }
            const snap: TelemetryBroadcast = {
              ...buildSnapshot(next),
              globalDownloadSpeed: globalDown,
              globalUploadSpeed: globalUp,
            };
            for (const cb of telemetrySubs) cb(snap);
          }
        })
        .catch(() => {});
    }, 1000);
  };

  // Real persisted Mobile Security & App Lock state (salted SHA-256)
  interface MobileSecurityRecord {
    salt: string;
    pinHash: string | null;
    pinLength: number;
    patternHash: string | null;
    passwordHash: string | null;
    primaryMethod: 'PIN' | 'PATTERN' | 'PASSWORD';
    autoLockMinutes: number;
    lockOnMinimize: boolean;
    keepDownloadsActiveWhenLocked: boolean;
    failedAttempts: number;
    lockedUntilIso: string | null;
    lastActivityAt: number;
  }

  const DEFAULT_SECURITY: MobileSecurityRecord = {
    salt: `kx-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    pinHash: null,
    pinLength: 4,
    patternHash: null,
    passwordHash: null,
    primaryMethod: 'PIN',
    autoLockMinutes: 0,
    lockOnMinimize: false,
    keepDownloadsActiveWhenLocked: true,
    failedAttempts: 0,
    lockedUntilIso: null,
    lastActivityAt: Date.now(),
  };

  let mobileIsLocked = false;
  let mobileBootLockChecked = false;
  const lockStateSubs = new Set<(locked: boolean) => void>();

  const emitLockState = (locked: boolean) => {
    mobileIsLocked = locked;
    for (const cb of lockStateSubs) cb(locked);
  };

  const hashSecret = async (salt: string, value: string): Promise<string> => {
    const input = `${salt}::${value}`;
    try {
      if (typeof crypto !== 'undefined' && crypto.subtle) {
        const buf = await crypto.subtle.digest(
          'SHA-256',
          new TextEncoder().encode(input)
        );
        return Array.from(new Uint8Array(buf))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
      }
    } catch {
      // fall through
    }
    // Lightweight fallback hash for non-secure contexts
    let h = 2166136261;
    for (let i = 0; i < input.length; i++) {
      h ^= input.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return `fnv-${(h >>> 0).toString(16)}`;
  };

  const readSec = async (): Promise<MobileSecurityRecord> => {
    const stored = await readJson<Partial<MobileSecurityRecord>>(SECURITY_KEY, {});
    return { ...DEFAULT_SECURITY, ...stored, salt: stored.salt || DEFAULT_SECURITY.salt };
  };

  const writeSec = async (rec: MobileSecurityRecord): Promise<void> => {
    await writeJson(SECURITY_KEY, rec);
  };

  const pickPrimary = (rec: MobileSecurityRecord): 'PIN' | 'PATTERN' | 'PASSWORD' => {
    if (rec.primaryMethod === 'PIN' && rec.pinHash) return 'PIN';
    if (rec.primaryMethod === 'PATTERN' && rec.patternHash) return 'PATTERN';
    if (rec.primaryMethod === 'PASSWORD' && rec.passwordHash) return 'PASSWORD';
    if (rec.pinHash) return 'PIN';
    if (rec.patternHash) return 'PATTERN';
    if (rec.passwordHash) return 'PASSWORD';
    return 'PIN';
  };

  const toSecurityStatus = async (rec?: MobileSecurityRecord): Promise<SecurityStatus> => {
    const r = rec || (await readSec());
    const s = await readJson<AppSettings>(SETTINGS_KEY, DEFAULT_SETTINGS);
    const enabled = Boolean(r.pinHash || r.patternHash || r.passwordHash);
    if (!mobileBootLockChecked) {
      mobileBootLockChecked = true;
      if (enabled) mobileIsLocked = true;
    }
    if (!enabled) mobileIsLocked = false;
    return {
      enabled,
      locked: enabled && mobileIsLocked,
      primaryMethod: pickPrimary(r),
      hasPin: Boolean(r.pinHash),
      pinLength: r.pinLength || 4,
      hasPattern: Boolean(r.patternHash),
      hasPassword: Boolean(r.passwordHash),
      biometricEnabled: false,
      biometric: {
        available: false,
        label: Capacitor.getPlatform() === 'ios' ? 'Face ID / Touch ID' : 'Device Biometric',
        platform: Capacitor.getPlatform(),
      },
      autoLockMinutes: r.autoLockMinutes || 0,
      lockOnMinimize: Boolean(r.lockOnMinimize),
      lockOnSystemSleep: false,
      keepDownloadsActiveWhenLocked: r.keepDownloadsActiveWhenLocked !== false,
      vaultEncrypted: false,
      vaultMethods: [],
      safeStorageAvailable: false,
      failedAttempts: r.failedAttempts || 0,
      lockedUntilIso: r.lockedUntilIso || null,
      uiLanguage: s.uiLanguage || 'en',
      theme: s.theme || 'dark',
    };
  };

  const mobileSecurityStatus = async (): Promise<SecurityStatus> => toSecurityStatus();

  const discoverCinemeta = async (
    category: DiscoverCategory,
    page = 1
  ): Promise<MediaSearchItem[]> => {
    const type = category === 'series' ? 'series' : 'movie';
    const skip = Math.max(0, (Math.floor(page) - 1) * 20);
    const url =
      skip > 0
        ? `${CINEMETA_BASE}/catalog/${type}/top/skip=${skip}.json`
        : `${CINEMETA_BASE}/catalog/${type}/top.json`;
    try {
      const data = await httpGetJson<{ metas?: any[] }>(url);
      return (data.metas || []).slice(0, 20).map((m) => ({
        id: m.id,
        imdbId: m.id,
        title: m.name || 'Untitled',
        year: parseInt(String(m.releaseInfo || m.year || '0'), 10) || 0,
        type: type as MediaType,
        rating: parseFloat(String(m.imdbRating || '0')) || 0,
        posterUrl: m.poster || '',
        backdropUrl: m.background || undefined,
        synopsis: m.description || '',
        genres: m.genres || [],
        releases: [],
        needsReleaseFetch: true,
      }));
    } catch {
      return [];
    }
  };

  const getEnabledCatalogItems = async (
    category?: DiscoverCategory
  ): Promise<MediaSearchItem[]> => {
    const repo = await readJson<KinetixRepositoryBundle>(REPO_KEY, EMPTY_REPO);
    const items: MediaSearchItem[] = [];
    for (const pack of repo.catalogPacks || []) {
      if (!pack.enabled) continue;
      if (category === 'iranian' && pack.region !== 'iranian') continue;
      if (category === 'opensource' && pack.region !== 'opensource') continue;
      if (
        category === 'international' &&
        pack.region !== 'international' &&
        pack.region !== 'iranian'
      ) {
        continue;
      }
      for (const it of pack.items || []) {
        if (category === 'movies' && it.type !== 'movie') continue;
        if (category === 'series' && it.type !== 'series') continue;
        items.push({ ...it, region: it.region || pack.region });
      }
    }
    return items;
  };

  const fetchTorrentioReleases = async (
    imdbId: string,
    type: MediaType,
    season?: number,
    episode?: number
  ): Promise<MediaRelease[]> => {
    if (!imdbId.startsWith('tt')) return [];
    const path =
      type === 'series'
        ? `series/${imdbId}:${season || 1}:${episode || 1}.json`
        : `movie/${imdbId}.json`;
    try {
      const repo = await readJson<KinetixRepositoryBundle>(REPO_KEY, EMPTY_REPO);
      const customBase = repo.providers.find(
        (p) => p.enabled && p.kind === 'torrentio' && p.baseUrl
      )?.baseUrl;
      const base = (customBase || 'https://torrentio.strem.fun').replace(/\/+$/, '');
      const data = await httpGetJson<{ streams?: Array<{ name?: string; title?: string; infoHash?: string }> }>(
        `${base}/stream/${path}`
      );
      const trackers = repo.trackers
        .filter((t) => t.enabled)
        .slice(0, 8)
        .map((t) => `&tr=${encodeURIComponent(t.url)}`)
        .join('');

      return (data.streams || [])
        .filter((s) => s.infoHash)
        .slice(0, 18)
        .map((s, idx) => {
          const rawTitle = (s.title || s.name || `Release ${idx + 1}`).split('\n')[0];
          const qualityMatch = rawTitle.match(/\b(2160p|4k|1080p|720p|480p)\b/i);
          const qRaw = (qualityMatch?.[1] || 'Unknown').toLowerCase();
          const quality = qRaw === '4k' ? '2160p' : (qRaw as MediaRelease['quality']);
          const seedsMatch = (s.title || '').match(/👤\s*(\d+)/);
          const sizeMatch = (s.title || '').match(/💾\s*([\d.]+\s*[GMK]B)/i);
          const seeds = seedsMatch ? parseInt(seedsMatch[1], 10) : 0;
          const dn = encodeURIComponent(rawTitle);
          return {
            id: `tor-${s.infoHash}-${idx}`,
            title: rawTitle,
            quality: ['2160p', '1080p', '720p', '480p'].includes(quality)
              ? quality
              : 'Unknown',
            source: /bluray/i.test(rawTitle)
              ? 'BluRay'
              : /web-?dl/i.test(rawTitle)
              ? 'WEB-DL'
              : 'WEBRip',
            releaseGroup: s.name?.split('\n')[0] || 'Torrentio',
            sizeBytes: 0,
            sizeFormatted: sizeMatch?.[1] || '—',
            seeds,
            peers: 0,
            infoHash: s.infoHash,
            magnetUri: `magnet:?xt=urn:btih:${s.infoHash}&dn=${dn}${trackers}`,
            provider: 'Torrentio',
            imdbId,
          };
        });
    } catch {
      return [];
    }
  };

  const fetchYtsReleases = async (queryOrImdb: string): Promise<MediaRelease[]> => {
    try {
      const data = await httpGetJson<{
        data?: { movies?: Array<{ title_long?: string; imdb_code?: string; torrents?: any[] }> };
      }>(
        `https://yts.mx/api/v2/list_movies.json?query_term=${encodeURIComponent(
          queryOrImdb
        )}&limit=3`
      );
      const out: MediaRelease[] = [];
      for (const m of data.data?.movies || []) {
        for (const t of m.torrents || []) {
          if (!t.hash) continue;
          const dn = encodeURIComponent(`${m.title_long || queryOrImdb} ${t.quality}`);
          out.push({
            id: `yts-${t.hash}`,
            title: `${m.title_long || queryOrImdb} [${t.quality}] [${t.type || 'web'}]`,
            quality: ['2160p', '1080p', '720p', '480p'].includes(t.quality)
              ? t.quality
              : '1080p',
            source: t.type === 'bluray' ? 'BluRay' : 'WEB-DL',
            releaseGroup: 'YTS',
            sizeBytes: t.size_bytes || 0,
            sizeFormatted: t.size || '—',
            seeds: t.seeds || 0,
            peers: t.peers || 0,
            infoHash: t.hash,
            magnetUri: `magnet:?xt=urn:btih:${t.hash}&dn=${dn}`,
            torrentUrl: t.url,
            provider: 'YTS',
            imdbId: m.imdb_code,
          });
        }
      }
      return out;
    } catch {
      return [];
    }
  };

  const startNativeDownload = async (task: DownloadTaskItem): Promise<void> => {
    const url = task.sourceUrl || task.filePath;
    if (!url) return;

    if (url.startsWith('magnet:')) {
      if (Capacitor.getPlatform() === 'android') {
        try {
          // Use embedded standalone libtorrent4j engine — zero external apps required!
          const res = await KinetixMedia.addTorrent({ gid: task.gid, magnetUri: url });
          ensureTorrentPoller();
          const list = await getTasks();
          const active = list.map((t) =>
            t.gid === task.gid
              ? {
                  ...t,
                  status: 'active' as const,
                  targetDir: res.saveDir || t.targetDir,
                  errorMessage: undefined,
                  subtitleStatus: 'Connecting DHT & peers...',
                }
              : t
          );
          await writeJson(TASKS_KEY, active);
          emitTasks(active);
        } catch (err) {
          const list = await getTasks();
          const failed = list.map((t) =>
            t.gid === task.gid
              ? {
                  ...t,
                  status: 'error' as const,
                  errorMessage:
                    err instanceof Error ? err.message : 'Embedded torrent engine error.',
                  subtitleStatus: 'Engine Error',
                }
              : t
          );
          await writeJson(TASKS_KEY, failed);
          emitTasks(failed);
        }
      } else {
        window.location.href = url;
      }
      return;
    }

    if (!Capacitor.isNativePlatform() || !/^https?:\/\//i.test(url)) {
      return;
    }

    const safeName = (task.fileName || `download-${Date.now()}`)
      .replace(/[^\w.\-() ]+/g, '_')
      .slice(0, 120);
    const destPath = `Kinetix/${safeName}`;
    let listenerHandle: { remove: () => Promise<void> } | null = null;
    let lastUpdate = 0;

    try {
      await Filesystem.mkdir({
        path: 'Kinetix',
        directory: Directory.Data,
        recursive: true,
      }).catch(() => {});

      listenerHandle = await Filesystem.addListener('progress', (ev) => {
        const now = Date.now();
        if (now - lastUpdate < 350 && ev.bytes < ev.contentLength) return;
        lastUpdate = now;
        void getTasks().then((list) => {
          const updated = list.map((t) =>
            t.gid === task.gid
              ? {
                  ...t,
                  status: 'active' as const,
                  completedLength: ev.bytes || 0,
                  totalLength: ev.contentLength || t.totalLength,
                  progress:
                    ev.contentLength > 0
                      ? Math.min(100, (ev.bytes / ev.contentLength) * 100)
                      : t.progress,
                }
              : t
          );
          emitTasks(updated);
        });
      });

      void Filesystem.downloadFile({
        url,
        path: destPath,
        directory: Directory.Data,
        progress: true,
      })
        .then(async (res) => {
          let finalPath = res.path || destPath;
          let savedLabel = 'Saved in App Data/Kinetix';
          if (Capacitor.getPlatform() === 'android' && res.path) {
            try {
              const exported = await KinetixMedia.exportToDownloads({
                path: res.path,
                fileName: safeName,
              });
              if (exported?.ok) {
                finalPath = exported.location || finalPath;
                savedLabel = 'Saved in Downloads/Kinetix';
              }
            } catch {
              // keep app-data path if export fails
            }
          }
          const list = await getTasks();
          const done = list.map((t) =>
            t.gid === task.gid
              ? {
                  ...t,
                  status: 'complete' as const,
                  progress: 100,
                  downloadSpeed: 0,
                  filePath: finalPath,
                  targetDir: 'Downloads/Kinetix',
                  subtitleStatus: savedLabel,
                }
              : t
          );
          await writeJson(TASKS_KEY, done);
          emitTasks(done);
        })
        .catch(async (err) => {
          const list = await getTasks();
          const failed = list.map((t) =>
            t.gid === task.gid
              ? {
                  ...t,
                  status: 'error' as const,
                  downloadSpeed: 0,
                  errorMessage: err instanceof Error ? err.message : 'Download failed',
                  subtitleStatus: 'Error — Tap Open',
                }
              : t
          );
          await writeJson(TASKS_KEY, failed);
          emitTasks(failed);
        })
        .finally(() => {
          void listenerHandle?.remove();
        });
    } catch (err) {
      void listenerHandle?.remove();
      const list = await getTasks();
      const failed = list.map((t) =>
        t.gid === task.gid
          ? {
              ...t,
              status: 'error' as const,
              errorMessage: err instanceof Error ? err.message : 'Download failed',
            }
          : t
      );
      await writeJson(TASKS_KEY, failed);
      emitTasks(failed);
    }
  };

  return {
    addDownload: async (payload: AddDownloadPayload) => {
      const tasks = await getTasks();
      const safeName = (payload.fileName || payload.urlOrMagnet.split('/').pop() || 'download')
        .replace(/[^\w.\-() ]+/g, '_')
        .slice(0, 120);
      const isMagnet = payload.urlOrMagnet.startsWith('magnet:');
      const task: DownloadTaskItem = {
        gid: `mob-${Date.now()}`,
        fileName: safeName,
        filePath: payload.urlOrMagnet,
        targetDir: 'App Data/Kinetix',
        type: isMagnet ? 'TORRENT' : 'HTTP',
        status: isMagnet ? 'waiting' : 'active',
        totalLength: payload.totalSizeHint || 0,
        completedLength: 0,
        progress: 0,
        downloadSpeed: 0,
        uploadSpeed: 0,
        etaSeconds: 0,
        connections: 0,
        numSeeders: 0,
        bitfield: '',
        chunks: [],
        speedHistory: [],
        peers: [],
        trackers: [],
        imdbId: payload.imdbId,
        releaseTitle: payload.releaseTitle,
        autoSubtitles: Boolean(payload.autoSubtitles),
        subtitleLanguages: payload.subtitleLanguages || ['en'],
        subtitleStatus: isMagnet ? 'Opening Torrent App...' : 'Downloading...',
        savedSubtitles: [],
        addedAt: Date.now(),
        sourceUrl: payload.urlOrMagnet,
      };
      const initialList = [task, ...tasks];
      await writeJson(TASKS_KEY, initialList);
      emitTasks(initialList);
      void startNativeDownload(task);
      return task;
    },
    pauseDownload: async (gid) => {
      if (Capacitor.getPlatform() === 'android') {
        await KinetixMedia.pauseTorrent({ gid }).catch(() => {});
      }
      const next = (await getTasks()).map((t) =>
        t.gid === gid ? { ...t, status: 'paused' as const, downloadSpeed: 0 } : t
      );
      await writeJson(TASKS_KEY, next);
      emitTasks(next);
      return true;
    },
    resumeDownload: async (gid) => {
      const tasks = await getTasks();
      const target = tasks.find((t) => t.gid === gid);
      if (!target) return false;
      const updatedTask: DownloadTaskItem = {
        ...target,
        status: 'active',
        errorMessage: undefined,
        subtitleStatus:
          target.type === 'TORRENT' ? 'Connecting DHT & peers...' : 'Downloading...',
      };
      const next = tasks.map((t) => (t.gid === gid ? updatedTask : t));
      await writeJson(TASKS_KEY, next);
      emitTasks(next);
      if (target.type === 'TORRENT' && Capacitor.getPlatform() === 'android') {
        const res = await KinetixMedia.resumeTorrent({ gid }).catch(() => ({ ok: false }));
        if (res.ok) {
          ensureTorrentPoller();
          return true;
        }
      }
      void startNativeDownload(updatedTask);
      return true;
    },
    pauseAllDownloads: async () => {
      const next = (await getTasks()).map((t) =>
        t.status === 'active' || t.status === 'waiting'
          ? { ...t, status: 'paused' as const, downloadSpeed: 0 }
          : t
      );
      await writeJson(TASKS_KEY, next);
      emitTasks(next);
      return true;
    },
    resumeAllDownloads: async () => {
      const next = (await getTasks()).map((t) =>
        t.status === 'paused' ? { ...t, status: 'waiting' as const } : t
      );
      await writeJson(TASKS_KEY, next);
      emitTasks(next);
      return true;
    },
    removeDownload: async (gid, deleteFiles) => {
      if (Capacitor.getPlatform() === 'android') {
        await KinetixMedia.removeTorrent({ gid, deleteFiles }).catch(() => {});
      }
      const next = (await getTasks()).filter((t) => t.gid !== gid);
      await writeJson(TASKS_KEY, next);
      emitTasks(next);
      return true;
    },
    clearCompletedDownloads: async () => {
      const next = (await getTasks()).filter((t) => t.status !== 'complete');
      await writeJson(TASKS_KEY, next);
      emitTasks(next);
      return true;
    },
    setSpeedLimit: async () => true,
    getDownloads: async () => buildSnapshot(await getTasks()),

    searchMedia: async (query: string) => {
      const q = query.trim().toLowerCase();
      const repoItems = await getEnabledCatalogItems();
      const localMatches = repoItems.filter(
        (it) =>
          it.title.toLowerCase().includes(q) ||
          (it.nativeTitle || '').toLowerCase().includes(q) ||
          (it.synopsis || '').toLowerCase().includes(q) ||
          it.genres.some((g) => g.toLowerCase().includes(q))
      );

      let remote: MediaSearchItem[] = [];
      try {
        const firstChar = q.length > 0 ? q[0].replace(/[^a-z0-9]/, '_') : '_';
        const imdbSugUrl = `https://v3.sg.media-imdb.com/suggestion/${encodeURIComponent(
          firstChar
        )}/${encodeURIComponent(q)}.json`;

        const [movies, series, imdbSug] = await Promise.all([
          httpGetJson<{ metas?: any[] }>(
            `${CINEMETA_BASE}/catalog/movie/top/search=${encodeURIComponent(query)}.json`
          ).catch(() => ({ metas: [] })),
          httpGetJson<{ metas?: any[] }>(
            `${CINEMETA_BASE}/catalog/series/top/search=${encodeURIComponent(query)}.json`
          ).catch(() => ({ metas: [] })),
          q.length >= 2
            ? httpGetJson<{ d?: any[] }>(imdbSugUrl).catch(() => ({ d: [] }))
            : Promise.resolve({ d: [] }),
        ]);

        const sugItems: any[] = (imdbSug.d || [])
          .filter((d) => typeof d?.id === 'string' && d.id.startsWith('tt') && d.l)
          .filter((d) => {
            const kind = String(d.q || '').toLowerCase();
            return !kind || /feature|tv|movie|series|mini|short|special/.test(kind);
          })
          .map((d) => ({
            id: d.id,
            name: d.l,
            year: d.y || 0,
            type: /tv|series|mini/.test(String(d.q || '').toLowerCase()) ? 'series' : 'movie',
            poster: d.i?.imageUrl || '',
            description: d.s ? `Starring ${d.s}` : '',
            genres: [],
          }));

        const merged = [
          ...(movies.metas || []),
          ...(series.metas || []),
          ...sugItems,
        ];
        remote = merged.slice(0, 24).map((m) => ({
          id: m.id,
          imdbId: m.id,
          title: m.name || 'Untitled',
          year: parseInt(String(m.releaseInfo || m.year || '0'), 10) || 0,
          type: (m.type === 'series' ? 'series' : 'movie') as MediaType,
          rating: parseFloat(String(m.imdbRating || '0')) || 0,
          posterUrl: m.poster || '',
          synopsis: m.description || '',
          genres: m.genres || [],
          releases: [],
          needsReleaseFetch: true,
        }));
      } catch {
        // keep localMatches
      }

      const seen = new Set<string>();
      return [...localMatches, ...remote].filter((it) => {
        const key = it.imdbId || it.id;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    },
    discoverMedia: async (category = 'trending', _forceRefresh = false, page = 1) => {
      const safePage = Math.max(1, Math.floor(page));
      const [localItems, remoteItems] = await Promise.all([
        safePage === 1 ? getEnabledCatalogItems(category) : Promise.resolve([]),
        category === 'iranian' || category === 'opensource'
          ? Promise.resolve([] as MediaSearchItem[])
          : discoverCinemeta(category, safePage),
      ]);
      const seen = new Set<string>();
      return [...localItems, ...remoteItems].filter((it) => {
        const key = it.imdbId || it.id;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    },
    fetchMediaReleases: async (imdbId: string, type: MediaType, title?: string) => {
      // Check imported catalog items first for direct/pre-bundled releases
      const repoItems = await getEnabledCatalogItems();
      const local = repoItems.find((i) => i.imdbId === imdbId);
      if (local && local.releases.length > 0) return local.releases;

      const [tor, yts] = await Promise.all([
        fetchTorrentioReleases(imdbId, type),
        type === 'movie' ? fetchYtsReleases(imdbId || title || '') : Promise.resolve([]),
      ]);
      const seen = new Set<string>();
      return [...tor, ...yts].filter((r) => {
        const key = r.infoHash || r.directUrl || r.id;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    },
    fetchEpisodeReleases: async (imdbId: string, season: number, episode: number) =>
      fetchTorrentioReleases(imdbId, 'series', season, episode),
    getMediaPreview: async (item: MediaSearchItem): Promise<MediaPreviewInfo> => ({
      imdbId: item.imdbId,
      title: item.title,
      nativeTitle: item.nativeTitle,
      year: item.year,
      rating: item.rating,
      runtime: item.runtime,
      director: item.director,
      cast: item.cast || [],
      genres: item.genres,
      synopsis: item.synopsis,
      posterUrl: item.posterUrl,
      backdropUrl: item.backdropUrl,
      trailers: [
        ...(item.previewVideoUrl
          ? [{ title: 'Direct Video Trial', directVideoUrl: item.previewVideoUrl, type: 'direct' as const }]
          : []),
        ...(item.trailerYoutubeId
          ? [{ title: 'Official Trailer', youtubeId: item.trailerYoutubeId, type: 'youtube' as const }]
          : []),
      ],
      license: item.license,
      totalSeasons: item.totalSeasons,
    }),
    probeDirectUrl: async (url: string) => ({
      url,
      filename: url.split('/').pop() || 'file',
      sizeBytes: 0,
      sizeFormatted: 'Unknown',
      contentType: 'application/octet-stream',
      acceptRanges: true,
      isMagnet: url.startsWith('magnet:'),
      isTorrent: /\.torrent(\?|$)/i.test(url),
    }),
    resolveRealDebrid: async (magnetOrUrl: string) => {
      const settings = await readJson<AppSettings>(SETTINGS_KEY, DEFAULT_SETTINGS);
      const apiKey = (settings.realDebridApiKey || '').trim();
      if (!apiKey) {
        throw new Error(
          'Real-Debrid API key is not configured. Open Settings -> Pro Integrations to add your key.'
        );
      }

      const baseUrl = 'https://api.real-debrid.com/rest/1.0';
      const rdPostForm = async <T>(path: string, form: Record<string, string>): Promise<T> => {
        const body = new URLSearchParams(form).toString();
        const url = `${baseUrl}${path}`;
        const headers = {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        };
        if (Capacitor.isNativePlatform()) {
          const res = await CapacitorHttp.post({ url, headers, data: body });
          if (res.status >= 400) {
            throw new Error(`Real-Debrid request failed (${res.status})`);
          }
          return (typeof res.data === 'string' ? JSON.parse(res.data) : res.data) as T;
        }
        const res = await fetch(url, { method: 'POST', headers, body });
        if (!res.ok) {
          throw new Error(`Real-Debrid request failed (${res.status})`);
        }
        return (await res.json()) as T;
      };

      const unrestrict = async (link: string) => {
        const data = await rdPostForm<{
          download: string;
          filename?: string;
          filesize?: number;
        }>('/unrestrict/link', { link });
        return {
          directUrl: data.download,
          filename: data.filename || 'debrid-video.mp4',
          sizeBytes: Number(data.filesize) || 0,
        };
      };

      if (magnetOrUrl.startsWith('magnet:?')) {
        const added = await rdPostForm<{ id: string }>('/torrents/addMagnet', {
          magnet: magnetOrUrl,
        });
        await rdPostForm<unknown>(`/torrents/selectFiles/${added.id}`, {
          files: 'all',
        });
        const info = await httpGetJson<{ links?: string[] }>(
          `${baseUrl}/torrents/info/${added.id}`,
          { Authorization: `Bearer ${apiKey}` }
        );
        const firstLink = info.links?.[0];
        if (!firstLink) {
          throw new Error(
            'Real-Debrid is caching this torrent on remote servers. Please retry once cached.'
          );
        }
        return unrestrict(firstLink);
      }

      return unrestrict(magnetOrUrl);
    },
    startTorrentStream: async () => {
      throw new Error(
        'Local P2P instant streaming is currently available on Desktop. On mobile, configure Real-Debrid or use direct HTTP links.'
      );
    },
    getTorrentStreamStatus: async (streamId: string) => ({
      streamId,
      ready: false,
      state: 'error' as const,
      fileName: '',
      totalLength: 0,
      completedLength: 0,
      progress: 0,
      downloadSpeed: 0,
      numSeeders: 0,
      url: '',
      error: 'Local P2P instant streaming is currently available on Desktop.',
    }),
    stopTorrentStream: async () => false,

    searchSubtitles: async () => [],
    downloadSubtitle: async (): Promise<SavedSubtitleInfo> => {
      throw new Error('Side-by-side subtitle saving is handled by the desktop engine.');
    },

    getSettings: async () => readJson<AppSettings>(SETTINGS_KEY, DEFAULT_SETTINGS),
    updateSettings: async (partial) => {
      const current = await readJson<AppSettings>(SETTINGS_KEY, DEFAULT_SETTINGS);
      const next = { ...current, ...partial };
      await writeJson(SETTINGS_KEY, next);
      return next;
    },
    openFolder: async (filePathOrDir?: string) => {
      if (Capacitor.getPlatform() === 'android') {
        try {
          const res = await KinetixMedia.openFileOrFolder({ path: filePathOrDir || '' });
          return Boolean(res?.ok);
        } catch {
          return false;
        }
      }
      return false;
    },
    selectFolder: async () => null,
    openExternal: async (url: string) => {
      try {
        if (Capacitor.isNativePlatform()) {
          await Browser.open({ url });
        } else {
          window.open(url, '_blank', 'noopener,noreferrer');
        }
        return true;
      } catch {
        return false;
      }
    },

    getRepository: async () => readJson<KinetixRepositoryBundle>(REPO_KEY, EMPTY_REPO),
    getRepositorySummary: async () =>
      buildRepoSummary(await readJson<KinetixRepositoryBundle>(REPO_KEY, EMPTY_REPO)),
    importRepositoryText: async (raw: string, mode: RepositoryImportMode) => {
      const parsed = JSON.parse(raw) as KinetixRepositoryBundle;
      const current = await readJson<KinetixRepositoryBundle>(REPO_KEY, EMPTY_REPO);
      const next: KinetixRepositoryBundle =
        mode === 'replace'
          ? {
              ...EMPTY_REPO,
              ...parsed,
              updatedAt: new Date().toISOString(),
            }
          : {
              ...current,
              updatedAt: new Date().toISOString(),
              trackers: [...current.trackers, ...(parsed.trackers || [])],
              providers: [...current.providers, ...(parsed.providers || [])],
              catalogPacks: [...current.catalogPacks, ...(parsed.catalogPacks || [])],
            };
      await writeJson(REPO_KEY, next);
      const summary = buildRepoSummary(next);
      const res: RepositoryImportResult = {
        addedTrackers: parsed.trackers?.length || 0,
        addedProviders: parsed.providers?.length || 0,
        addedCatalogPacks: parsed.catalogPacks?.length || 0,
        addedCatalogItems: (parsed.catalogPacks || []).reduce((s, p) => s + p.items.length, 0),
        formatDetected: 'kinetix-json',
        summary,
      };
      return res;
    },
    importRepositoryFromFile: async () => null,
    importRepositoryFromUrl: async (url: string, mode: RepositoryImportMode) => {
      const text = await httpGetText(url);
      const parsed = JSON.parse(text) as KinetixRepositoryBundle;
      const current = await readJson<KinetixRepositoryBundle>(REPO_KEY, EMPTY_REPO);
      const next: KinetixRepositoryBundle =
        mode === 'replace'
          ? {
              ...EMPTY_REPO,
              ...parsed,
              updatedAt: new Date().toISOString(),
            }
          : {
              ...current,
              updatedAt: new Date().toISOString(),
              trackers: [...current.trackers, ...(parsed.trackers || [])],
              providers: [...current.providers, ...(parsed.providers || [])],
              catalogPacks: [...current.catalogPacks, ...(parsed.catalogPacks || [])],
            };
      await writeJson(REPO_KEY, next);
      return {
        addedTrackers: parsed.trackers?.length || 0,
        addedProviders: parsed.providers?.length || 0,
        addedCatalogPacks: parsed.catalogPacks?.length || 0,
        addedCatalogItems: (parsed.catalogPacks || []).reduce((s, p) => s + p.items.length, 0),
        formatDetected: 'kinetix-json' as const,
        summary: buildRepoSummary(next),
      };
    },
    exportRepositoryToFile: async () => null,
    exportRepositoryText: async (_opts: RepositoryExportOptions) =>
      JSON.stringify(await readJson<KinetixRepositoryBundle>(REPO_KEY, EMPTY_REPO), null, 2),
    addTracker: async (url: string, source?: string) => {
      const repo = await readJson<KinetixRepositoryBundle>(REPO_KEY, EMPTY_REPO);
      repo.trackers.push({ url, enabled: true, source });
      await writeJson(REPO_KEY, repo);
      return repo;
    },
    toggleTracker: async (url: string, enabled: boolean) => {
      const repo = await readJson<KinetixRepositoryBundle>(REPO_KEY, EMPTY_REPO);
      repo.trackers = repo.trackers.map((t) => (t.url === url ? { ...t, enabled } : t));
      await writeJson(REPO_KEY, repo);
      return repo;
    },
    removeTracker: async (url: string) => {
      const repo = await readJson<KinetixRepositoryBundle>(REPO_KEY, EMPTY_REPO);
      repo.trackers = repo.trackers.filter((t) => t.url !== url);
      await writeJson(REPO_KEY, repo);
      return repo;
    },
    syncTrackerSubscription: async () => ({
      addedTrackers: 0,
      addedProviders: 0,
      addedCatalogPacks: 0,
      addedCatalogItems: 0,
      formatDetected: 'tracker-list',
      summary: buildRepoSummary(await readJson<KinetixRepositoryBundle>(REPO_KEY, EMPTY_REPO)),
    }),
    upsertProvider: async (provider: ProviderEndpointConfig) => {
      const repo = await readJson<KinetixRepositoryBundle>(REPO_KEY, EMPTY_REPO);
      repo.providers = [...repo.providers.filter((p) => p.id !== provider.id), provider];
      await writeJson(REPO_KEY, repo);
      return repo;
    },
    toggleProvider: async (id: string, enabled: boolean) => {
      const repo = await readJson<KinetixRepositoryBundle>(REPO_KEY, EMPTY_REPO);
      repo.providers = repo.providers.map((p) => (p.id === id ? { ...p, enabled } : p));
      await writeJson(REPO_KEY, repo);
      return repo;
    },
    removeProvider: async (id: string) => {
      const repo = await readJson<KinetixRepositoryBundle>(REPO_KEY, EMPTY_REPO);
      repo.providers = repo.providers.filter((p) => p.id !== id);
      await writeJson(REPO_KEY, repo);
      return repo;
    },
    toggleCatalogPack: async (id: string, enabled: boolean) => {
      const repo = await readJson<KinetixRepositoryBundle>(REPO_KEY, EMPTY_REPO);
      repo.catalogPacks = repo.catalogPacks.map((p) => (p.id === id ? { ...p, enabled } : p));
      await writeJson(REPO_KEY, repo);
      return repo;
    },
    removeCatalogPack: async (id: string) => {
      const repo = await readJson<KinetixRepositoryBundle>(REPO_KEY, EMPTY_REPO);
      repo.catalogPacks = repo.catalogPacks.filter((p) => p.id !== id);
      await writeJson(REPO_KEY, repo);
      return repo;
    },
    addCustomCatalogItem: async (packId: string, item: MediaSearchItem) => {
      const repo = await readJson<KinetixRepositoryBundle>(REPO_KEY, EMPTY_REPO);
      repo.catalogPacks = repo.catalogPacks.map((p) =>
        p.id === packId ? { ...p, items: [...p.items, item] } : p
      );
      await writeJson(REPO_KEY, repo);
      return repo;
    },
    clearRepository: async () => {
      await writeJson(REPO_KEY, EMPTY_REPO);
      return EMPTY_REPO;
    },

    security: {
      getStatus: mobileSecurityStatus,
      setPin: async (pin: string) => {
        const clean = (pin || '').trim();
        if (!/^\d{4,8}$/.test(clean)) {
          throw new Error('PIN must be 4 to 8 digits.');
        }
        const rec = await readSec();
        rec.pinHash = await hashSecret(rec.salt, clean);
        rec.pinLength = clean.length;
        rec.primaryMethod = 'PIN';
        rec.failedAttempts = 0;
        rec.lockedUntilIso = null;
        await writeSec(rec);
        return toSecurityStatus(rec);
      },
      removePin: async () => {
        const rec = await readSec();
        rec.pinHash = null;
        rec.primaryMethod = pickPrimary(rec);
        await writeSec(rec);
        return toSecurityStatus(rec);
      },
      setPattern: async (pattern: number[]) => {
        if (!Array.isArray(pattern) || pattern.length < 4) {
          throw new Error('Pattern must connect at least 4 dots.');
        }
        const rec = await readSec();
        rec.patternHash = await hashSecret(rec.salt, pattern.join('-'));
        if (!rec.pinHash) rec.primaryMethod = 'PATTERN';
        rec.failedAttempts = 0;
        rec.lockedUntilIso = null;
        await writeSec(rec);
        return toSecurityStatus(rec);
      },
      removePattern: async () => {
        const rec = await readSec();
        rec.patternHash = null;
        rec.primaryMethod = pickPrimary(rec);
        await writeSec(rec);
        return toSecurityStatus(rec);
      },
      setPassword: async (password: string) => {
        if (!password || password.length < 4) {
          throw new Error('Password must be at least 4 characters.');
        }
        const rec = await readSec();
        rec.passwordHash = await hashSecret(rec.salt, password);
        if (!rec.pinHash && !rec.patternHash) rec.primaryMethod = 'PASSWORD';
        rec.failedAttempts = 0;
        rec.lockedUntilIso = null;
        await writeSec(rec);
        return toSecurityStatus(rec);
      },
      removePassword: async () => {
        const rec = await readSec();
        rec.passwordHash = null;
        rec.primaryMethod = pickPrimary(rec);
        await writeSec(rec);
        return toSecurityStatus(rec);
      },
      updatePolicy: async (patch) => {
        const rec = await readSec();
        if (patch.primaryMethod) rec.primaryMethod = patch.primaryMethod;
        if (typeof patch.autoLockMinutes === 'number') rec.autoLockMinutes = patch.autoLockMinutes;
        if (typeof patch.lockOnMinimize === 'boolean') rec.lockOnMinimize = patch.lockOnMinimize;
        if (typeof patch.keepDownloadsActiveWhenLocked === 'boolean') {
          rec.keepDownloadsActiveWhenLocked = patch.keepDownloadsActiveWhenLocked;
        }
        await writeSec(rec);
        return toSecurityStatus(rec);
      },
      setVaultEncrypted: async () => toSecurityStatus(),
      disableLock: async () => {
        const rec = await readSec();
        rec.pinHash = null;
        rec.patternHash = null;
        rec.passwordHash = null;
        rec.failedAttempts = 0;
        rec.lockedUntilIso = null;
        await writeSec(rec);
        emitLockState(false);
        return toSecurityStatus(rec);
      },
      lockNow: async () => {
        const rec = await readSec();
        if (rec.pinHash || rec.patternHash || rec.passwordHash) {
          emitLockState(true);
        }
        return toSecurityStatus(rec);
      },
      unlock: async (method, value) => {
        const rec = await readSec();
        if (rec.lockedUntilIso) {
          const until = new Date(rec.lockedUntilIso).getTime();
          if (Date.now() < until) {
            return {
              ok: false,
              error: 'Too many attempts. Please wait a moment.',
              failedAttempts: rec.failedAttempts,
              lockedUntilIso: rec.lockedUntilIso,
            };
          }
          rec.lockedUntilIso = null;
        }
        const expected =
          method === 'PIN'
            ? rec.pinHash
            : method === 'PATTERN'
            ? rec.patternHash
            : rec.passwordHash;
        const candidate = await hashSecret(rec.salt, value);
        if (expected && candidate === expected) {
          rec.failedAttempts = 0;
          rec.lockedUntilIso = null;
          rec.lastActivityAt = Date.now();
          await writeSec(rec);
          emitLockState(false);
          return { ok: true, failedAttempts: 0, lockedUntilIso: null };
        }
        rec.failedAttempts = (rec.failedAttempts || 0) + 1;
        if (rec.failedAttempts >= 5) {
          rec.lockedUntilIso = new Date(Date.now() + 30_000).toISOString();
        }
        await writeSec(rec);
        return {
          ok: false,
          error:
            rec.failedAttempts >= 5
              ? 'Locked for 30 seconds after 5 failed attempts.'
              : 'Incorrect credentials. Try again.',
          failedAttempts: rec.failedAttempts,
          lockedUntilIso: rec.lockedUntilIso,
        };
      },
      unlockBiometric: async () => ({
        ok: false,
        error: 'Use PIN, Pattern, or Password on this device.',
        failedAttempts: 0,
        lockedUntilIso: null,
      }),
      testBiometric: async () => ({
        ok: false,
        error: 'Biometric prompt requires native keystore setup.',
      }),
      notifyActivity: async () => {
        const rec = await readSec();
        rec.lastActivityAt = Date.now();
        await writeSec(rec);
      },
    },

    onTelemetryUpdate: (cb) => {
      telemetrySubs.add(cb);
      return () => telemetrySubs.delete(cb);
    },
    onLockStateChanged: (cb) => {
      lockStateSubs.add(cb);
      return () => lockStateSubs.delete(cb);
    },

    anime: {
      detectTools: async (): Promise<AnimeToolInfo> => ({
        aniCli: false,
        mpv: Capacitor.getPlatform() === 'android',
        vlc: Capacitor.isNativePlatform(),
        ffplay: false,
        ffmpeg: false,
        ytDlp: false,
        curl: false,
        platform: Capacitor.getPlatform(),
      }),
      discover: async (
        category: AnimeCategory = 'trending',
        genre?: string,
        _forceRefresh = false,
        page = 1
      ) => {
        const safePage = Math.max(1, Math.floor(page));
        const variables: Record<string, unknown> = { page: safePage, perPage: 24 };
        if (category === 'trending') variables.sort = ['TRENDING_DESC', 'POPULARITY_DESC'];
        else if (category === 'popular') variables.sort = ['POPULARITY_DESC'];
        else if (category === 'airing') {
          variables.sort = ['TRENDING_DESC', 'POPULARITY_DESC'];
          variables.status = 'RELEASING';
        } else if (category === 'top') variables.sort = ['SCORE_DESC', 'POPULARITY_DESC'];
        else if (category === 'movies') {
          variables.sort = ['POPULARITY_DESC'];
          variables.format = 'MOVIE';
        }
        if (genre && genre !== 'All') variables.genre = genre;
        try {
          const resp = await httpPostJson<{ data?: { Page?: { media?: any[] } } }>(
            ANILIST_ENDPOINT,
            { query: ANILIST_QUERY, variables }
          );
          return (resp.data?.Page?.media || []).map(mapAniList);
        } catch {
          try {
            const jikan = await httpGetJson<{ data?: any[] }>(
              `${JIKAN_BASE}/top/anime?page=${safePage}&limit=24&sfw=true`
            );
            return (jikan.data || []).map((r) => ({
              id: `mal:${r.mal_id}`,
              malId: r.mal_id,
              title: r.title_english || r.title,
              romajiTitle: r.title,
              nativeTitle: r.title_japanese,
              year: r.year || 0,
              status: r.status?.toUpperCase().includes('AIRING') ? 'RELEASING' : 'FINISHED',
              format: (r.type || 'TV').toUpperCase(),
              episodes: r.episodes ?? null,
              rating: r.score || 0,
              genres: (r.genres || []).map((g: any) => g.name),
              studios: (r.studios || []).map((s: any) => s.name),
              synopsis: stripHtml(r.synopsis),
              posterUrl: r.images?.jpg?.large_image_url || r.images?.jpg?.image_url || '',
              source: 'Jikan' as const,
            }));
          } catch {
            return [];
          }
        }
      },
      search: async (query: string, genre?: string) => {
        const variables: Record<string, unknown> = {
          page: 1,
          perPage: 24,
          search: query.trim(),
          sort: ['SEARCH_MATCH', 'POPULARITY_DESC'],
        };
        if (genre && genre !== 'All') variables.genre = genre;
        try {
          const resp = await httpPostJson<{ data?: { Page?: { media?: any[] } } }>(
            ANILIST_ENDPOINT,
            { query: ANILIST_QUERY, variables }
          );
          return (resp.data?.Page?.media || []).map(mapAniList);
        } catch {
          return [];
        }
      },
      getEpisodes: async (
        title: string,
        totalEpisodesHint?: number | null,
        anilistId?: number,
        malId?: number
      ): Promise<AnimeEpisodeListResult> => {
        try {
          const html = await httpGetText(
            `${MIRURO_BASE}/search?q=${encodeURIComponent(title)}`
          );
          const shows = parseMiruroSearch(html);
          const match =
            (anilistId && shows.find((s) => s.anilistId === String(anilistId))) ||
            (malId && shows.find((s) => s.malId === String(malId))) ||
            shows[0];
          if (match) {
            const watchHtml = await httpGetText(`${MIRURO_BASE}/watch/${match.id}/x?ep=1`);
            let eps = parseMiruroEpisodes(watchHtml);
            if (eps.length === 0 && match.totalCount > 0) {
              eps = Array.from({ length: match.totalCount }, (_, i) => String(i + 1));
            }
            return {
              showId: match.id,
              showTitle: match.english || match.romaji || title,
              availableSub: eps,
              availableDub: match.dubCount > 0 ? eps.slice(0, match.dubCount) : [],
              source: 'Miruro',
            };
          }
        } catch {
          // fallback below
        }
        const count = Math.min(Math.max(totalEpisodesHint || 12, 1), 500);
        const generated = Array.from({ length: count }, (_, i) => String(i + 1));
        return {
          showId: '',
          showTitle: title,
          availableSub: generated,
          availableDub: generated,
          source: 'Generated',
        };
      },
      resolveStreams: async (
        payload: AnimeResolvePayload
      ): Promise<AnimeStreamResolveResult> => {
        let showId = payload.showId || '';
        try {
          if (!showId) {
            const html = await httpGetText(
              `${MIRURO_BASE}/search?q=${encodeURIComponent(payload.title)}`
            );
            const shows = parseMiruroSearch(html);
            const match =
              (payload.anilistId &&
                shows.find((s) => s.anilistId === String(payload.anilistId))) ||
              shows[0];
            if (match) showId = match.id;
          }
          if (!showId) {
            return {
              showId: '',
              episode: payload.episode,
              audio: payload.audio,
              sources: [],
              cliCommand: '',
              note: 'No mobile streams found for this title.',
            };
          }
          const watchHtml = await httpGetText(
            `${MIRURO_BASE}/watch/${showId}/x?ep=${encodeURIComponent(payload.episode)}`
          );
          const rawSources = parseMiruroTracks(watchHtml, payload.audio);
          // On Android, route HLS streams through our native Java loopback proxy
          // so In-App hls.js, VLC, and mpv-android all receive Referer + Origin + UA!
          const sources =
            Capacitor.getPlatform() === 'android'
              ? await Promise.all(
                  rawSources.map(async (s) => {
                    if (s.type === 'hls' && (s.referer || s.origin)) {
                      try {
                        const res = await KinetixMedia.startProxy({
                          url: s.url,
                          referer: s.referer,
                          origin: s.origin,
                        });
                        if (res?.proxyUrl) {
                          return { ...s, url: res.proxyUrl };
                        }
                      } catch {
                        // keep original url if proxy fails
                      }
                    }
                    return s;
                  })
                )
              : rawSources;
          return {
            showId,
            episode: payload.episode,
            audio: payload.audio,
            sources,
            cliCommand: '',
          };
        } catch {
          return {
            showId,
            episode: payload.episode,
            audio: payload.audio,
            sources: [],
            cliCommand: '',
            note: 'Could not reach upstream mobile stream index.',
          };
        }
      },
      playExternal: async (payload: AnimePlayExternalPayload): Promise<AnimeLaunchResult> => {
        try {
          if (Capacitor.getPlatform() === 'android') {
            let playUrl = payload.url;
            // Always re-bind through startProxy on Android (even if already 127.0.0.1)
            // so stale proxy ports after backgrounding/restarts are transparently refreshed.
            if (
              playUrl.startsWith('http://127.0.0.1:') ||
              payload.referer ||
              payload.origin ||
              playUrl.toLowerCase().includes('.m3u8')
            ) {
              try {
                const res = await KinetixMedia.startProxy({
                  url: playUrl,
                  referer: payload.referer,
                  origin: payload.origin,
                });
                if (res?.proxyUrl) playUrl = res.proxyUrl;
              } catch {
                // proceed with original url
              }
            }
            const launched = await KinetixMedia.playVideo({
              url: playUrl,
              title: payload.title,
              player: payload.player,
            });
            return {
              ok: true,
              message:
                launched.usedPackage === 'chooser'
                  ? 'Choose a video player app to watch.'
                  : `Opening in ${payload.player.toUpperCase()}...`,
            };
          }
          if (Capacitor.isNativePlatform()) {
            await Browser.open({ url: payload.url });
            return { ok: true, message: 'Opened stream externally.' };
          }
          window.open(payload.url, '_blank', 'noopener,noreferrer');
          return { ok: true, message: 'Opened stream externally.' };
        } catch (err) {
          return {
            ok: false,
            message:
              err instanceof Error
                ? err.message
                : 'Could not open external player. Install VLC or mpv.',
          };
        }
      },
      launchAniCli: async (_payload: AnimeLaunchCliPayload): Promise<AnimeLaunchResult> => ({
        ok: false,
        message: 'ani-cli is only available on Desktop Linux/macOS.',
      }),
      installAniCli: async (): Promise<AnimeLaunchResult> => ({
        ok: false,
        message: 'ani-cli is only available on Desktop Linux/macOS.',
      }),
    },
  };
}
