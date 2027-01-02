import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  X,
  Keyboard,
  HardDrive,
  Star,
  Globe,
  Mail,
} from 'lucide-react';
import type {
  AddDownloadPayload,
  AppSettings,
  DownloadTaskItem,
  MediaRelease,
  MediaSearchItem,
  RepositorySummary,
  SavedSubtitleInfo,
  SecurityStatus,
  TelemetryBroadcast,
  UiLanguage,
} from './types/ipc';
import { I18nProvider } from './i18n';
import { TopToolbar } from './components/TopToolbar';
import { SearchDiscoveryView } from './components/SearchDiscoveryView';
import { AnimeHubView } from './components/AnimeHubView';
import { DownloadQueueTable } from './components/DownloadQueueTable';
import { InspectorDrawer, type InspectorTab } from './components/InspectorDrawer';
import { AddUrlModal } from './components/AddUrlModal';
import { SettingsModal } from './components/SettingsModal';
import { SubtitlePreviewModal } from './components/SubtitlePreviewModal';
import { AboutFeedbackModal } from './components/AboutFeedbackModal';
import { MediaPreviewModal } from './components/MediaPreviewModal';
import { RepositoryManagerModal } from './components/RepositoryManagerModal';
import { LockScreen } from './components/LockScreen';
import { MobileBottomNav } from './components/MobileBottomNav';
import {
  UpdateModal,
  checkForLatestUpdate,
  type UpdateInfo,
} from './components/UpdateModal';
import { APP_VERSION } from './utils/version';

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  uiLanguage: 'en',
  downloadDir: '~/Downloads/Kinetix',
  maxConnectionsPerServer: 16,
  splitSegments: 16,
  globalSpeedLimitKbps: 0,
  speedLimiterEnabled: false,
  autoDownloadSubtitles: true,
  preferredSubtitleLanguages: ['fa', 'en'],
  shutdownOnComplete: false,
  realDebridApiKey: '',
  openSubtitlesApiKey: '',
  subdlApiKey: '',
  prowlarrUrl: '',
  prowlarrApiKey: '',
};

interface ToastItem {
  id: string;
  title: string;
  subtitle?: string;
  type: 'success' | 'error';
  actionLabel?: string;
  onAction?: () => void;
}

function playCompletionChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [587.33, 880]; // D5 -> A5 crisp pleasant completion chime
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.11);
      gain.gain.setValueAtTime(0.0001, now + i * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.12, now + i * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.11 + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.11);
      osc.stop(now + i * 0.11 + 0.26);
    });
    setTimeout(() => void ctx.close().catch(() => {}), 700);
  } catch {
    // ignore audio errors in headless or blocked environments
  }
}

