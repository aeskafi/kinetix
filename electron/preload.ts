import { contextBridge, ipcRenderer } from 'electron';
import type {
  AddDownloadPayload,
  AnimeCategory,
  AnimeLaunchCliPayload,
  AnimePlayExternalPayload,
  AnimeResolvePayload,
  AppSettings,
  DiscoverCategory,
  KinetixElectronAPI,
  LockMethod,
  MediaSearchItem,
  MediaType,
  ProviderEndpointConfig,
  RepositoryExportOptions,
  RepositoryImportMode,
  SecurityPolicyPatch,
  SpeedLimitPayload,
  SubtitleDownloadPayload,
  SubtitleSearchPayload,
  TelemetryBroadcast,
} from '../src/types/ipc';

const kinetixApi: KinetixElectronAPI = {
  // Download Manager & RPC Controller
  addDownload: (payload: AddDownloadPayload) =>
    ipcRenderer.invoke('download:add', payload),
  pauseDownload: (gid: string) =>
    ipcRenderer.invoke('download:pause', gid),
  resumeDownload: (gid: string) =>
    ipcRenderer.invoke('download:resume', gid),
  pauseAllDownloads: () =>
    ipcRenderer.invoke('download:pauseAll'),
  resumeAllDownloads: () =>
    ipcRenderer.invoke('download:resumeAll'),
  removeDownload: (gid: string, deleteFiles?: boolean) =>
    ipcRenderer.invoke('download:remove', gid, deleteFiles),
  clearCompletedDownloads: () =>
    ipcRenderer.invoke('download:clearCompleted'),
  setSpeedLimit: (payload: SpeedLimitPayload) =>
    ipcRenderer.invoke('download:setSpeedLimit', payload),
  getDownloads: () =>
    ipcRenderer.invoke('download:list'),

  // Search, Discover & Preview Resolution
  searchMedia: (query: string) =>
    ipcRenderer.invoke('search:query', query),
  discoverMedia: (category?: DiscoverCategory, forceRefresh?: boolean, page?: number) =>
    ipcRenderer.invoke('search:discover', category, forceRefresh, page),
  fetchMediaReleases: (imdbId: string, type: MediaType, title?: string) =>
    ipcRenderer.invoke('search:mediaReleases', imdbId, type, title),
  fetchEpisodeReleases: (imdbId: string, season: number, episode: number) =>
    ipcRenderer.invoke('search:episodeReleases', imdbId, season, episode),
  getMediaPreview: (item: MediaSearchItem) =>
    ipcRenderer.invoke('media:getPreview', item),
  probeDirectUrl: (url: string) =>
    ipcRenderer.invoke('search:probeUrl', url),
  resolveRealDebrid: (magnetOrUrl: string) =>
    ipcRenderer.invoke('debrid:resolve', magnetOrUrl),
  startTorrentStream: (magnetOrUrl: string, title?: string) =>
    ipcRenderer.invoke('stream:startTorrent', magnetOrUrl, title),
  getTorrentStreamStatus: (streamId: string) =>
    ipcRenderer.invoke('stream:status', streamId),
  stopTorrentStream: (streamId: string) =>
    ipcRenderer.invoke('stream:stop', streamId),

  // Intelligent Auto-Subtitle Engine
  searchSubtitles: (payload: SubtitleSearchPayload) =>
    ipcRenderer.invoke('subtitles:search', payload),
  downloadSubtitle: (payload: SubtitleDownloadPayload) =>
    ipcRenderer.invoke('subtitles:download', payload),

  // Settings & System
  getSettings: () =>
    ipcRenderer.invoke('settings:get'),
  updateSettings: (partial: Partial<AppSettings>) =>
    ipcRenderer.invoke('settings:update', partial),
  openFolder: (filePathOrDir?: string) =>
    ipcRenderer.invoke('system:openFolder', filePathOrDir),
  selectFolder: (defaultPath?: string) =>
    ipcRenderer.invoke('system:selectFolder', defaultPath),
  openExternal: (url: string) =>
    ipcRenderer.invoke('system:openExternal', url),

  // Dynamic Repository Manager
  getRepository: () => ipcRenderer.invoke('repo:get'),
  getRepositorySummary: () => ipcRenderer.invoke('repo:summary'),
  importRepositoryText: (
    rawContent: string,
    mode: RepositoryImportMode,
    sourceLabel?: string
  ) => ipcRenderer.invoke('repo:importText', rawContent, mode, sourceLabel),
  importRepositoryFromFile: (mode: RepositoryImportMode) =>
    ipcRenderer.invoke('repo:importFile', mode),
  importRepositoryFromUrl: (url: string, mode: RepositoryImportMode) =>
    ipcRenderer.invoke('repo:importUrl', url, mode),
  exportRepositoryToFile: (options: RepositoryExportOptions) =>
    ipcRenderer.invoke('repo:exportFile', options),
  exportRepositoryText: (options: RepositoryExportOptions) =>
    ipcRenderer.invoke('repo:exportText', options),
  addTracker: (url: string, source?: string) =>
    ipcRenderer.invoke('repo:addTracker', url, source),
  toggleTracker: (url: string, enabled: boolean) =>
    ipcRenderer.invoke('repo:toggleTracker', url, enabled),
  removeTracker: (url: string) =>
    ipcRenderer.invoke('repo:removeTracker', url),
  syncTrackerSubscription: (id: string) =>
    ipcRenderer.invoke('repo:syncTrackerSub', id),
  upsertProvider: (provider: ProviderEndpointConfig) =>
    ipcRenderer.invoke('repo:upsertProvider', provider),
  toggleProvider: (id: string, enabled: boolean) =>
    ipcRenderer.invoke('repo:toggleProvider', id, enabled),
  removeProvider: (id: string) =>
    ipcRenderer.invoke('repo:removeProvider', id),
  toggleCatalogPack: (id: string, enabled: boolean) =>
    ipcRenderer.invoke('repo:toggleCatalogPack', id, enabled),
  removeCatalogPack: (id: string) =>
    ipcRenderer.invoke('repo:removeCatalogPack', id),
  addCustomCatalogItem: (packId: string, item: MediaSearchItem) =>
    ipcRenderer.invoke('repo:addCustomCatalogItem', packId, item),
  clearRepository: () => ipcRenderer.invoke('repo:clear'),

  // App Lock, OS Biometrics & Encrypted Local Vault
  security: {
    getStatus: () => ipcRenderer.invoke('security:getStatus'),
    setPin: (pin: string) => ipcRenderer.invoke('security:setPin', pin),
    removePin: () => ipcRenderer.invoke('security:removePin'),
    setPattern: (pattern: number[]) => ipcRenderer.invoke('security:setPattern', pattern),
    removePattern: () => ipcRenderer.invoke('security:removePattern'),
    setPassword: (password: string) => ipcRenderer.invoke('security:setPassword', password),
    removePassword: () => ipcRenderer.invoke('security:removePassword'),
    updatePolicy: (patch: SecurityPolicyPatch) =>
      ipcRenderer.invoke('security:updatePolicy', patch),
    setVaultEncrypted: (
      enabled: boolean,
      verify?: { method: LockMethod; value: string }
    ) => ipcRenderer.invoke('security:setVaultEncrypted', enabled, verify),
    disableLock: () => ipcRenderer.invoke('security:disableLock'),
    lockNow: () => ipcRenderer.invoke('security:lockNow'),
    unlock: (method: LockMethod, value: string) =>
      ipcRenderer.invoke('security:unlock', method, value),
    unlockBiometric: () => ipcRenderer.invoke('security:unlockBiometric'),
    testBiometric: () => ipcRenderer.invoke('security:testBiometric'),
    notifyActivity: () => ipcRenderer.invoke('security:notifyActivity'),
  },

  // Real-time listeners
  onTelemetryUpdate: (callback: (data: TelemetryBroadcast) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, data: TelemetryBroadcast) => {
      callback(data);
    };
    ipcRenderer.on('telemetry:update', listener);
    return () => {
      ipcRenderer.removeListener('telemetry:update', listener);
    };
  },
  onLockStateChanged: (callback: (locked: boolean) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, locked: boolean) => {
      callback(locked);
    };
    ipcRenderer.on('security:lockChanged', listener);
    return () => {
      ipcRenderer.removeListener('security:lockChanged', listener);
    };
  },

  // Anime Hub (ani-cli / AniList / Jikan / mpv integration)
  anime: {
    detectTools: () => ipcRenderer.invoke('anime:detectTools'),
    discover: (category?: AnimeCategory, genre?: string, forceRefresh?: boolean, page?: number) =>
      ipcRenderer.invoke('anime:discover', category, genre, forceRefresh, page),
    search: (query: string, genre?: string) =>
      ipcRenderer.invoke('anime:search', query, genre),
    getEpisodes: (
      title: string,
      totalEpisodesHint?: number | null,
      anilistId?: number,
      malId?: number
    ) => ipcRenderer.invoke('anime:getEpisodes', title, totalEpisodesHint, anilistId, malId),
    resolveStreams: (payload: AnimeResolvePayload) =>
      ipcRenderer.invoke('anime:resolveStreams', payload),
    playExternal: (payload: AnimePlayExternalPayload) =>
      ipcRenderer.invoke('anime:playExternal', payload),
    launchAniCli: (payload: AnimeLaunchCliPayload) =>
      ipcRenderer.invoke('anime:launchAniCli', payload),
    installAniCli: () => ipcRenderer.invoke('anime:installAniCli'),
  },
};

contextBridge.exposeInMainWorld('kinetix', kinetixApi);
