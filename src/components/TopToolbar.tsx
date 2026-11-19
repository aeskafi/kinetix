import React from 'react';
import {
  PlusCircle,
  Play,
  Pause,
  PauseCircle,
  Trash2,
  FolderOpen,
  Settings,
  Gauge,
  Subtitles,
  ArrowDown,
  ArrowUp,
  Search,
  Download,
} from 'lucide-react';
import type { AppSettings, DownloadTaskItem } from '../types/ipc';

interface TopToolbarProps {
  activeView: 'downloads' | 'search';
  onViewChange: (view: 'downloads' | 'search') => void;
  selectedTask: DownloadTaskItem | null;
  settings: AppSettings;
  globalDownloadSpeed: number;
  globalUploadSpeed: number;
  aria2Connected: boolean;
  activeCount: number;
  onOpenAddModal: () => void;
  onOpenSettingsModal: () => void;
  onResumeSelected: () => void;
  onPauseSelected: () => void;
  onPauseAll: () => void;
  onRemoveSelected: () => void;
  onOpenFolder: () => void;
  onToggleSpeedLimiter: () => void;
  onToggleSubtitleLang: (lang: string) => void;
}

export function formatSpeed(bytesPerSec: number): string {
  if (!bytesPerSec || bytesPerSec <= 0) return '0.0 MB/s';
  const mb = bytesPerSec / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(2)} MB/s`;
  const kb = bytesPerSec / 1024;
  return `${kb.toFixed(0)} KB/s`;
}

export const TopToolbar: React.FC<TopToolbarProps> = ({
  activeView,
  onViewChange,
  selectedTask,
  settings,
  globalDownloadSpeed,
  globalUploadSpeed,
  aria2Connected,
  activeCount,
  onOpenAddModal,
  onOpenSettingsModal,
  onResumeSelected,
  onPauseSelected,
  onPauseAll,
  onRemoveSelected,
  onOpenFolder,
  onToggleSpeedLimiter,
  onToggleSubtitleLang,
}) => {
  const hasFa = settings.preferredSubtitleLanguages.includes('fa');
  const hasEn = settings.preferredSubtitleLanguages.includes('en');

  return (
    <header className="h-14 bg-[#111621] border-b border-[#222b3d] px-4 flex items-center justify-between gap-3 shrink-0">
      {/* Left: Brand & Primary View Switcher */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2 pr-2 border-r border-[#222b3d]">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-md shadow-blue-500/20">
            <Download className="w-4 h-4 text-white" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-white flex items-center gap-1.5">
              KINETIX
              <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-400 border border-blue-500/30">
                IDM + Aria2
              </span>
            </div>
            <div className="text-[10px] text-slate-400 flex items-center gap-1">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  aria2Connected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                }`}
              />
              RPC :6800
            </div>
          </div>
        </div>

        {/* Main Navigation Tabs */}
        <div className="flex items-center bg-[#0b0e14] p-1 rounded-lg border border-[#222b3d]">
          <button
            onClick={() => onViewChange('search')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
              activeView === 'search'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            Movies & Series Search
          </button>
          <button
            onClick={() => onViewChange('downloads')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
              activeView === 'downloads'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            Active Downloads
            {activeCount > 0 && (
              <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                {activeCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Center: IDM Action Buttons */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={onOpenAddModal}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm transition"
          title="Add Direct HTTP URL, Magnet URI, or .torrent"
        >
          <PlusCircle className="w-3.5 h-3.5" />
          Add URL / Magnet
        </button>

        <div className="h-5 w-px bg-[#222b3d] mx-1" />

        <button
          onClick={onResumeSelected}
          disabled={!selectedTask || selectedTask.status === 'active' || selectedTask.status === 'complete'}
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium bg-[#161c2a] hover:bg-[#1f293d] disabled:opacity-40 disabled:pointer-events-none text-slate-200 border border-[#222b3d] transition"
          title="Resume Selected Task"
        >
          <Play className="w-3.5 h-3.5 text-emerald-400" />
          Resume
        </button>

        <button
          onClick={onPauseSelected}
          disabled={!selectedTask || selectedTask.status !== 'active'}
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium bg-[#161c2a] hover:bg-[#1f293d] disabled:opacity-40 disabled:pointer-events-none text-slate-200 border border-[#222b3d] transition"
          title="Pause Selected Task"
        >
          <Pause className="w-3.5 h-3.5 text-amber-400" />
          Pause
        </button>

        <button
          onClick={onPauseAll}
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium bg-[#161c2a] hover:bg-[#1f293d] text-slate-200 border border-[#222b3d] transition"
          title="Pause All Transfers"
        >
          <PauseCircle className="w-3.5 h-3.5 text-amber-300" />
          Pause All
        </button>

        <button
          onClick={onRemoveSelected}
          disabled={!selectedTask}
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium bg-[#161c2a] hover:bg-red-950/60 disabled:opacity-40 disabled:pointer-events-none text-slate-200 hover:text-red-300 border border-[#222b3d] transition"
          title="Stop / Remove Selected Download"
        >
          <Trash2 className="w-3.5 h-3.5 text-red-400" />
          Stop/Remove
        </button>

        <button
          onClick={onOpenFolder}
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium bg-[#161c2a] hover:bg-[#1f293d] text-slate-200 border border-[#222b3d] transition"
          title="Open Target Download Folder"
        >
          <FolderOpen className="w-3.5 h-3.5 text-blue-400" />
          Open Folder
        </button>
      </div>

      {/* Right: Auto-Subtitle Quick Toggles (FA / EN), Speed Limiter & Telemetry */}
      <div className="flex items-center gap-2.5">
        {/* Auto-Subtitle Language Quick-Toggle */}
        <div className="flex items-center gap-1 bg-[#0b0e14] px-2 py-1 rounded-lg border border-[#222b3d]">
          <Subtitles className="w-3.5 h-3.5 text-purple-400 mr-0.5" />
          <span className="text-[11px] text-slate-400 mr-1">Auto-Sub:</span>
          <button
            onClick={() => onToggleSubtitleLang('fa')}
            className={`px-1.5 py-0.5 rounded text-[11px] font-mono font-semibold transition ${
              hasFa
                ? 'bg-purple-600/30 text-purple-200 border border-purple-500/50'
                : 'text-slate-500 hover:text-slate-300'
            }`}
            title="Auto-download Persian (UTF-8) Subtitles"
          >
            FA
          </button>
          <button
            onClick={() => onToggleSubtitleLang('en')}
            className={`px-1.5 py-0.5 rounded text-[11px] font-mono font-semibold transition ${
              hasEn
                ? 'bg-purple-600/30 text-purple-200 border border-purple-500/50'
                : 'text-slate-500 hover:text-slate-300'
            }`}
            title="Auto-download English Subtitles"
          >
            EN
          </button>
        </div>

        {/* Speed Limiter Toggle */}
        <button
          onClick={onToggleSpeedLimiter}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono border transition ${
            settings.speedLimiterEnabled
              ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
              : 'bg-[#0b0e14] text-slate-400 border-[#222b3d] hover:text-slate-200'
          }`}
          title="Toggle Global Bandwidth Speed Limiter"
        >
          <Gauge className="w-3.5 h-3.5" />
          {settings.speedLimiterEnabled && settings.globalSpeedLimitKbps > 0
            ? `${(settings.globalSpeedLimitKbps / 1024).toFixed(1)} MB/s Cap`
            : 'Unlimited'}
        </button>

        {/* Live Telemetry Pill */}
        <div className="flex items-center gap-2.5 bg-[#0b0e14] px-3 py-1 rounded-lg border border-[#222b3d] font-mono text-xs">
          <span className="flex items-center gap-1 text-emerald-400">
            <ArrowDown className="w-3.5 h-3.5" />
            {formatSpeed(globalDownloadSpeed)}
          </span>
          <span className="text-slate-600">|</span>
          <span className="flex items-center gap-1 text-blue-400">
            <ArrowUp className="w-3.5 h-3.5" />
            {formatSpeed(globalUploadSpeed)}
          </span>
        </div>

        <button
          onClick={onOpenSettingsModal}
          className="p-2 rounded-lg bg-[#161c2a] hover:bg-[#1f293d] text-slate-300 border border-[#222b3d] transition"
          title="Settings & Pro Integrations (Real-Debrid, OpenSubtitles, SubDL, Prowlarr)"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
