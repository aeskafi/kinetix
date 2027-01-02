export type MediaType = 'movie' | 'series' | 'direct';
export type ReleaseQuality = '2160p' | '1080p' | '720p' | '480p' | 'Unknown';
export type MediaRegion = 'global' | 'iranian' | 'international' | 'opensource';
export type DiscoverCategory =
  | 'trending'
  | 'movies'
  | 'series'
  | 'iranian'
  | 'international'
  | 'opensource';
export type SearchProviderName =
  | 'YTS'
  | 'Torrentio'
  | 'EZTV'
  | 'DirectProbe'
  | 'Prowlarr'
  | 'ArchiveOrg'
  | 'BlenderOpen'
  | 'OpenSource'
  | 'IranianCatalog';

export interface MediaRelease {
  id: string;
  title: string;
  quality: ReleaseQuality;
  source: string; // e.g., BluRay, WEB-DL, WEBRip, HDRip
  releaseGroup: string; // e.g., YIFY, RARBG, PSA, GalaxyRG, EVO, NTb
  sizeBytes: number;
  sizeFormatted: string;
  seeds: number;
  peers: number;
  infoHash?: string;
  magnetUri?: string;
  torrentUrl?: string;
  directUrl?: string;
  provider: SearchProviderName;
  tracker?: string;
  resumable?: boolean;
  imdbId?: string;
}

export interface MediaSearchItem {
  id: string;
  imdbId: string;
  title: string;
  nativeTitle?: string; // e.g., Persian / Korean / Japanese original title
  language?: string; // e.g., 'Persian (فارسی)', 'English', 'Korean', 'German'
  region?: MediaRegion;
  year: number;
  type: MediaType;
  rating: number;
  posterUrl: string;
  backdropUrl?: string;
  synopsis: string;
  genres: string[];
  totalSeasons?: number;
  runtime?: string;
  director?: string;
  cast?: string[];
  trailerYoutubeId?: string;
  previewVideoUrl?: string;
  license?: string; // e.g. 'CC BY 4.0', 'Public Domain', 'GPL / FOSS'
  featured?: boolean;
  needsReleaseFetch?: boolean;
  releases: MediaRelease[];
}

export interface MediaTrailerItem {
  title: string;
  youtubeId?: string;
  directVideoUrl?: string;
  type: 'youtube' | 'direct';
}

export interface MediaPreviewInfo {
  imdbId: string;
  title: string;
  nativeTitle?: string;
  year: number;
  rating: number;
  runtime?: string;
  director?: string;
  cast: string[];
  genres: string[];
  synopsis: string;
  posterUrl: string;
  backdropUrl?: string;
  trailers: MediaTrailerItem[];
  license?: string;
  totalSeasons?: number;
}

export interface DirectProbeResult {
  url: string;
  filename: string;
  sizeBytes: number;
  sizeFormatted: string;
  contentType: string;
  acceptRanges: boolean;
  isMagnet: boolean;
  isTorrent: boolean;
}

export type SubtitleProviderName =
  | 'OpenSubtitlesV3Public'
  | 'OpenSubtitlesOfficial'
  | 'SubDL';

export interface SubtitleCandidate {
  id: string;
  imdbId: string;
  language: string; // 'fa' | 'en'
  languageName: string; // 'Persian' | 'English'
  releaseName: string;
  provider: SubtitleProviderName;
  downloadUrl: string;
  format: 'srt' | 'vtt' | 'zip' | 'gz';
  matchScore: number; // 0 - 100
  isSyncedMatch: boolean;
  matchedTokens: string[];
  hearingImpaired?: boolean;
}

export interface SavedSubtitleInfo {
  language: string;
  filePath: string;
  releaseName: string;
  isSyncedMatch: boolean;
  savedAt: number;
}

export type DownloadType = 'HTTP' | 'TORRENT';
export type DownloadStatus =
  | 'active'
  | 'waiting'
  | 'paused'
  | 'error'
  | 'complete'
  | 'removed';

export interface PeerInfo {
  ip: string;
  port: number;
  client: string;
  downloadSpeed: number;
  uploadSpeed: number;
  progress: number;
  seeder: boolean;
}

export interface TrackerInfo {
  url: string;
  status: 'working' | 'updating' | 'error';
  seeders: number;
  peers: number;
}

