import { app, BrowserWindow, ipcMain, session, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AddDownloadPayload,
  AppSettings,
  DiscoverCategory,
  MediaSearchItem,
  MediaType,
  SpeedLimitPayload,
  SubtitleDownloadPayload,
  SubtitleSearchPayload,
} from '../src/types/ipc';
import { appStore } from './services/store/appStore';
import { aria2Controller } from './services/aria2/aria2RpcClient';
import { searchService } from './services/search/searchService';
import { subtitleService } from './services/subtitles/subtitleService';
import { realDebridResolver } from './services/debrid/realDebrid';

if (process.platform === 'linux' && !process.env.FONTCONFIG_FILE) {
  const fontConfigCandidates = [
    path.resolve(process.cwd(), 'resources', 'fonts.conf'),
    process.resourcesPath ? path.join(process.resourcesPath, 'fonts.conf') : '',
  ];
  for (const candidate of fontConfigCandidates) {
    if (candidate && fs.existsSync(candidate)) {
      process.env.FONTCONFIG_FILE = candidate;
      break;
    }
  }
}

let mainWindow: BrowserWindow | null = null;
let isQuitting = false;

function resolveAppIconPath(): string | undefined {
  const candidates = [
    path.resolve(process.cwd(), 'resources', 'icon.png'),
    path.join(__dirname, '../public/icon.png'),
    process.resourcesPath ? path.join(process.resourcesPath, 'icon.png') : '',
  ];
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

function createMainWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#0b0e14',
    title: 'Kinetix — Media Search, Download & Auto-Subtitle Manager',
    icon: resolveAppIconPath(),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    void mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function registerIpcHandlers(): void {
  // 1. Download Manager & Aria2 RPC Controller
  ipcMain.handle('download:add', async (_event, payload: AddDownloadPayload) => {
    return aria2Controller.addDownload(payload);
  });

  ipcMain.handle('download:pause', async (_event, gid: string) => {
    return aria2Controller.pauseDownload(gid);
  });

  ipcMain.handle('download:resume', async (_event, gid: string) => {
    return aria2Controller.resumeDownload(gid);
  });

  ipcMain.handle('download:pauseAll', async () => {
    return aria2Controller.pauseAll();
  });

  ipcMain.handle('download:resumeAll', async () => {
    return aria2Controller.resumeAll();
  });

  ipcMain.handle('download:remove', async (_event, gid: string, deleteFiles?: boolean) => {
    return aria2Controller.removeDownload(gid, deleteFiles);
  });

  ipcMain.handle('download:clearCompleted', async () => {
    return aria2Controller.clearCompleted();
  });

  ipcMain.handle('download:setSpeedLimit', async (_event, payload: SpeedLimitPayload) => {
    return aria2Controller.setSpeedLimit(payload);
  });

  ipcMain.handle('download:list', async () => {
    return aria2Controller.getTelemetrySnapshot();
  });

  // 2. Modular Search, Discover Feed & Trailer Preview Engine
  ipcMain.handle('search:query', async (_event, query: string) => {
    return searchService.search(query);
  });

  ipcMain.handle(
    'search:discover',
    async (_event, category?: DiscoverCategory, forceRefresh?: boolean) => {
      return searchService.getDiscoverFeed(category || 'trending', Boolean(forceRefresh));
    }
  );

  ipcMain.handle(
    'search:mediaReleases',
    async (_event, imdbId: string, type: MediaType, title?: string) => {
      return searchService.fetchMediaReleases(imdbId, type, title);
    }
  );

  ipcMain.handle(
    'search:episodeReleases',
    async (_event, imdbId: string, season: number, episode: number) => {
      return searchService.fetchEpisodeReleases(imdbId, season, episode);
    }
  );

  ipcMain.handle('media:getPreview', async (_event, item: MediaSearchItem) => {
    return searchService.getMediaPreview(item);
  });

  ipcMain.handle('search:probeUrl', async (_event, url: string) => {
    return searchService.probeUrl(url);
  });

  ipcMain.handle('debrid:resolve', async (_event, magnetOrUrl: string) => {
    return realDebridResolver.resolveMagnetOrLink(magnetOrUrl);
  });

  // 3. Intelligent Auto-Subtitle Engine
  ipcMain.handle('subtitles:search', async (_event, payload: SubtitleSearchPayload) => {
    return subtitleService.searchSubtitles(payload);
  });

  ipcMain.handle('subtitles:download', async (_event, payload: SubtitleDownloadPayload) => {
    const saved = await subtitleService.downloadAndSaveSideBySide(payload);
    if (payload.gid) {
      const task = appStore.getTask(payload.gid);
      if (task) {
        const filtered = task.savedSubtitles.filter(
          (s) => s.language.toLowerCase() !== saved.language.toLowerCase()
        );
        task.savedSubtitles = [...filtered, saved];
        const langs = task.savedSubtitles.map((s) => s.language.toUpperCase()).join('+');
        task.subtitleStatus = `Subtitles: Synced ${langs}`;
        appStore.upsertTask(task);
      }
    }
    return saved;
  });

  // 4. Settings & System Utilities
  ipcMain.handle('settings:get', async () => {
    return appStore.getSettings();
  });

  ipcMain.handle('settings:update', async (_event, partial: Partial<AppSettings>) => {
    const updated = appStore.updateSettings(partial);
    if (partial.globalSpeedLimitKbps !== undefined || partial.speedLimiterEnabled !== undefined) {
      const effectiveLimit = updated.speedLimiterEnabled ? updated.globalSpeedLimitKbps : 0;
      await aria2Controller.setSpeedLimit({ globalLimitKbps: effectiveLimit });
    }
    return updated;
  });

  ipcMain.handle('system:openFolder', async (_event, filePathOrDir?: string) => {
    const target = filePathOrDir || appStore.getSettings().downloadDir;
    try {
      if (fs.existsSync(target) && fs.statSync(target).isFile()) {
        shell.showItemInFolder(target);
      } else {
        if (!fs.existsSync(target)) {
          fs.mkdirSync(target, { recursive: true });
        }
        await shell.openPath(target);
      }
      return true;
    } catch {
      return false;
    }
  });

  ipcMain.handle('system:openExternal', async (_event, url: string) => {
    try {
      if (
        typeof url === 'string' &&
        (url.startsWith('https://') ||
          url.startsWith('http://') ||
          url.startsWith('mailto:'))
      ) {
        await shell.openExternal(url);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  });
}

app.whenReady().then(async () => {
  // Ensure YouTube trailer embeds work cleanly in packaged Electron (file://) without Error 153
  session.defaultSession.webRequest.onBeforeSendHeaders(
    {
      urls: [
        'https://www.youtube-nocookie.com/*',
        'https://www.youtube.com/*',
        'https://youtube-nocookie.com/*',
      ],
    },
    (details, callback) => {
      details.requestHeaders['Referer'] = 'https://kinetix.arham.dev/';
      callback({ requestHeaders: details.requestHeaders });
    }
  );

  registerIpcHandlers();
  await aria2Controller.initialize();

  // Broadcast 500ms telemetry to renderer over IPC
  aria2Controller.onTelemetry((snapshot) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('telemetry:update', snapshot);
    }
  });

  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('before-quit', async (event) => {
  if (!isQuitting) {
    event.preventDefault();
    isQuitting = true;
    await aria2Controller.shutdown();
    app.quit();
  }
});

app.on('will-quit', () => {
  appStore.save();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
