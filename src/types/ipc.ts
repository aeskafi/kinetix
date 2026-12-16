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

export interface AppSettings {
  theme?: ThemeMode;
  downloadDir: string;
  maxConnectionsPerServer: number;
  splitSegments: number;
  globalSpeedLimitKbps: number;
  speedLimiterEnabled: boolean;
  autoDownloadSubtitles: boolean;
  preferredSubtitleLanguages: string[]; // default ['fa', 'en']
  shutdownOnComplete: boolean;
  realDebridApiKey: string;
  openSubtitlesApiKey: string;
  subdlApiKey: string;
  prowlarrUrl: string;
  prowlarrApiKey: string;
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
    forceRefresh?: boolean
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

  // Intelligent Auto-Subtitle Engine
  searchSubtitles: (payload: SubtitleSearchPayload) => Promise<SubtitleCandidate[]>;
  downloadSubtitle: (payload: SubtitleDownloadPayload) => Promise<SavedSubtitleInfo>;

  // Settings & OS integration
  getSettings: () => Promise<AppSettings>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<AppSettings>;
  openFolder: (filePathOrDir?: string) => Promise<boolean>;
  openExternal: (url: string) => Promise<boolean>;

  // Real-time 500ms Telemetry Listener
  onTelemetryUpdate: (callback: (data: TelemetryBroadcast) => void) => () => void;
}

declare global {
  interface Window {
    kinetix: KinetixElectronAPI;
  }
}