export interface DownloadTaskItem {
  gid: string;
  fileName: string;
  filePath: string;
  targetDir: string;
  type: DownloadType;
  status: DownloadStatus;
  totalLength: number;
  completedLength: number;
  progress: number; // 0 to 100
  downloadSpeed: number; // bytes/s
  uploadSpeed: number; // bytes/s
  etaSeconds: number;
  connections: number;
  numSeeders: number;
  bitfield: string;
  chunks: number[]; // 16-32 segment fill percentages (0..100) for IDM block grid
  speedHistory: number[]; // last 30 speed samples in bytes/s
  peers: PeerInfo[];
  trackers: TrackerInfo[];
  imdbId?: string;
  releaseTitle?: string;
  autoSubtitles: boolean;
  subtitleLanguages: string[];
  subtitleStatus: string; // e.g., 'Subtitles: Synced FA+EN' | 'Searching...' | 'Pending' | 'None'
  savedSubtitles: SavedSubtitleInfo[];
  errorMessage?: string;
  addedAt: number;
  sourceUrl?: string;
}

export interface AddDownloadPayload {
  urlOrMagnet: string;
  fileName?: string;
  targetDir?: string;
  imdbId?: string;
  releaseTitle?: string;
  autoSubtitles?: boolean;
  subtitleLanguages?: string[];
  totalSizeHint?: number;
}

export interface SpeedLimitPayload {
  globalLimitKbps: number; // 0 for unlimited
  gid?: string;
  taskLimitKbps?: number;
}

export interface SubtitleSearchPayload {
  imdbId?: string;
  releaseTitle: string;
  languages?: string[];
  videoFilePath?: string;
}

export interface SubtitleDownloadPayload {
  gid?: string;
  candidate: SubtitleCandidate;
  videoFilePath: string;
}

export type ThemeMode = 'dark' | 'light' | 'system';
export type UiLanguage = 'en' | 'fa' | 'tr';

export interface AppSettings {
  theme?: ThemeMode;
  uiLanguage?: UiLanguage;
  downloadDir: string;
  maxConnectionsPerServer: number;
  splitSegments: number;
  globalSpeedLimitKbps: number;
  speedLimiterEnabled: boolean;
  autoDownloadSubtitles: boolean;
  preferredSubtitleLanguages: string[]; // default ['fa', 'en']
  autoStreamSubtitles?: boolean; // default true
  detectSystemSubtitleLanguage?: boolean; // default true
  streamSubtitleMode?: 'multi' | 'best'; // default 'multi'
  preferredAudioLanguage?: 'original' | 'en' | 'system'; // default 'original'
  shutdownOnComplete: boolean;
  realDebridApiKey: string;
  openSubtitlesApiKey: string;
  subdlApiKey: string;
  prowlarrUrl: string;
  prowlarrApiKey: string;
}

// ============================================================================
// Dynamic Source & Seed Repository Contracts (Import / Export / Remote Sync)
// ============================================================================

export type ProviderEndpointKind =
  | 'cinemeta'
  | 'torrentio'
  | 'yts'
  | 'eztv'
  | 'archive'
  | 'subtitles_v3'
  | 'custom';

export interface TrackerEntry {
  url: string;
  enabled: boolean;
  source?: string;
}

export interface TrackerSubscription {
  id: string;
  name: string;
  url: string;
  enabled: boolean;
  lastSyncedAt?: string;
}

export interface ProviderEndpointConfig {
  id: string;
  name: string;
  kind: ProviderEndpointKind;
  baseUrl: string;
  enabled: boolean;
  description?: string;
}

export interface CatalogPack {
  id: string;
  name: string;
  region: MediaRegion;
  enabled: boolean;
  description?: string;
  sourceUrl?: string;
  items: MediaSearchItem[];
}

export interface BilingualAlias {
  keywords: string[];
  englishQuery: string;
  imdbId?: string;
}

export interface KinetixRepositoryBundle {
  schema: 'kinetix-repository-v1';
  name: string;
  description?: string;
  version: string;
  author?: string;
  homepage?: string;
  updatedAt: string;
  trackerSubscriptions: TrackerSubscription[];
  trackers: TrackerEntry[];
  providers: ProviderEndpointConfig[];
  catalogPacks: CatalogPack[];
  trailerIds: Record<string, string>;
  bilingualAliases: BilingualAlias[];
}

export interface RepositorySummary {
  totalTrackers: number;
  enabledTrackers: number;
  totalProviders: number;
  enabledProviders: number;
  totalCatalogPacks: number;
  enabledCatalogPacks: number;
  totalCatalogItems: number;
  isEmpty: boolean;
  updatedAt: string;
}