export const App: React.FC = () => {
  const searchInputRef = useRef<HTMLInputElement>(null);
  const seenCompletedRef = useRef<Set<string> | null>(null);

  const [securityReady, setSecurityReady] = useState(false);
  const [securityStatus, setSecurityStatus] = useState<SecurityStatus | null>(null);
  const [activeView, setActiveView] = useState<'downloads' | 'search' | 'anime'>('search');
  const [externalSearchReq, setExternalSearchReq] = useState<{
    query: string;
    nonce: number;
  } | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [repoSummary, setRepoSummary] = useState<RepositorySummary | null>(null);
  const [repoVersion, setRepoVersion] = useState(0);
  const [telemetry, setTelemetry] = useState<TelemetryBroadcast>({
    tasks: [],
    globalDownloadSpeed: 0,
    globalUploadSpeed: 0,
    activeCount: 0,
    waitingCount: 0,
    stoppedCount: 0,
    aria2Connected: true,
  });

  const [selectedGid, setSelectedGid] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('segments');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isRepoModalOpen, setIsRepoModalOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<'general' | 'security'>('general');
  const [isAboutModalOpen, setIsAboutModalOpen] = useState(false);
  const [availableUpdate, setAvailableUpdate] = useState<UpdateInfo | null>(null);
  const [splashMinDone, setSplashMinDone] = useState(false);
  const [splashPhase, setSplashPhase] = useState<'intro' | 'exiting' | 'done'>('intro');
  const [subPreview, setSubPreview] = useState<{
    imdbId: string;
    releaseTitle: string;
  } | null>(null);
  const [previewItem, setPreviewItem] = useState<MediaSearchItem | null>(null);
  const [previewStreamRelease, setPreviewStreamRelease] = useState<MediaRelease | null>(
    null
  );
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [systemPrefersLight, setSystemPrefersLight] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: light)').matches
      : false
  );

  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const handler = (e: MediaQueryListEvent) => setSystemPrefersLight(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const activeThemeSetting =
    securityStatus?.locked ? securityStatus.theme : settings.theme || 'dark';
  const resolvedTheme: 'dark' | 'light' =
    activeThemeSetting === 'system'
      ? systemPrefersLight
        ? 'light'
        : 'dark'
      : activeThemeSetting === 'light'
      ? 'light'
      : 'dark';

  const activeLanguage: UiLanguage = securityStatus?.locked
    ? securityStatus.uiLanguage || 'en'
    : settings.uiLanguage || 'en';

  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === 'light') {
      root.classList.add('light');
      root.classList.remove('dark');
    } else {
      root.classList.add('dark');
      root.classList.remove('light');
    }
  }, [resolvedTheme]);

  const pushToast = (
    title: string,
    subtitle?: string,
    type: 'success' | 'error' = 'success',
    actionLabel?: string,
    onAction?: () => void
  ) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [
      ...prev.slice(-2),
      { id, title, subtitle, type, actionLabel, onAction },
    ]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  };

  const loadUnlockedData = useCallback(async () => {
    try {
      const [s, snap, summary] = await Promise.all([
        window.kinetix.getSettings(),
        window.kinetix.getDownloads(),
        window.kinetix.getRepositorySummary(),
      ]);
      setSettings(s);
      setTelemetry(snap);
      setRepoSummary(summary);
      if (snap.tasks.length > 0) {
        setSelectedGid((prev) => prev || snap.tasks[0].gid);
      }
    } catch {
      // May throw APP_LOCKED if locked concurrently
    }
  }, []);

  const refreshSecurityAndData = useCallback(async () => {
    const sec = await window.kinetix.security.getStatus();
    setSecurityStatus(sec);
    setSecurityReady(true);
    if (!sec.locked) {
      await loadUnlockedData();
    }
  }, [loadUnlockedData]);

  useEffect(() => {
    void refreshSecurityAndData();

    const unsubTelemetry = window.kinetix.onTelemetryUpdate((snap) => {
      const completedNow = snap.tasks.filter((t) => t.status === 'complete');
      if (seenCompletedRef.current === null) {
        seenCompletedRef.current = new Set(completedNow.map((t) => t.gid));
      } else {
        let played = false;
        for (const task of completedNow) {
          if (!seenCompletedRef.current.has(task.gid)) {
            seenCompletedRef.current.add(task.gid);
            if (!played) {
              playCompletionChime();
              played = true;
            }
            pushToast('Download Complete', task.fileName, 'success');
          }
        }
      }
      setTelemetry(snap);
      setSelectedGid((prev) => {
        if (prev && snap.tasks.some((t) => t.gid === prev)) return prev;
        return snap.tasks[0]?.gid || null;
      });
    });

    const unsubLock = window.kinetix.onLockStateChanged((locked) => {
      if (locked) {
        setIsAddModalOpen(false);
        setIsSettingsOpen(false);
        setIsRepoModalOpen(false);
        setIsAboutModalOpen(false);
        setSubPreview(null);
        setPreviewItem(null);
      }
      void window.kinetix.security.getStatus().then((sec) => {
        setSecurityStatus(sec);
        if (!locked) {
          void loadUnlockedData();
          setRepoVersion((v) => v + 1);
        }
      });
    });

    return () => {
      unsubTelemetry();
      unsubLock();
    };
  }, [refreshSecurityAndData, loadUnlockedData]);

  // Throttled user activity ping for main-process idle auto-lock
  useEffect(() => {
    if (!securityStatus?.enabled || securityStatus.locked) return;
    let lastPing = 0;
    const ping = () => {
      const now = Date.now();
      if (now - lastPing > 15000) {
        lastPing = now;
        void window.kinetix.security.notifyActivity();
      }
    };
    window.addEventListener('pointerdown', ping);
    window.addEventListener('keydown', ping);
    return () => {
      window.removeEventListener('pointerdown', ping);
      window.removeEventListener('keydown', ping);
    };
  }, [securityStatus?.enabled, securityStatus?.locked]);

  const handleRepositoryChanged = useCallback(() => {
    void window.kinetix.getRepositorySummary().then(setRepoSummary);
    setRepoVersion((v) => v + 1);
  }, []);

  const handleToggleTheme = async () => {
    const nextTheme = resolvedTheme === 'dark' ? 'light' : 'dark';
    const updated = await window.kinetix.updateSettings({ theme: nextTheme });
    setSettings(updated);
    pushToast(
      nextTheme === 'light'
        ? 'Switched to Light Mode (Daylight)'
        : 'Switched to Dark Mode (IDM Pro)',
      'Theme preference saved (Ctrl+Shift+L)'
    );
  };

  const handleChangeLanguage = async (lang: UiLanguage) => {
    const updated = await window.kinetix.updateSettings({ uiLanguage: lang });
    setSettings(updated);
  };

  const handleLockNow = async () => {
    if (!securityStatus?.enabled) return;
    const next = await window.kinetix.security.lockNow();
    setSecurityStatus(next);
  };

  const selectedTask: DownloadTaskItem | null =
    telemetry.tasks.find((t) => t.gid === selectedGid) || telemetry.tasks[0] || null;

  // Global Desktop Keyboard Shortcuts
  useEffect(() => {
    if (securityStatus?.locked) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInputFocused =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'l') {
        if (securityStatus?.enabled) {
          e.preventDefault();
          void handleLockNow();
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setActiveView('search');
        setTimeout(() => searchInputRef.current?.focus(), 40);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setActiveView('downloads');
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setIsAddModalOpen(true);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        void handleToggleTheme();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key === ',') {
        e.preventDefault();
        setSettingsInitialTab('general');
        setIsSettingsOpen(true);
        return;
      }

      if (e.key === 'Escape') {
        setIsAddModalOpen(false);
        setIsSettingsOpen(false);
        setIsRepoModalOpen(false);
        setIsAboutModalOpen(false);
        setSubPreview(null);
        setPreviewItem(null);
        return;
      }

      if (!isInputFocused && e.code === 'Space' && activeView === 'downloads' && selectedTask) {
        e.preventDefault();
        if (selectedTask.status === 'active') {
          void window.kinetix.pauseDownload(selectedTask.gid);
        } else if (selectedTask.status !== 'complete') {
          void window.kinetix.resumeDownload(selectedTask.gid);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeView, selectedTask, securityStatus?.enabled, securityStatus?.locked]);

  const handleAddDownload = async (payload: AddDownloadPayload) => {
    const created = await window.kinetix.addDownload(payload);
    setSelectedGid(created.gid);
    setActiveView('downloads');
    pushToast(
      `Started: ${created.fileName}`,
      created.autoSubtitles
        ? `Auto-syncing ${created.subtitleLanguages.map((l) => l.toUpperCase()).join('+')} subtitles`
        : 'Added to aria2c queue'
    );
  };

  const handleStartFromSearch = async (
    item: MediaSearchItem,
    release: MediaRelease,
    autoSubs: boolean,
    useDebrid = false
  ) => {
    try {
      let urlOrMagnet =
        release.magnetUri ||
        release.directUrl ||
        release.torrentUrl ||
        '';
      const hasKnownExt = /\.(mkv|mp4|webm|avi|mov|m4v|iso|zip|tar\.gz|img)(\s|$)/i.test(
        release.title
      );
      let fileName = hasKnownExt
        ? release.title.replace(/\s+\(.*\)$/, '')
        : `${release.title}.mkv`;
      let sizeHint = release.sizeBytes;

      if (useDebrid && settings.realDebridApiKey) {
        const resolved = await window.kinetix.resolveRealDebrid(urlOrMagnet);
        urlOrMagnet = resolved.directUrl;
        fileName = resolved.filename;
        sizeHint = resolved.sizeBytes;
      }

      const created = await window.kinetix.addDownload({
        urlOrMagnet,
        fileName,
        targetDir: settings.downloadDir,
        imdbId: item.imdbId,
        releaseTitle: release.title,
        autoSubtitles: autoSubs,
        subtitleLanguages: settings.preferredSubtitleLanguages,
        totalSizeHint: sizeHint,
      });

      setSelectedGid(created.gid);
      pushToast(
        `Queued: ${release.title}`,
        autoSubs
          ? `Aria2c 16-split active • Auto-Subtitles (${settings.preferredSubtitleLanguages
              .map((l) => l.toUpperCase())
              .join('+')})`
          : 'Aria2c 16-split transfer started in background',
        'success',
        'View in Queue →',
        () => setActiveView('downloads')
      );
    } catch (err: any) {
      const rawMsg = String(err?.message || 'Check aria2c RPC or network connection');
      const cleanMsg = rawMsg.replace(
        /^Error invoking remote method '[^']+':\s*(Error:\s*)?/i,
        ''
      );
      pushToast('Failed to start download', cleanMsg, 'error');
    }
  };

  const handleToggleSpeedLimiter = async () => {
    const nextEnabled = !settings.speedLimiterEnabled;
    const limitKbps = nextEnabled
      ? settings.globalSpeedLimitKbps > 0
        ? settings.globalSpeedLimitKbps
        : 5120
      : 0;

    await window.kinetix.setSpeedLimit({ globalLimitKbps: limitKbps });
    const updated = await window.kinetix.updateSettings({
      speedLimiterEnabled: nextEnabled,
      globalSpeedLimitKbps: limitKbps || 5120,
    });
    setSettings(updated);
  };

  const handleToggleSubtitleLang = async (lang: string) => {
    const current = settings.preferredSubtitleLanguages;
    const exists = current.includes(lang);
    const nextLangs = exists ? current.filter((l) => l !== lang) : [...current, lang];
    const updated = await window.kinetix.updateSettings({
      preferredSubtitleLanguages: nextLangs.length > 0 ? nextLangs : ['en'],
    });
    setSettings(updated);
  };

  const handleSubtitleSaved = (gid: string, saved: SavedSubtitleInfo) => {
    setTelemetry((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => {
        if (t.gid !== gid) return t;
        const others = t.savedSubtitles.filter((s) => s.language !== saved.language);
        const nextSaved = [...others, saved];
        const langs = nextSaved.map((s) => s.language.toUpperCase()).join('+');
        return {
          ...t,
          savedSubtitles: nextSaved,
          subtitleStatus: `Subtitles: Synced ${langs}`,
        };
      }),
    }));
    pushToast(
      `Saved .${saved.language}.srt Subtitle`,
      saved.filePath.split(/[\\/]/).pop()
    );
  };

  // Keep branded splash screen visible briefly so the real logo & version badge shine
  useEffect(() => {
    const splashTimer = window.setTimeout(() => setSplashMinDone(true), 950);
    return () => window.clearTimeout(splashTimer);
  }, []);

  // Trigger Twitter-style zoom-out reveal once engine & intro timer are both ready
  useEffect(() => {
    if (!securityReady || !splashMinDone || splashPhase !== 'intro') return;
    setSplashPhase('exiting');
    const exitTimer = window.setTimeout(() => setSplashPhase('done'), 640);
    return () => window.clearTimeout(exitTimer);
  }, [securityReady, splashMinDone, splashPhase]);

  // Silent background check for newer GitHub releases after app launch
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void checkForLatestUpdate(false).then((info) => {
        if (info) setAvailableUpdate(info);
      });
    }, 3200);
    return () => window.clearTimeout(timer);
  }, []);

  const splashOverlay =
    splashPhase !== 'done' ? (
      <div
        aria-hidden={splashPhase === 'exiting'}
        className={`fixed inset-0 z-[120] bg-[#090c12] flex flex-col items-center justify-center overflow-hidden ${
          splashPhase === 'exiting' ? 'kx-splash-backdrop-exit pointer-events-none' : ''
        }`}
      >
        {/* Ambient Radial Glow */}
        <div
          className={`pointer-events-none absolute w-[26rem] h-[26rem] rounded-full bg-gradient-to-br from-blue-600/20 via-indigo-600/15 to-cyan-500/10 blur-3xl ${
            splashPhase === 'exiting' ? 'kx-splash-meta-exit' : ''
          }`}
        />

        {/* Real Kinetix Icon with Breathe -> Anticipation -> Huge Zoom-Vanish */}
        <div
          className={`relative z-10 w-24 h-24 rounded-3xl overflow-hidden shadow-2xl shadow-blue-950/60 ring-1 ring-white/15 mb-5 ${
            splashPhase === 'exiting' ? 'kx-splash-icon-exit' : 'kx-splash-icon-intro'
          }`}
        >
          <img
            src="./icon.png"
            alt="Kinetix"
            className="w-full h-full object-cover"
          />
        </div>

        {/* Title, Subtitle & Shimmer Progress Bar */}
        <div
          className={`relative z-10 flex flex-col items-center ${
            splashPhase === 'exiting' ? 'kx-splash-meta-exit' : ''
          }`}
        >
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-white">
            Kinetix
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Initializing media engine...
          </p>
          <div className="mt-4 w-36 h-1 rounded-full bg-[#151c2c] overflow-hidden border border-white/5">
            <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-blue-500 via-indigo-400 to-cyan-400 kx-splash-shimmer" />
          </div>
        </div>

        {/* Version Pill */}
        <div
          className={`absolute bottom-[max(1.75rem,env(safe-area-inset-bottom))] z-10 flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#101520]/90 backdrop-blur-md border border-[#1f293d] shadow-lg ${
            splashPhase === 'exiting' ? 'kx-splash-meta-exit' : ''
          }`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_6px_#34d399]" />
          <span className="text-[11px] font-mono font-semibold text-slate-200 tabular-nums">
            v{APP_VERSION}
          </span>
        </div>
      </div>
    ) : null;

  if (!securityReady) {
    return splashOverlay;
  }

  if (securityStatus?.locked) {
    return (
      <I18nProvider lang={activeLanguage}>
        <LockScreen
          status={securityStatus}
          onUnlocked={() => {
            void refreshSecurityAndData();
            setRepoVersion((v) => v + 1);
          }}
        />
        {splashOverlay}
      </I18nProvider>
    );
  }

  return (
    <I18nProvider lang={activeLanguage}>
      {splashOverlay}
      <div className="h-[100dvh] w-screen flex flex-col bg-[#090c12] text-slate-100 overflow-hidden pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
        {/* IDM Top Action Toolbar */}
        <TopToolbar
          activeView={activeView}
          onViewChange={setActiveView}
          selectedTask={selectedTask}
          settings={settings}
          securityStatus={securityStatus}
          repoSummary={repoSummary}
          resolvedTheme={resolvedTheme}
          globalDownloadSpeed={telemetry.globalDownloadSpeed}
          globalUploadSpeed={telemetry.globalUploadSpeed}
          aria2Connected={telemetry.aria2Connected}
          activeCount={telemetry.activeCount}
          totalTaskCount={
            telemetry.tasks.filter(
              (t) =>
                t.status === 'active' ||
                t.status === 'waiting' ||
                t.status === 'paused'
            ).length
          }
          onOpenAddModal={() => setIsAddModalOpen(true)}
          onOpenRepoModal={() => setIsRepoModalOpen(true)}
          onOpenSettingsModal={(tab = 'general') => {
            setSettingsInitialTab(tab);
            setIsSettingsOpen(true);
          }}
          onOpenAboutModal={() => setIsAboutModalOpen(true)}
          onToggleTheme={handleToggleTheme}
          onChangeLanguage={handleChangeLanguage}
          onLockNow={handleLockNow}
          onResumeSelected={() => {
            if (selectedTask) void window.kinetix.resumeDownload(selectedTask.gid);
          }}
          onPauseSelected={() => {
            if (selectedTask) void window.kinetix.pauseDownload(selectedTask.gid);
          }}
          onResumeAll={() => void window.kinetix.resumeAllDownloads()}
          onPauseAll={() => void window.kinetix.pauseAllDownloads()}
          onRemoveSelected={() => {
            if (selectedTask) void window.kinetix.removeDownload(selectedTask.gid, false);
          }}
          onOpenFolder={() =>
            void window.kinetix.openFolder(selectedTask?.filePath || settings.downloadDir)
          }
          onToggleSpeedLimiter={handleToggleSpeedLimiter}
          onToggleSubtitleLang={handleToggleSubtitleLang}
        />

        {/* Main Workspace Views */}
        <div
          className={
            activeView === 'search'
              ? 'flex-1 flex flex-col overflow-hidden kinetix-view-enter'
              : 'hidden'
          }
        >
          <SearchDiscoveryView
            settings={settings}
            repoSummary={repoSummary}
            repoVersion={repoVersion}
            searchInputRef={searchInputRef}
            externalSearchRequest={externalSearchReq}
            onStartDownload={handleStartFromSearch}
            onOpenQueue={() => setActiveView('downloads')}
            onOpenRepoModal={() => setIsRepoModalOpen(true)}
            onRepositoryChanged={handleRepositoryChanged}
            onPreviewSubtitles={(imdbId, releaseTitle) =>
              setSubPreview({ imdbId, releaseTitle })
            }
            onPreviewMedia={(item, streamRelease) => {
              setPreviewItem(item);
              setPreviewStreamRelease(streamRelease || null);
            }}
          />
        </div>

        <div
          className={
            activeView === 'anime'
              ? 'flex-1 flex flex-col overflow-hidden kinetix-view-enter'
              : 'hidden'
          }
        >
          <AnimeHubView
            settings={settings}
            onDownloadStream={async (url, fileName, title) => {
              await handleAddDownload({
                urlOrMagnet: url,
                fileName,
                releaseTitle: title,
                autoSubtitles: false,
              });
            }}
            onSearchInDiscover={(q) => {
              setExternalSearchReq({ query: q, nonce: Date.now() });
              setActiveView('search');
            }}
            onNotify={pushToast}
          />
        </div>

        <div
          className={
            activeView === 'downloads'
              ? 'flex-1 flex flex-col overflow-hidden kinetix-view-enter'
              : 'hidden'
          }
        >
          <DownloadQueueTable
            tasks={telemetry.tasks}
            selectedGid={selectedTask?.gid || null}
            onSelectTask={(gid) => setSelectedGid(gid)}
            onOpenSubtitleInspector={(task) => {
              setSelectedGid(task.gid);
              setInspectorTab('subtitles');
            }}
            onTogglePauseResume={(task) => {
              const isActive = task.status === 'active';
              setTelemetry((prev) => ({
                ...prev,
                tasks: prev.tasks.map((t) =>
                  t.gid === task.gid
                    ? {
                        ...t,
                        status: isActive ? 'paused' : 'active',
                        downloadSpeed: isActive ? 0 : t.downloadSpeed,
                      }
                    : t
                ),
              }));
              void (isActive
                ? window.kinetix.pauseDownload(task.gid)
                : window.kinetix.resumeDownload(task.gid)
              ).then((ok) => {
                if (!ok) {
                  pushToast(
                    isActive ? 'Could Not Pause' : 'Could Not Resume',
                    task.fileName,
                    'error'
                  );
                }
              });
            }}
            onPauseAll={() => {
              setTelemetry((prev) => ({
                ...prev,
                activeCount: 0,
                globalDownloadSpeed: 0,
                tasks: prev.tasks.map((t) =>
                  t.status === 'active' || t.status === 'waiting'
                    ? { ...t, status: 'paused', downloadSpeed: 0 }
                    : t
                ),
              }));
              void window.kinetix.pauseAllDownloads();
              pushToast('Paused All Downloads', 'Active transfers paused');
            }}
            onResumeAll={() => {
              setTelemetry((prev) => ({
                ...prev,
                tasks: prev.tasks.map((t) =>
                  t.status === 'paused' || t.status === 'waiting'
                    ? { ...t, status: 'active' }
                    : t
                ),
              }));
              void window.kinetix.resumeAllDownloads();
              pushToast('Resumed All Downloads', 'Queued transfers started');
            }}
            onOpenFolder={() =>
              void window.kinetix.openFolder(selectedTask?.filePath || settings.downloadDir)
            }
            onOpenTaskFolder={(task) => void window.kinetix.openFolder(task.filePath)}
            onRemoveTask={(task, deleteFiles) => {
              setTelemetry((prev) => ({
                ...prev,
                tasks: prev.tasks.filter((t) => t.gid !== task.gid),
              }));
              void window.kinetix.removeDownload(task.gid, deleteFiles);
            }}
            onClearCompleted={() => {
              void window.kinetix.clearCompletedDownloads();
              pushToast(
                'Cleared Completed Tasks',
                'Downloaded video & subtitle files kept on disk'
              );
            }}
            onSwitchToSearch={() => setActiveView('search')}
            onOpenAddModal={() => setIsAddModalOpen(true)}
            settings={settings}
            onToggleShutdownOnComplete={async () => {
              const updated = await window.kinetix.updateSettings({
                shutdownOnComplete: !settings.shutdownOnComplete,
              });
              setSettings(updated);
            }}
          />

          <InspectorDrawer
            task={selectedTask}
            activeTab={inspectorTab}
            onTabChange={setInspectorTab}
            onSubtitleSaved={handleSubtitleSaved}
          />
        </div>

        {/* Mobile Bottom Navigation Bar (< md screens only) */}
        <MobileBottomNav
          activeView={activeView}
          queueCount={
            telemetry.tasks.filter(
              (t) =>
                t.status === 'active' ||
                t.status === 'waiting' ||
                t.status === 'paused'
            ).length
          }
          activeCount={telemetry.activeCount}
          onViewChange={setActiveView}
          onOpenRepos={() => setIsRepoModalOpen(true)}
          onOpenSettings={() => {
            setSettingsInitialTab('general');
            setIsSettingsOpen(true);
          }}
        />

        {/* Compact Desktop Footer Status Bar */}
        <footer className="hidden md:flex min-h-8 py-1 bg-[#0c1018] border-t border-[#1f293d] px-3.5 items-center justify-between gap-4 text-[11px] text-slate-400 font-mono shrink-0 overflow-hidden">
          <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
            <span className="flex items-center gap-1.5 text-slate-300 min-w-0 truncate">
              <HardDrive className="w-3 h-3 text-blue-400 shrink-0" />
              <span className="truncate max-w-[160px] lg:max-w-[240px]" title={settings.downloadDir}>
                {settings.downloadDir}
              </span>
            </span>
            <span className="hidden lg:inline text-slate-700 shrink-0">|</span>
            <span className="hidden lg:inline text-slate-400 whitespace-nowrap shrink-0">
              {settings.splitSegments}x • {settings.maxConnectionsPerServer} conn
            </span>
          </div>

          <div className="hidden 2xl:flex items-center gap-1.5 text-slate-500 whitespace-nowrap shrink-0">
            <Keyboard className="w-3 h-3 shrink-0" />
            <span>Ctrl+K Search</span>
            <span className="text-slate-700">•</span>
            <span>Ctrl+D Queue</span>
            <span className="text-slate-700">•</span>
            <span>Ctrl+N Add</span>
            <span className="text-slate-700">•</span>
            <span>Ctrl+L Lock</span>
            <span className="text-slate-700">•</span>
            <span>Ctrl+Shift+L Theme</span>
          </div>

          <div className="flex items-center gap-2 shrink-0 whitespace-nowrap">
            <span className="text-slate-400 hidden sm:inline">Crafted by</span>
            <button
              type="button"
              onClick={() => void window.kinetix.openExternal('https://arham.dev')}
              className="inline-flex items-center gap-1 font-sans font-semibold text-blue-400 hover:text-blue-300 transition"
              title="Visit Arham Eskafi's website (https://arham.dev)"
            >
              <Globe className="w-3 h-3" />
              <span>Arham Eskafi</span>
            </button>
            <span className="text-slate-700">•</span>
            <button
              type="button"
              onClick={() => setIsAboutModalOpen(true)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 font-sans font-semibold transition"
              title="Send a rating or feedback to me@arham.dev"
            >
              <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
              <span>Rate & Feedback</span>
            </button>
            <button
              type="button"
              onClick={() => void window.kinetix.openExternal('mailto:me@arham.dev')}
              className="hidden md:inline-flex items-center gap-1 text-slate-400 hover:text-emerald-300 transition"
              title="Email me@arham.dev"
            >
              <Mail className="w-3 h-3 text-emerald-400" />
              <span>me@arham.dev</span>
            </button>
          </div>
        </footer>

        {/* Floating Non-Intrusive Toast Notification Stack */}
        {toasts.length > 0 && (
          <div className="fixed bottom-9 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
            {toasts.map((t) => (
              <div
                key={t.id}
                className={`pointer-events-auto p-3 rounded-xl border shadow-xl kinetix-glass flex items-start justify-between gap-2.5 text-xs transition-all ${
                  t.type === 'error'
                    ? 'border-red-500/40 text-red-200'
                    : 'border-emerald-500/40 text-slate-100'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  {t.type === 'error' ? (
                    <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{t.title}</div>
                    {t.subtitle && (
                      <div className="text-[11px] text-slate-400 truncate mt-0.5">
                        {t.subtitle}
                      </div>
                    )}
                    {t.actionLabel && t.onAction && (
                      <button
                        type="button"
                        onClick={() => {
                          t.onAction?.();
                          setToasts((prev) => prev.filter((item) => item.id !== t.id));
                        }}
                        className="mt-1.5 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold transition"
                      >
                        {t.actionLabel}
                      </button>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setToasts((prev) => prev.filter((item) => item.id !== t.id))
                  }
                  className="text-slate-400 hover:text-white p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Modals */}
        <AddUrlModal
          isOpen={isAddModalOpen}
          settings={settings}
          onClose={() => setIsAddModalOpen(false)}
          onAdd={handleAddDownload}
        />

        <RepositoryManagerModal
          isOpen={isRepoModalOpen}
          onClose={() => setIsRepoModalOpen(false)}
          onRepositoryChanged={handleRepositoryChanged}
          onNotify={pushToast}
        />

        <SettingsModal
          isOpen={isSettingsOpen}
          initialTab={settingsInitialTab}
          settings={settings}
          onClose={() => setIsSettingsOpen(false)}
          onSecurityChanged={(st) => setSecurityStatus(st)}
          onSave={async (partial) => {
            const updated = await window.kinetix.updateSettings(partial);
            setSettings(updated);
            pushToast('Configuration Saved', 'Engine, language & subtitle preferences updated');
          }}
        />

        <SubtitlePreviewModal
          isOpen={Boolean(subPreview)}
          imdbId={subPreview?.imdbId || 'tt15239678'}
          releaseTitle={subPreview?.releaseTitle || ''}
          downloadDir={settings.downloadDir}
          onClose={() => setSubPreview(null)}
        />

        <AboutFeedbackModal
          isOpen={isAboutModalOpen}
          onClose={() => setIsAboutModalOpen(false)}
          onNotify={(title, subtitle) => pushToast(title, subtitle)}
        />

        <MediaPreviewModal
          item={previewItem}
          initialStreamRelease={previewStreamRelease}
          onClose={() => {
            setPreviewItem(null);
            setPreviewStreamRelease(null);
          }}
          onSelectReleaseDownload={handleStartFromSearch}
          autoSubDefault={settings.autoDownloadSubtitles}
          hasRealDebrid={Boolean(settings.realDebridApiKey)}
          onNotify={pushToast}
        />

        <UpdateModal
          update={availableUpdate}
          onClose={() => setAvailableUpdate(null)}
        />
      </div>
    </I18nProvider>
  );
};

export default App;
