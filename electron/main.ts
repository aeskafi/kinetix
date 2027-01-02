import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  powerMonitor,
  safeStorage,
  session,
  shell,
  systemPreferences,
} from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AddDownloadPayload,
  AnimeCategory,
  AnimeLaunchCliPayload,
  AnimePlayExternalPayload,
  AnimeResolvePayload,
  AppSettings,
  DiscoverCategory,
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
} from '../src/types/ipc';
import { appStore } from './services/store/appStore';
import { repositoryService } from './services/repository/repositoryService';
import { aria2Controller } from './services/aria2/aria2RpcClient';
import { torrentStreamServer } from './services/stream/torrentStreamServer';
import { searchService } from './services/search/searchService';
import { animeService } from './services/anime/animeService';
import { subtitleService } from './services/subtitles/subtitleService';
import { realDebridResolver } from './services/debrid/realDebrid';
import { createOsBiometricAdapter } from './services/security/biometrics';
import { SecurityService } from './services/security/securityService';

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
let securityService: SecurityService;

function initSecurity(): void {
  const biometrics = createOsBiometricAdapter(systemPreferences);
  securityService = new SecurityService(
    appStore.getUserDataDir(),
    [appStore.getStorePath(), repositoryService.getRepoPath()],
    safeStorage,
    biometrics,
    {
      onBeforeEncryptVault: () => {
        appStore.save();
      },
      onAfterDecryptVault: () => {
        appStore.load();
        repositoryService.load();
        searchService.clearCache();
      },
      onLockStateChanged: (locked, keepDownloadsActive) => {
        if (locked && !keepDownloadsActive) {
          void aria2Controller.pauseAll();
        }
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('security:lockChanged', locked);
        }
      },
    }
  );

  // Wire OS Keychain secret encryption for Real-Debrid / OpenSubtitles / SubDL / Prowlarr API keys
  appStore.setSecretCodec({
    encrypt: (plain) => securityService.encryptSecretString(plain),
    decrypt: (stored) => securityService.decryptSecretString(stored),
  });

  if (!securityService.isLocked()) {
    const s = appStore.getSettings();
    securityService.syncDisplayPrefs(s.uiLanguage || 'en', s.theme || 'dark');
  }
}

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

  mainWindow.on('minimize', () => {
    void securityService.getStatus().then((st) => {
      if (st.enabled && st.lockOnMinimize && !st.locked) {
        securityService.lockNow();
      }
    });
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function registerIpcHandlers(): void {
  // --- 0. Security & App Lock IPC (always accessible for status/unlock) ---
  ipcMain.handle('security:getStatus', () => securityService.getStatus());
  ipcMain.handle('security:setPin', (_e, pin: string) => securityService.setPin(pin));
  ipcMain.handle('security:removePin', () => securityService.removePin());
  ipcMain.handle('security:setPattern', (_e, pattern: number[]) =>
    securityService.setPattern(pattern)
  );
  ipcMain.handle('security:removePattern', () => securityService.removePattern());
  ipcMain.handle('security:setPassword', (_e, password: string) =>
    securityService.setPassword(password)
  );
  ipcMain.handle('security:removePassword', () => securityService.removePassword());
  ipcMain.handle('security:updatePolicy', (_e, patch: SecurityPolicyPatch) =>
    securityService.updatePolicy(patch)
  );
  ipcMain.handle(
    'security:setVaultEncrypted',
    (_e, enabled: boolean, verify?: { method: LockMethod; value: string }) =>
      securityService.setVaultEncrypted(enabled, verify)
  );
  ipcMain.handle('security:disableLock', () => securityService.disableLock());
  ipcMain.handle('security:lockNow', () => securityService.lockNow());
  ipcMain.handle('security:unlock', (_e, method: LockMethod, value: string) =>
    securityService.unlock(method, value)
  );
  ipcMain.handle('security:unlockBiometric', () => securityService.unlockBiometric());
  ipcMain.handle('security:testBiometric', () => securityService.testBiometric());
  ipcMain.handle('security:notifyActivity', () => {
    securityService.notifyActivity();
  });

  // Main-Process IPC Lock Gate — blocks all data/action IPC channels while locked
  const handleUnlocked = <Args extends unknown[], R>(
    channel: string,
    fn: (...args: Args) => R | Promise<R>
  ) => {
    ipcMain.handle(channel, async (_event, ...args) => {
      if (securityService.isLocked()) {
        throw new Error('APP_LOCKED');
      }
      securityService.notifyActivity();
      return fn(...(args as Args));
    });
  };

  // 1. Download Manager & Aria2 RPC Controller
  handleUnlocked('download:add', (payload: AddDownloadPayload) =>
    aria2Controller.addDownload(payload)
  );
  handleUnlocked('download:pause', (gid: string) => aria2Controller.pauseDownload(gid));
  handleUnlocked('download:resume', (gid: string) => aria2Controller.resumeDownload(gid));
  handleUnlocked('download:pauseAll', () => aria2Controller.pauseAll());
  handleUnlocked('download:resumeAll', () => aria2Controller.resumeAll());
  handleUnlocked('download:remove', (gid: string, deleteFiles?: boolean) =>
    aria2Controller.removeDownload(gid, deleteFiles)
  );
  handleUnlocked('download:clearCompleted', () => aria2Controller.clearCompleted());
  handleUnlocked('download:setSpeedLimit', (payload: SpeedLimitPayload) =>
    aria2Controller.setSpeedLimit(payload)
  );
  handleUnlocked('download:list', () => aria2Controller.getTelemetrySnapshot());

  // 2. Modular Search, Discover Feed & Trailer Preview Engine
  handleUnlocked('search:query', (query: string) => searchService.search(query));
  handleUnlocked(
    'search:discover',
    (category?: DiscoverCategory, forceRefresh?: boolean, page?: number) =>
      searchService.getDiscoverFeed(category || 'trending', Boolean(forceRefresh), page || 1)
  );
  handleUnlocked('search:mediaReleases', (imdbId: string, type: MediaType, title?: string) =>
    searchService.fetchMediaReleases(imdbId, type, title)
  );
  handleUnlocked('search:episodeReleases', (imdbId: string, season: number, episode: number) =>
    searchService.fetchEpisodeReleases(imdbId, season, episode)
  );
  handleUnlocked('media:getPreview', (item: MediaSearchItem) =>
    searchService.getMediaPreview(item)
  );
  handleUnlocked('search:probeUrl', (url: string) => searchService.probeUrl(url));
  handleUnlocked('debrid:resolve', (magnetOrUrl: string) =>
    realDebridResolver.resolveMagnetOrLink(magnetOrUrl)
  );
  handleUnlocked('stream:startTorrent', (magnetOrUrl: string, title?: string) =>
    torrentStreamServer.startStream(magnetOrUrl, title)
  );
  handleUnlocked('stream:status', (streamId: string) =>
    torrentStreamServer.getStreamStatus(streamId)
  );
  handleUnlocked('stream:stop', (streamId: string) =>
    torrentStreamServer.stopStream(streamId)
  );

  // 3. Dynamic Repository Manager (Trackers, Providers, Catalogs, Import/Export)
  handleUnlocked('repo:get', () => repositoryService.getBundle());
  handleUnlocked('repo:summary', () => repositoryService.getSummary());
  handleUnlocked(
    'repo:importText',
    (rawContent: string, mode: RepositoryImportMode, sourceLabel?: string) =>
      repositoryService.importFromRawContent(rawContent, mode, sourceLabel)
  );
  handleUnlocked('repo:importUrl', (url: string, mode: RepositoryImportMode) =>
    repositoryService.importFromUrl(url, mode)
  );
  handleUnlocked('repo:importFile', async (mode: RepositoryImportMode) => {
    const picked = await dialog.showOpenDialog({
      title: 'Import Kinetix Repository or Tracker List',
      properties: ['openFile'],
      filters: [
        { name: 'Kinetix Repositories & Lists', extensions: ['json', 'gz', 'txt'] },
        { name: 'All Files', extensions: ['*'] },
      ],
    });
    if (picked.canceled || picked.filePaths.length === 0) return null;
    const filePath = picked.filePaths[0];
    const buf = fs.readFileSync(filePath);
    return repositoryService.importFromBuffer(buf, mode, path.basename(filePath));
  });
  handleUnlocked('repo:exportFile', async (options: RepositoryExportOptions) => {
    const built = repositoryService.buildExportPayload(options);
    const saved = await dialog.showSaveDialog({
      title: 'Export Kinetix Repository',
      defaultPath: built.suggestedFilename,
      filters: [
        options.format === 'trackers.txt'
          ? { name: 'Tracker List (*.txt)', extensions: ['txt'] }
          : options.format === 'json.gz'
          ? { name: 'Compressed Repository (*.json.gz)', extensions: ['gz'] }
          : { name: 'Kinetix Repository JSON (*.json)', extensions: ['json'] },
      ],
    });
    if (saved.canceled || !saved.filePath) return null;
    fs.writeFileSync(saved.filePath, built.buffer);
    return saved.filePath;
  });
  handleUnlocked('repo:exportText', (options: RepositoryExportOptions) =>
    repositoryService.buildExportPayload(options).text
  );
  handleUnlocked('repo:addTracker', (url: string, source?: string) =>
    repositoryService.addTracker(url, source)
  );
  handleUnlocked('repo:toggleTracker', (url: string, enabled: boolean) =>
    repositoryService.toggleTracker(url, enabled)
  );
  handleUnlocked('repo:removeTracker', (url: string) => repositoryService.removeTracker(url));
  handleUnlocked('repo:syncTrackerSub', (id: string) =>
    repositoryService.syncTrackerSubscription(id)
  );
  handleUnlocked('repo:upsertProvider', (provider: ProviderEndpointConfig) =>
    repositoryService.upsertProvider(provider)
  );
  handleUnlocked('repo:toggleProvider', (id: string, enabled: boolean) =>
    repositoryService.toggleProvider(id, enabled)
  );
  handleUnlocked('repo:removeProvider', (id: string) =>
    repositoryService.removeProvider(id)
  );
  handleUnlocked('repo:toggleCatalogPack', (id: string, enabled: boolean) =>
    repositoryService.toggleCatalogPack(id, enabled)
  );
  handleUnlocked('repo:removeCatalogPack', (id: string) =>
    repositoryService.removeCatalogPack(id)
  );
  handleUnlocked('repo:addCustomCatalogItem', (packId: string, item: MediaSearchItem) =>
    repositoryService.addCustomCatalogItem(packId, item)
  );
  handleUnlocked('repo:clear', () => repositoryService.clearRepository());

  // 4. Intelligent Auto-Subtitle Engine
  handleUnlocked('subtitles:search', (payload: SubtitleSearchPayload) =>
    subtitleService.searchSubtitles(payload)
  );

  // 4b. Anime Hub (ani-cli / AniList / Jikan / mpv integration)
  handleUnlocked('anime:detectTools', () => animeService.detectTools(true));
  handleUnlocked(
    'anime:discover',
    (category?: AnimeCategory, genre?: string, forceRefresh?: boolean, page?: number) =>
      animeService.discoverAnime(category || 'trending', genre, Boolean(forceRefresh), page || 1)
  );
  handleUnlocked('anime:search', (query: string, genre?: string) =>
    animeService.searchAnime(query, genre)
  );
  handleUnlocked(
    'anime:getEpisodes',
    (
      title: string,
      totalEpisodesHint?: number | null,
      anilistId?: number,
      malId?: number
    ) => animeService.getEpisodes(title, totalEpisodesHint, anilistId, malId)
  );
  handleUnlocked('anime:resolveStreams', (payload: AnimeResolvePayload) =>
    animeService.resolveEpisodeStreams(payload)
  );
  handleUnlocked('anime:playExternal', (payload: AnimePlayExternalPayload) =>
    animeService.playExternal(payload)
  );
  handleUnlocked('anime:launchAniCli', (payload: AnimeLaunchCliPayload) =>
    animeService.launchAniCli(payload)
  );
  handleUnlocked('anime:installAniCli', () => animeService.installAniCli());
  handleUnlocked('subtitles:download', async (payload: SubtitleDownloadPayload) => {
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

  // 5. Settings & System Utilities
  handleUnlocked('settings:get', () => appStore.getSettings());
  handleUnlocked('settings:update', async (partial: Partial<AppSettings>) => {
    const updated = appStore.updateSettings(partial);
    securityService.syncDisplayPrefs(updated.uiLanguage || 'en', updated.theme || 'dark');
    if (partial.globalSpeedLimitKbps !== undefined || partial.speedLimiterEnabled !== undefined) {
      const effectiveLimit = updated.speedLimiterEnabled ? updated.globalSpeedLimitKbps : 0;
      await aria2Controller.setSpeedLimit({ globalLimitKbps: effectiveLimit });
    }
    return updated;
  });

  handleUnlocked('system:selectFolder', async (defaultPath?: string) => {
    const startPath = appStore.ensureWritableDownloadDir(defaultPath);
    const picked = await dialog.showOpenDialog({
      title: 'Select Download Directory',
      defaultPath: startPath,
      properties: ['openDirectory', 'createDirectory'],
    });
    if (picked.canceled || picked.filePaths.length === 0) return null;
    return picked.filePaths[0];
  });

  handleUnlocked('system:openFolder', async (filePathOrDir?: string) => {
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

  handleUnlocked('system:openExternal', async (url: string) => {
    try {
      if (
        typeof url === 'string' &&
        (url.startsWith('https://') ||
          url.startsWith('http://') ||
          url.startsWith('mailto:'))
      ) {
        const safeUrl = url.startsWith('mailto:')
          ? url.replace(/\s+/g, '%20')
          : url;
        await shell.openExternal(safeUrl);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  });
}

app.whenReady().then(async () => {
  initSecurity();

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

  // System sleep / screen lock auto-lock hooks
  const handleSystemSleepOrLock = () => {
    void securityService.getStatus().then((st) => {
      if (st.enabled && st.lockOnSystemSleep && !st.locked) {
        securityService.lockNow();
      }
    });
  };
  powerMonitor.on('suspend', handleSystemSleepOrLock);
  powerMonitor.on('lock-screen', handleSystemSleepOrLock);

  registerIpcHandlers();
  await aria2Controller.initialize();

  // Broadcast 500ms telemetry to renderer ONLY when unlocked (zero data leakage while locked)
  aria2Controller.onTelemetry((snapshot) => {
    if (mainWindow && !mainWindow.isDestroyed() && !securityService.isLocked()) {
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
    securityService?.stopTimers();
    torrentStreamServer.stopAll();
    await aria2Controller.shutdown();
    securityService?.flushVaultOnClose();
    app.quit();
  }
});

app.on('will-quit', () => {
  if (!securityService?.isLocked()) {
    appStore.save();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