export type RepositoryImportMode = 'merge' | 'replace';

export interface RepositoryImportResult {
  addedTrackers: number;
  addedProviders: number;
  addedCatalogPacks: number;
  addedCatalogItems: number;
  formatDetected: 'kinetix-json' | 'tracker-list' | 'magnet-list';
  summary: RepositorySummary;
}

export interface RepositoryExportOptions {
  format: 'json' | 'json.gz' | 'trackers.txt';
  includeTrackers?: boolean;
  includeProviders?: boolean;
  includeCatalogs?: boolean;
}

// ============================================================================
// App Lock, OS Biometrics & AES-256-GCM Local Vault Contracts (from Jibam)
// ============================================================================

export type LockMethod = 'PIN' | 'PATTERN' | 'PASSWORD';

export interface BiometricCapability {
  available: boolean;
  label: string;
  platform: string;
}

export interface SecurityPolicyPatch {
  primaryMethod?: LockMethod;
  biometricEnabled?: boolean;
  autoLockMinutes?: number;
  lockOnMinimize?: boolean;
  lockOnSystemSleep?: boolean;
  keepDownloadsActiveWhenLocked?: boolean;
}

export interface SecurityStatus {
  enabled: boolean;
  locked: boolean;
  primaryMethod: LockMethod;
  hasPin: boolean;
  pinLength: number;
  hasPattern: boolean;
  hasPassword: boolean;
  biometricEnabled: boolean;
  biometric: BiometricCapability;
  autoLockMinutes: number;
  lockOnMinimize: boolean;
  lockOnSystemSleep: boolean;
  keepDownloadsActiveWhenLocked: boolean;
  vaultEncrypted: boolean;
  vaultMethods: LockMethod[];
  safeStorageAvailable: boolean;
  failedAttempts: number;
  lockedUntilIso: string | null;
  uiLanguage: UiLanguage;
  theme: ThemeMode;
}

export interface SecurityUnlockResult {
  ok: boolean;
  error?: string;
  failedAttempts: number;
  lockedUntilIso: string | null;
}

export interface TorrentStreamStartResult {
  streamId: string;
  gid: string;
  url: string;
  title: string;
}

export interface TorrentStreamStatus {
  streamId: string;
  ready: boolean;
  state: 'metadata' | 'buffering' | 'ready' | 'error';
  fileName: string;
  totalLength: number;
  completedLength: number;
  progress: number;
  downloadSpeed: number;
  numSeeders: number;
  url: string;
  error?: string;
}

export interface TelemetryBroadcast {
  tasks: DownloadTaskItem[];
  globalDownloadSpeed: number;
  globalUploadSpeed: number;
  activeCount: number;
  waitingCount: number;
  stoppedCount: number;
  aria2Connected: boolean;
}

export interface KinetixElectronAPI {
  // Download Manager & RPC Controller
  addDownload: (payload: AddDownloadPayload) => Promise<DownloadTaskItem>;
  pauseDownload: (gid: string) => Promise<boolean>;
  resumeDownload: (gid: string) => Promise<boolean>;
  pauseAllDownloads: () => Promise<boolean>;
  resumeAllDownloads: () => Promise<boolean>;
  removeDownload: (gid: string, deleteFiles?: boolean) => Promise<boolean>;
  clearCompletedDownloads: () => Promise<boolean>;
  setSpeedLimit: (payload: SpeedLimitPayload) => Promise<boolean>;
  getDownloads: () => Promise<TelemetryBroadcast>;

  // Search, Discover & Preview Resolution
  searchMedia: (query: string) => Promise<MediaSearchItem[]>;
  discoverMedia: (
    category?: DiscoverCategory,
    forceRefresh?: boolean,
    page?: number
  ) => Promise<MediaSearchItem[]>;
  fetchMediaReleases: (
    imdbId: string,
    type: MediaType,
    title?: string
  ) => Promise<MediaRelease[]>;
  fetchEpisodeReleases: (
    imdbId: string,
    season: number,
    episode: number
  ) => Promise<MediaRelease[]>;
  getMediaPreview: (item: MediaSearchItem) => Promise<MediaPreviewInfo>;
  probeDirectUrl: (url: string) => Promise<DirectProbeResult>;
  resolveRealDebrid: (magnetOrUrl: string) => Promise<{ directUrl: string; filename: string; sizeBytes: number }>;
  startTorrentStream: (magnetOrUrl: string, title?: string) => Promise<TorrentStreamStartResult>;
  getTorrentStreamStatus: (streamId: string) => Promise<TorrentStreamStatus>;
  stopTorrentStream: (streamId: string) => Promise<boolean>;

