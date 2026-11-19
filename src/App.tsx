import React, { useState, useEffect } from 'react';
import type {
  AddDownloadPayload,
  AppSettings,
  DownloadTaskItem,
  MediaRelease,
  MediaSearchItem,
  SavedSubtitleInfo,
  TelemetryBroadcast,
} from './types/ipc';
import { TopToolbar } from './components/TopToolbar';
import { SearchDiscoveryView } from './components/SearchDiscoveryView';
import { DownloadQueueTable } from './components/DownloadQueueTable';
import { InspectorDrawer, type InspectorTab } from './components/InspectorDrawer';
import { AddUrlModal } from './components/AddUrlModal';
import { SettingsModal } from './components/SettingsModal';
import { SubtitlePreviewModal } from './components/SubtitlePreviewModal';

const DEFAULT_SETTINGS: AppSettings = {
  downloadDir: '/home/deck/Downloads/Kinetix',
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

export const App: React.FC = () => {
  const [activeView, setActiveView] = useState<'downloads' | 'search'>('search');
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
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
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [subPreview, setSubPreview] = useState<{ imdbId: string; releaseTitle: string } | null>(
    null
  );

  useEffect(() => {
    void window.kinetix.getSettings().then(setSettings);
    void window.kinetix.getDownloads().then((snap) => {
      setTelemetry(snap);
      if (snap.tasks.length > 0 && !selectedGid) {
        setSelectedGid(snap.tasks[0].gid);
      }
    });

    const unsubscribe = window.kinetix.onTelemetryUpdate((snap) => {
      setTelemetry(snap);
      setSelectedGid((prev) => prev || snap.tasks[0]?.gid || null);
    });

    return unsubscribe;
  }, []);

  const selectedTask: DownloadTaskItem | null =
    telemetry.tasks.find((t) => t.gid === selectedGid) || telemetry.tasks[0] || null;

  const handleAddDownload = async (payload: AddDownloadPayload) => {
    const created = await window.kinetix.addDownload(payload);
    setSelectedGid(created.gid);
    setActiveView('downloads');
  };

  const handleStartFromSearch = async (
    item: MediaSearchItem,
    release: MediaRelease,
    autoSubs: boolean,
    useDebrid = false
  ) => {
    let urlOrMagnet =
      release.magnetUri ||
      release.directUrl ||
      release.torrentUrl ||
      `https://cdn.kinetix.media/streams/${encodeURIComponent(release.title)}.mkv`;
    let fileName = `${release.title}.mkv`;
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
    setActiveView('downloads');
  };

  const handleToggleSpeedLimiter = async () => {
    const nextEnabled = !settings.speedLimiterEnabled;
    const limitKbps = nextEnabled
      ? settings.globalSpeedLimitKbps > 0
        ? settings.globalSpeedLimitKbps
        : 5120 // 5.0 MB/s default cap when toggled on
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
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0b0e14] text-slate-100 overflow-hidden">
      {/* IDM Top Action Toolbar */}
      <TopToolbar
        activeView={activeView}
        onViewChange={setActiveView}
        selectedTask={selectedTask}
        settings={settings}
        globalDownloadSpeed={telemetry.globalDownloadSpeed}
        globalUploadSpeed={telemetry.globalUploadSpeed}
        aria2Connected={telemetry.aria2Connected}
        activeCount={telemetry.activeCount}
        onOpenAddModal={() => setIsAddModalOpen(true)}
        onOpenSettingsModal={() => setIsSettingsOpen(true)}
        onResumeSelected={() => {
          if (selectedTask) void window.kinetix.resumeDownload(selectedTask.gid);
        }}
        onPauseSelected={() => {
          if (selectedTask) void window.kinetix.pauseDownload(selectedTask.gid);
        }}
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

      {/* Main Workspace View */}
      {activeView === 'search' ? (
        <SearchDiscoveryView
          settings={settings}
          onStartDownload={handleStartFromSearch}
          onPreviewSubtitles={(imdbId, releaseTitle) =>
            setSubPreview({ imdbId, releaseTitle })
          }
        />
      ) : (
        <div className="flex-1 flex flex-col overflow-hidden">
          <DownloadQueueTable
            tasks={telemetry.tasks}
            selectedGid={selectedTask?.gid || null}
            onSelectTask={(gid) => setSelectedGid(gid)}
            onOpenSubtitleInspector={(task) => {
              setSelectedGid(task.gid);
              setInspectorTab('subtitles');
            }}
            onTogglePauseResume={(task) => {
              if (task.status === 'active') {
                void window.kinetix.pauseDownload(task.gid);
              } else {
                void window.kinetix.resumeDownload(task.gid);
              }
            }}
            onOpenTaskFolder={(task) => void window.kinetix.openFolder(task.filePath)}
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
      )}

      {/* Modals */}
      <AddUrlModal
        isOpen={isAddModalOpen}
        settings={settings}
        onClose={() => setIsAddModalOpen(false)}
        onAdd={handleAddDownload}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        settings={settings}
        onClose={() => setIsSettingsOpen(false)}
        onSave={async (partial) => {
          const updated = await window.kinetix.updateSettings(partial);
          setSettings(updated);
        }}
      />

      <SubtitlePreviewModal
        isOpen={Boolean(subPreview)}
        imdbId={subPreview?.imdbId || 'tt15239678'}
        releaseTitle={subPreview?.releaseTitle || ''}
        downloadDir={settings.downloadDir}
        onClose={() => setSubPreview(null)}
      />
    </div>
  );
};

export default App;
