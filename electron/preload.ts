import { contextBridge, ipcRenderer } from 'electron';
import type {
  AddDownloadPayload,
  AppSettings,
  DiscoverCategory,
  KinetixElectronAPI,
  MediaSearchItem,
  MediaType,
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
  discoverMedia: (category?: DiscoverCategory, forceRefresh?: boolean) =>
    ipcRenderer.invoke('search:discover', category, forceRefresh),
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
  openExternal: (url: string) =>
    ipcRenderer.invoke('system:openExternal', url),

  // Real-time 500ms telemetry subscriber
  onTelemetryUpdate: (callback: (data: TelemetryBroadcast) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, data: TelemetryBroadcast) => {
      callback(data);
    };
    ipcRenderer.on('telemetry:update', listener);
    return () => {
      ipcRenderer.removeListener('telemetry:update', listener);
    };
  },
};

contextBridge.exposeInMainWorld('kinetix', kinetixApi);