  // Intelligent Auto-Subtitle Engine
  searchSubtitles: (payload: SubtitleSearchPayload) => Promise<SubtitleCandidate[]>;
  downloadSubtitle: (payload: SubtitleDownloadPayload) => Promise<SavedSubtitleInfo>;

  // Settings & OS integration
  getSettings: () => Promise<AppSettings>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<AppSettings>;
  openFolder: (filePathOrDir?: string) => Promise<boolean>;
  selectFolder: (defaultPath?: string) => Promise<string | null>;
  openExternal: (url: string) => Promise<boolean>;

  // Dynamic Repository Manager (Trackers, Providers, Catalogs, Import/Export)
  getRepository: () => Promise<KinetixRepositoryBundle>;
  getRepositorySummary: () => Promise<RepositorySummary>;
  importRepositoryText: (
    rawContent: string,
    mode: RepositoryImportMode,
    sourceLabel?: string
  ) => Promise<RepositoryImportResult>;
  importRepositoryFromFile: (mode: RepositoryImportMode) => Promise<RepositoryImportResult | null>;
  importRepositoryFromUrl: (
    url: string,
    mode: RepositoryImportMode
  ) => Promise<RepositoryImportResult>;
  exportRepositoryToFile: (options: RepositoryExportOptions) => Promise<string | null>;
  exportRepositoryText: (options: RepositoryExportOptions) => Promise<string>;
  addTracker: (url: string, source?: string) => Promise<KinetixRepositoryBundle>;
  toggleTracker: (url: string, enabled: boolean) => Promise<KinetixRepositoryBundle>;
  removeTracker: (url: string) => Promise<KinetixRepositoryBundle>;
  syncTrackerSubscription: (id: string) => Promise<RepositoryImportResult>;
  upsertProvider: (provider: ProviderEndpointConfig) => Promise<KinetixRepositoryBundle>;
  toggleProvider: (id: string, enabled: boolean) => Promise<KinetixRepositoryBundle>;
  removeProvider: (id: string) => Promise<KinetixRepositoryBundle>;
  toggleCatalogPack: (id: string, enabled: boolean) => Promise<KinetixRepositoryBundle>;
  removeCatalogPack: (id: string) => Promise<KinetixRepositoryBundle>;
  addCustomCatalogItem: (
    packId: string,
    item: MediaSearchItem
  ) => Promise<KinetixRepositoryBundle>;
  clearRepository: () => Promise<KinetixRepositoryBundle>;

  // App Lock, OS Biometrics & Encrypted Local Vault
  security: {
    getStatus: () => Promise<SecurityStatus>;
    setPin: (pin: string) => Promise<SecurityStatus>;
    removePin: () => Promise<SecurityStatus>;
    setPattern: (pattern: number[]) => Promise<SecurityStatus>;
    removePattern: () => Promise<SecurityStatus>;
    setPassword: (password: string) => Promise<SecurityStatus>;
    removePassword: () => Promise<SecurityStatus>;
    updatePolicy: (patch: SecurityPolicyPatch) => Promise<SecurityStatus>;
    setVaultEncrypted: (
      enabled: boolean,
      verify?: { method: LockMethod; value: string }
    ) => Promise<SecurityStatus>;
    disableLock: () => Promise<SecurityStatus>;
    lockNow: () => Promise<SecurityStatus>;
    unlock: (method: LockMethod, value: string) => Promise<SecurityUnlockResult>;
    unlockBiometric: () => Promise<SecurityUnlockResult>;
    testBiometric: () => Promise<{ ok: boolean; error?: string }>;
    notifyActivity: () => Promise<void>;
  };

  // Real-time listeners
  onTelemetryUpdate: (callback: (data: TelemetryBroadcast) => void) => () => void;
  onLockStateChanged: (callback: (locked: boolean) => void) => () => void;

