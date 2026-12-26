import React from 'react';
import {
  PlusCircle,
  Play,
  PlayCircle,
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
  Sun,
  Moon,
  Star,
  Database,
  Lock,
  Sparkles,
} from 'lucide-react';
import { useI18n } from '../i18n';
import type {
  AppSettings,
  DownloadTaskItem,
  RepositorySummary,
  SecurityStatus,
  UiLanguage,
} from '../types/ipc';

interface TopToolbarProps {
  activeView: 'downloads' | 'search' | 'anime';
  onViewChange: (view: 'downloads' | 'search' | 'anime') => void;
  selectedTask: DownloadTaskItem | null;
  settings: AppSettings;
  securityStatus: SecurityStatus | null;
  repoSummary: RepositorySummary | null;
  resolvedTheme: 'dark' | 'light';
  globalDownloadSpeed: number;
  globalUploadSpeed: number;
  aria2Connected: boolean;
  activeCount: number;
  totalTaskCount: number;
  onOpenAddModal: () => void;
  onOpenRepoModal: () => void;
  onOpenSettingsModal: (tab?: 'general' | 'security') => void;
  onOpenAboutModal: () => void;
  onToggleTheme: () => void;
  onChangeLanguage: (lang: UiLanguage) => void;
  onLockNow: () => void;
  onResumeSelected: () => void;
  onPauseSelected: () => void;
  onResumeAll: () => void;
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
  securityStatus,
  repoSummary,
  resolvedTheme,
  globalDownloadSpeed,
  globalUploadSpeed,
  aria2Connected,
  activeCount,
  totalTaskCount,
  onOpenAddModal,
  onOpenRepoModal,
  onOpenSettingsModal,
  onOpenAboutModal,
  onToggleTheme,
  onChangeLanguage,
  onLockNow,
  onResumeSelected,
  onPauseSelected,
  onResumeAll,
  onPauseAll,
  onRemoveSelected,
  onOpenFolder,
  onToggleSpeedLimiter,
  onToggleSubtitleLang,
}) => {
  const { t, lang } = useI18n();
  const hasFa = settings.preferredSubtitleLanguages.includes('fa');
  const hasEn = settings.preferredSubtitleLanguages.includes('en');

  return (
    <header className="min-h-14 bg-[#101520] border-b border-[#1f293d] px-3 lg:px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0 shadow-sm">
      {/* Left: Brand & Primary View Switcher */}
      <div className="flex items-center gap-2.5 lg:gap-3">
        <div
          onClick={onOpenAboutModal}
          className="flex items-center gap-2.5 pr-2.5 border-r border-[#1f293d] cursor-pointer group"
          title="About Kinetix — Created by Arham Eskafi (arham.dev)"
        >
          <img
            src="./icon.png"
            alt="Kinetix Logo"
            className="w-8 h-8 rounded-lg shadow-md shadow-blue-500/25 shrink-0 group-hover:scale-105 transition-transform"
          />
          <div className="leading-tight">
            <div className="font-display text-xs lg:text-sm font-extrabold tracking-tight text-white flex items-center gap-1.5">
              KINETIX
              <span className="hidden sm:inline-block text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-400 border border-blue-500/30">
                IDM + Aria2
              </span>
            </div>
            <div className="text-[11px] text-slate-400 flex items-center gap-1 font-mono">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  aria2Connected
                    ? 'bg-emerald-400 shadow-[0_0_6px_#34d399]'
                    : 'bg-amber-400 animate-pulse'
                }`}
              />
              {aria2Connected ? 'Engine Online' : 'Reconnecting'}
            </div>
          </div>
        </div>

        {/* Main Navigation Tabs */}
        <nav
          aria-label="Primary Views"
          className="flex items-center bg-[#090c12] p-1 rounded-xl border border-[#1f293d]"
        >
          <button
            onClick={() => onViewChange('search')}
            className={`flex items-center gap-1.5 px-2.5 lg:px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              activeView === 'search'
                ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-[#141b29]'
            }`}
            title="Discover Movies, Series & Direct Links (Ctrl+K)"
          >
            <Search className="w-3.5 h-3.5" />
            <span>{t('toolbar.discover')}</span>
            <span
              className={`hidden xl:inline font-normal ${
                activeView === 'search' ? 'text-white/85' : 'opacity-80'
              }`}
            >
              {t('toolbar.discoverSub')}
            </span>
          </button>

          <button
            onClick={() => onViewChange('anime')}
            className={`flex items-center gap-1.5 px-2.5 lg:px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              activeView === 'anime'
                ? 'bg-gradient-to-r from-fuchsia-600 to-indigo-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-[#141b29]'
            }`}
            title="Anime Hub — ani-cli style episode browser & player"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{t('toolbar.anime')}</span>
          </button>

          <button
            onClick={() => onViewChange('downloads')}
            className={`flex items-center gap-1.5 px-2.5 lg:px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              activeView === 'downloads'
                ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-[#141b29]'
            }`}
            title="View Active & Completed Transfers (Ctrl+D)"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t('toolbar.queue')}</span>
            <span
              className={`ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-mono tabular-nums ${
                activeCount > 0
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              {activeCount > 0 ? `${activeCount} active` : totalTaskCount}
            </span>
          </button>
        </nav>

        {/* Source & Seed Repository Manager Button */}
        <button
          type="button"
          onClick={onOpenRepoModal}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition ${
            repoSummary?.isEmpty
              ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-500/45 animate-pulse'
              : 'bg-[#141a28] hover:bg-[#1c2538] text-slate-200 border-[#1f293d]'
          }`}
          title="Manage BitTorrent Trackers, Indexers & Media Repositories (Import / Export)"
        >
          <Database className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span className="hidden md:inline">{t('toolbar.repositories')}</span>
          {repoSummary && (
            <span className="px-1.5 py-0.2 rounded-md text-[10px] font-mono tabular-nums bg-[#090c12] text-slate-300 border border-[#1f293d]">
              {repoSummary.enabledTrackers}T • {repoSummary.enabledProviders}P
            </span>
          )}
        </button>
      </div>

      {/* Center: High-Density IDM Action Toolbar */}
      <div className="flex items-center gap-1 lg:gap-1.5">
        <button
          onClick={onOpenAddModal}
          className="flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] text-white shadow-sm shadow-emerald-900/30 transition"
          title="Add Direct HTTP URL, Magnet URI, or .torrent (Ctrl+N)"
        >
          <PlusCircle className="w-3.5 h-3.5 shrink-0" />
          <span>Add URL</span>
          <span className="hidden 2xl:inline text-emerald-100/90 font-normal">/ Magnet</span>
        </button>

        <div className="h-5 w-px bg-[#1f293d] mx-0.5" />

        <div className="flex items-center bg-[#090c12] p-0.5 rounded-lg border border-[#1f293d]">
          <button
            onClick={onResumeSelected}
            disabled={
              !selectedTask ||
              selectedTask.status === 'active' ||
              selectedTask.status === 'complete'
            }
            className="flex items-center gap-1 px-2 lg:px-2.5 py-1 rounded-md text-xs font-medium hover:bg-[#161e2e] disabled:opacity-35 disabled:pointer-events-none text-slate-200 transition"
            title="Resume Selected Transfer (Space)"
          >
            <Play className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="hidden md:inline">Resume</span>
          </button>

          <button
            onClick={onPauseSelected}
            disabled={!selectedTask || selectedTask.status !== 'active'}
            className="flex items-center gap-1 px-2 lg:px-2.5 py-1 rounded-md text-xs font-medium hover:bg-[#161e2e] disabled:opacity-35 disabled:pointer-events-none text-slate-200 transition"
            title="Pause Selected Transfer (Space)"
          >
            <Pause className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="hidden md:inline">Pause</span>
          </button>
        </div>

        <div className="flex items-center bg-[#090c12] p-0.5 rounded-lg border border-[#1f293d]">
          <button
            onClick={onResumeAll}
            className="flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium hover:bg-[#161e2e] text-slate-300 hover:text-white transition"
            title="Resume All Queued Transfers"
          >
            <PlayCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="hidden xl:inline">Resume All</span>
          </button>

          <button
            onClick={onPauseAll}
            className="flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium hover:bg-[#161e2e] text-slate-300 hover:text-white transition"
            title="Pause All Active Transfers"
          >
            <PauseCircle className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span className="hidden xl:inline">Pause All</span>
          </button>
        </div>

        <button
          onClick={onRemoveSelected}
          disabled={!selectedTask}
          className="flex items-center gap-1 px-2 lg:px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#141a28] hover:bg-red-950/60 disabled:opacity-35 disabled:pointer-events-none text-slate-200 hover:text-red-300 border border-[#1f293d] hover:border-red-500/40 transition"
          title="Remove Selected Download"
        >
          <Trash2 className="w-3.5 h-3.5 text-red-400 shrink-0" />
          <span className="hidden lg:inline">Remove</span>
        </button>

        <button
          onClick={onOpenFolder}
          className="flex items-center gap-1 px-2 lg:px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#141a28] hover:bg-[#1c2538] text-slate-200 border border-[#1f293d] transition"
          title="Open Target Download Folder"
        >
          <FolderOpen className="w-3.5 h-3.5 text-blue-400 shrink-0" />
          <span className="hidden lg:inline">Folder</span>
        </button>
      </div>

      {/* Right: Auto-Subtitle Quick Toggles (FA / EN), Speed Limiter & Telemetry */}
      <div className="flex items-center gap-1.5 lg:gap-2">
        {/* Auto-Subtitle Language Quick-Toggle */}
        <div className="flex items-center gap-1 bg-[#090c12] px-2 py-1 rounded-lg border border-[#1f293d]">
          <Subtitles className="w-3.5 h-3.5 text-purple-400 shrink-0" />
          <span className="hidden xl:inline text-[11px] text-slate-400 mr-0.5">Subs:</span>
          <button
            onClick={() => onToggleSubtitleLang('fa')}
            className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold transition ${
              hasFa
                ? 'bg-purple-600/35 text-purple-200 border border-purple-500/50 shadow-sm'
                : 'text-slate-500 hover:text-slate-300'
            }`}
            title="Toggle Auto-Download Persian (UTF-8) Subtitles"
          >
            FA
          </button>
          <button
            onClick={() => onToggleSubtitleLang('en')}
            className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold transition ${
              hasEn
                ? 'bg-purple-600/35 text-purple-200 border border-purple-500/50 shadow-sm'
                : 'text-slate-500 hover:text-slate-300'
            }`}
            title="Toggle Auto-Download English Subtitles"
          >
            EN
          </button>
        </div>

        {/* Speed Limiter Toggle */}
        <button
          onClick={onToggleSpeedLimiter}
          className={`flex items-center gap-1.5 px-2 lg:px-2.5 py-1 rounded-lg text-xs font-mono tabular-nums border transition ${
            settings.speedLimiterEnabled
              ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
              : 'bg-[#090c12] text-slate-400 border-[#1f293d] hover:text-slate-200'
          }`}
          title="Toggle Global Bandwidth Speed Limiter"
        >
          <Gauge className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">
            {settings.speedLimiterEnabled && settings.globalSpeedLimitKbps > 0
              ? `${(settings.globalSpeedLimitKbps / 1024).toFixed(1)} MB/s`
              : 'No Cap'}
          </span>
        </button>

        {/* Live Telemetry Pill */}
        <div className="flex items-center gap-2 bg-[#090c12] px-2.5 py-1 rounded-lg border border-[#1f293d] font-mono text-xs tabular-nums">
          <span
            className="flex items-center gap-1 text-emerald-400 font-semibold"
            title="Global Download Speed"
          >
            <ArrowDown className="w-3.5 h-3.5 shrink-0" />
            {formatSpeed(globalDownloadSpeed)}
          </span>
          <span className="hidden sm:inline text-slate-700">|</span>
          <span
            className="hidden sm:flex items-center gap-1 text-blue-400"
            title="Global Upload Speed"
          >
            <ArrowUp className="w-3.5 h-3.5 shrink-0" />
            {formatSpeed(globalUploadSpeed)}
          </span>
        </div>

        {/* Language Quick Switcher (EN / FA / TR) */}
        <div
          className="hidden lg:flex items-center bg-[#090c12] p-0.5 rounded-lg border border-[#1f293d] text-[10px] font-mono"
          title="Switch UI Language (English / فارسی / Türkçe)"
        >
          {(
            [
              { code: 'en', label: 'EN' },
              { code: 'fa', label: 'فا' },
              { code: 'tr', label: 'TR' },
            ] as Array<{ code: UiLanguage; label: string }>
          ).map((item) => (
            <button
              key={item.code}
              type="button"
              onClick={() => onChangeLanguage(item.code)}
              className={`px-1.5 py-0.5 rounded font-bold transition ${
                lang === item.code
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Instant Lock Button (if App Lock enabled) or Quick Security Setup */}
        <button
          type="button"
          onClick={() =>
            securityStatus?.enabled ? onLockNow() : onOpenSettingsModal('security')
          }
          className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition ${
            securityStatus?.enabled
              ? 'bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border-emerald-500/40'
              : 'bg-[#141a28] hover:bg-[#1c2538] text-slate-300 border-[#1f293d]'
          }`}
          title={
            securityStatus?.enabled
              ? 'Lock Kinetix Now (Ctrl+L)'
              : 'Configure App Lock, Biometrics & Encrypted Vault'
          }
        >
          <Lock className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden 2xl:inline">{t('toolbar.lockNow')}</span>
        </button>

        {/* Theme Mode Switcher (Dark / Light) */}
        <button
          type="button"
          onClick={onToggleTheme}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#141a28] hover:bg-[#1c2538] text-slate-300 hover:text-white border border-[#1f293d] text-xs font-medium transition"
          title={`Switch to ${
            resolvedTheme === 'dark' ? 'Light (Daylight)' : 'Dark (IDM)'
          } Mode (Ctrl+Shift+L)`}
        >
          {resolvedTheme === 'dark' ? (
            <>
              <Sun className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="hidden xl:inline">{t('toolbar.light')}</span>
            </>
          ) : (
            <>
              <Moon className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              <span className="hidden xl:inline">{t('toolbar.dark')}</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onOpenAboutModal}
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#141a28] hover:bg-[#1c2538] text-amber-300 hover:text-amber-200 border border-[#1f293d] text-xs font-medium transition"
          title="About Arham Eskafi (arham.dev) & Rate Kinetix (me@arham.dev)"
        >
          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
          <span className="hidden 2xl:inline">{t('toolbar.rate')}</span>
        </button>

        <button
          onClick={() => onOpenSettingsModal('general')}
          className="p-1.5 lg:p-2 rounded-lg bg-[#141a28] hover:bg-[#1c2538] text-slate-300 hover:text-white border border-[#1f293d] transition"
          title="Engine Settings & Pro Integrations (Ctrl+,)"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
