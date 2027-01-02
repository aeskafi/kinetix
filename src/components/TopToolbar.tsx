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

  const mobileTitle =
    activeView === 'anime'
      ? t('toolbar.anime')
      : activeView === 'downloads'
      ? t('toolbar.queue')
      : t('toolbar.discover');

  return (
    <>
      {/* Native-Style Compact Mobile Header (< md screens only) */}
      <header className="md:hidden bg-[#101520]/95 backdrop-blur-md border-b border-[#1f293d] px-3 pt-[max(0.55rem,env(safe-area-inset-top))] pb-2 flex items-center justify-between gap-2 shrink-0 z-30">
        <div className="flex items-center gap-2 min-w-0">
          <img
            src="./icon.png"
            alt="Kinetix"
            className="w-6 h-6 rounded-md shrink-0 shadow-sm"
          />
          <span className="font-display text-sm font-extrabold text-white tracking-tight truncate">
            {mobileTitle}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center bg-[#090c12] p-0.5 rounded-lg border border-[#1f293d] text-[10px] font-mono">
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
                  lang === item.code ? 'bg-blue-600 text-white' : 'text-slate-400'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            className="p-1.5 rounded-lg bg-[#141a28] text-slate-200 border border-[#1f293d]"
            title="Toggle Theme"
          >
            {resolvedTheme === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-indigo-400" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenAddModal}
            className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 border border-emerald-400/25 flex items-center justify-center text-white shadow-sm shadow-emerald-950/40 active:scale-95 transition shrink-0"
            title="Add URL / Magnet"
            aria-label="Add URL or Magnet"
          >
            <PlusCircle className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Desktop / Tablet Top Action Toolbar (md+ screens only) */}
      <header className="hidden md:flex min-h-14 bg-[#101520] border-b border-[#1f293d] px-3 lg:px-4 py-1.5 flex-nowrap overflow-x-auto no-scrollbar items-center justify-between gap-2 shrink-0 shadow-sm">
      {/* Left: Brand & Primary View Switcher */}
      <div className="flex items-center gap-2 lg:gap-3 shrink-0">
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
              <span className="hidden lg:inline-block text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-400 border border-blue-500/30">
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
          <span className="hidden lg:inline">{t('toolbar.repositories')}</span>
          {repoSummary && (
            <span className="hidden xl:inline-flex px-1.5 py-0.2 rounded-md text-[10px] font-mono tabular-nums bg-[#090c12] text-slate-300 border border-[#1f293d]">
              {repoSummary.enabledTrackers}T • {repoSummary.enabledProviders}P
            </span>
          )}
        </button>
        {/* Primary Action: Add URL / Magnet */}
        <button
          type="button"
          onClick={onOpenAddModal}
          className="inline-flex items-center gap-1.5 px-3 lg:px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 border border-emerald-400/25 text-white shadow-sm shadow-emerald-950/40 active:scale-[0.97] transition"
          title="Add Direct HTTP URL, Magnet URI, or .torrent (Ctrl+N)"
        >
          <PlusCircle className="w-3.5 h-3.5 shrink-0" />
          <span>Add URL</span>
          <kbd className="hidden 2xl:inline-flex items-center px-1.5 py-0.2 rounded bg-black/20 border border-white/15 font-mono text-[10px] font-medium text-emerald-50/90">
            Ctrl+N
          </kbd>
        </button>
      </div>

      {/* Right: Auto-Subtitle Quick Toggles (FA / EN), Speed Limiter & Telemetry */}
      <div className="flex items-center gap-1.5 lg:gap-2 shrink-0">
        {/* Auto-Subtitle Language Quick-Toggle */}
        <div className="hidden lg:flex items-center gap-1 bg-[#090c12] px-2 py-1 rounded-lg border border-[#1f293d]">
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
          className={`hidden lg:flex items-center gap-1.5 px-2 lg:px-2.5 py-1 rounded-lg text-xs font-mono tabular-nums border transition ${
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
        <div className="hidden xl:flex items-center gap-2 bg-[#090c12] px-2.5 py-1 rounded-lg border border-[#1f293d] font-mono text-xs tabular-nums">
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
    </>
  );
};