  // Anime Hub (ani-cli / AniList / Jikan / mpv integration)
  anime: {
    detectTools: () => Promise<AnimeToolInfo>;
    discover: (
      category?: AnimeCategory,
      genre?: string,
      forceRefresh?: boolean,
      page?: number
    ) => Promise<AnimeTitleItem[]>;
    search: (query: string, genre?: string) => Promise<AnimeTitleItem[]>;
    getEpisodes: (
      title: string,
      totalEpisodesHint?: number | null,
      anilistId?: number,
      malId?: number
    ) => Promise<AnimeEpisodeListResult>;
    resolveStreams: (payload: AnimeResolvePayload) => Promise<AnimeStreamResolveResult>;
    playExternal: (payload: AnimePlayExternalPayload) => Promise<AnimeLaunchResult>;
    launchAniCli: (payload: AnimeLaunchCliPayload) => Promise<AnimeLaunchResult>;
    installAniCli: () => Promise<AnimeLaunchResult>;
  };
}

// ============================================================================
// Anime Hub Contracts (inspired by ani-cli & anime-cli)
// ============================================================================

export type AnimeAudioMode = 'sub' | 'dub';
export type AnimeQuality = 'best' | '1080p' | '720p' | '480p' | '360p' | 'worst';
export type AnimeCategory = 'trending' | 'popular' | 'airing' | 'top' | 'movies';
export type AnimeExternalPlayer = 'mpv' | 'vlc' | 'ffplay';

export interface AnimeToolInfo {
  aniCli: boolean;
  mpv: boolean;
  vlc: boolean;
  ffplay: boolean;
  ffmpeg: boolean;
  ytDlp: boolean;
  curl: boolean;
  platform: string;
}

export interface AnimeTitleItem {
  id: string;
  anilistId?: number;
  malId?: number;
  title: string;
  nativeTitle?: string;
  romajiTitle?: string;
  year: number;
  season?: string;
  status: string;
  format: string;
  episodes?: number | null;
  nextAiringEpisode?: { episode: number; airingAt: number } | null;
  rating: number;
  duration?: number;
  genres: string[];
  studios: string[];
  synopsis: string;
  posterUrl: string;
  bannerUrl?: string;
  trailerYoutubeId?: string;
  source: 'AniList' | 'Jikan';
}

export interface AnimeSubtitleTrack {
  language: string; // normalized ISO code e.g. 'en', 'fa', 'tr'
  label: string;
  url: string;
  isDefault?: boolean;
}

export interface AnimeAudioTrack {
  language: string;
  label: string;
  url: string;
  isDefault?: boolean;
}

export interface AnimeEpisodeSource {
  provider: string;
  url: string;
  quality: string;
  type: 'mp4' | 'hls' | 'embed';
  referer?: string;
  origin?: string;
  audioUrl?: string;
  audioTracks?: AnimeAudioTrack[];
  subtitleUrl?: string;
  subtitles?: AnimeSubtitleTrack[];
  audio: AnimeAudioMode;
}

export interface AnimeEpisodeListResult {
  showId: string;
  showTitle: string;
  availableSub: string[];
  availableDub: string[];
  source: 'Miruro' | 'AllAnime' | 'Generated';
  note?: string;
}

export interface AnimeResolvePayload {
  title: string;
  showId?: string;
  anilistId?: number;
  malId?: number;
  episode: string;
  audio: AnimeAudioMode;
  preferredQuality?: AnimeQuality;
}

export interface AnimeStreamResolveResult {
  showId: string;
  episode: string;
  audio: AnimeAudioMode;
  sources: AnimeEpisodeSource[];
  cliCommand: string;
  mpvCommand?: string;
  note?: string;
}

export interface AnimePlayExternalPayload {
  url: string;
  title: string;
  player: AnimeExternalPlayer;
  referer?: string;
  origin?: string;
  audioUrl?: string;
  audioTracks?: AnimeAudioTrack[];
  preferredAudioLanguage?: 'original' | 'en' | 'system';
  subtitleUrl?: string;
  subtitles?: AnimeSubtitleTrack[];
  preferredSubLangs?: string[];
  autoStreamSubtitles?: boolean;
  detectSystemSubtitleLanguage?: boolean;
  streamSubtitleMode?: 'multi' | 'best';
}

export interface AnimeLaunchCliPayload {
  title: string;
  episode: string;
  audio: AnimeAudioMode;
  quality: AnimeQuality;
}

export interface AnimeLaunchResult {
  ok: boolean;
  message: string;
}

export interface AnimeWatchProgress {
  animeId: string;
  title: string;
  posterUrl: string;
  lastEpisode: string;
  totalEpisodes?: number | null;
  audio: AnimeAudioMode;
  updatedAt: number;
}

declare global {
  interface Window {
    kinetix: KinetixElectronAPI;
  }
}
