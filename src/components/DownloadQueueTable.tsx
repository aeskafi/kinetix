import React, { useState } from 'react';
import {
  Layers,
  ArrowDownCircle,
  CheckCircle2,
  Magnet,
  Globe,
  Subtitles,
  ArrowUpDown,
  Power,
  Play,
  Pause,
  FolderOpen,
  Trash2,
  Search,
  PanelLeftClose,
  PanelLeftOpen,
  PlusCircle,
  Compass,
  X,
} from 'lucide-react';
import type { AppSettings, DownloadTaskItem } from '../types/ipc';
import { formatSpeed } from './TopToolbar';

export type QueueFilter = 'all' | 'downloading' | 'completed' | 'torrents' | 'http';
type SortColumn =
  | 'fileName'
  | 'totalLength'
  | 'status'
  | 'progress'
  | 'downloadSpeed'
  | 'etaSeconds';

interface DownloadQueueTableProps {
  tasks: DownloadTaskItem[];
  selectedGid: string | null;
  onSelectTask: (gid: string) => void;
  onOpenSubtitleInspector: (task: DownloadTaskItem) => void;
  onTogglePauseResume: (task: DownloadTaskItem) => void;
  onPauseAll: () => void;
  onResumeAll: () => void;
  onOpenFolder: () => void;
  onOpenTaskFolder: (task: DownloadTaskItem) => void;
  onRemoveTask: (task: DownloadTaskItem, deleteFiles?: boolean) => void;
  onClearCompleted: () => void;
  onSwitchToSearch: () => void;
  onOpenAddModal: () => void;
  settings: AppSettings;
  onToggleShutdownOnComplete: () => void;
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(2)} GB`;
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  const kb = bytes / 1024;
  return `${kb.toFixed(0)} KB`;
}

export function formatEta(seconds: number): string {
  if (!seconds || seconds <= 0) return '—';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    return `${hrs}h ${mins % 60}m`;
  }
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export const DownloadQueueTable: React.FC<DownloadQueueTableProps> = ({
  tasks,
  selectedGid,
  onSelectTask,
  onOpenSubtitleInspector,
  onTogglePauseResume,
  onPauseAll,
  onResumeAll,
  onOpenFolder,
  onOpenTaskFolder,
  onRemoveTask,
  onClearCompleted,
  onSwitchToSearch,
  onOpenAddModal,
  settings,
  onToggleShutdownOnComplete,
}) => {
  const [filter, setFilter] = useState<QueueFilter>('all');
  const [searchFilter, setSearchFilter] = useState('');
  const [sortCol, setSortCol] = useState<SortColumn>('progress');
  const [sortAsc, setSortAsc] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [checkedGids, setCheckedGids] = useState<Set<string>>(new Set());

  const handleSort = (col: SortColumn) => {
    if (sortCol === col) {
      setSortAsc(!sortAsc);
    } else {
      setSortCol(col);
      setSortAsc(false);
    }
  };

  const filteredTasks = tasks.filter((t) => {
    if (filter === 'downloading' && t.status !== 'active' && t.status !== 'waiting') {
      return false;
    }
    if (filter === 'completed' && t.status !== 'complete') return false;
    if (filter === 'torrents' && t.type !== 'TORRENT') return false;
    if (filter === 'http' && t.type !== 'HTTP') return false;
    if (
      searchFilter.trim() &&
      !t.fileName.toLowerCase().includes(searchFilter.trim().toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const sortedTasks = [...filteredTasks].sort((a, b) => {
    const dir = sortAsc ? 1 : -1;
    if (sortCol === 'fileName') return a.fileName.localeCompare(b.fileName) * dir;
    if (sortCol === 'status') return a.status.localeCompare(b.status) * dir;
    return ((a[sortCol] as number) - (b[sortCol] as number)) * dir;
  });

  const visibleGids = sortedTasks.map((t) => t.gid);
  const selectedTasks = sortedTasks.filter((t) => checkedGids.has(t.gid));
  const allVisibleChecked =
    visibleGids.length > 0 && visibleGids.every((gid) => checkedGids.has(gid));

  const activeTotalCount = tasks.filter((t) => t.status === 'active').length;
  const resumableTotalCount = tasks.filter(
    (t) => t.status === 'paused' || t.status === 'waiting'
  ).length;
  const selectedActiveCount = selectedTasks.filter((t) => t.status === 'active').length;
  const selectedResumableCount = selectedTasks.filter(
    (t) => t.status === 'paused' || t.status === 'waiting'
  ).length;

  const toggleCheck = (gid: string) => {
    setCheckedGids((prev) => {
      const next = new Set(prev);
      if (next.has(gid)) next.delete(gid);
      else next.add(gid);
      return next;
    });
  };

  const toggleCheckAllVisible = () => {
    setCheckedGids((prev) => {
      const next = new Set(prev);
      if (allVisibleChecked) {
        for (const gid of visibleGids) next.delete(gid);
      } else {
        for (const gid of visibleGids) next.add(gid);
      }
      return next;
    });
  };

  const handleBulkPause = () => {
    for (const t of selectedTasks) {
      if (t.status === 'active') onTogglePauseResume(t);
    }
  };

  const handleBulkResume = () => {
    for (const t of selectedTasks) {
      if (t.status !== 'active' && t.status !== 'complete') onTogglePauseResume(t);
    }
  };

  const handleBulkRemove = () => {
    for (const t of selectedTasks) {
      onRemoveTask(t, false);
    }
    setCheckedGids(new Set());
  };

  const counts = {
    all: tasks.length,
    downloading: tasks.filter((t) => t.status === 'active' || t.status === 'waiting')
      .length,
    completed: tasks.filter((t) => t.status === 'complete').length,
    torrents: tasks.filter((t) => t.type === 'TORRENT').length,
    http: tasks.filter((t) => t.type === 'HTTP').length,
  };

  const sidebarItems: Array<{
    id: QueueFilter;
    label: string;
    icon: React.ReactNode;
    count: number;
  }> = [
    {
      id: 'all',
      label: 'All Transfers',
      icon: <Layers className="w-4 h-4 text-blue-400 shrink-0" />,
      count: counts.all,
    },
    {
      id: 'downloading',
      label: 'Downloading',
      icon: <ArrowDownCircle className="w-4 h-4 text-emerald-400 shrink-0" />,
      count: counts.downloading,
    },
    {
      id: 'completed',
      label: 'Completed',
      icon: <CheckCircle2 className="w-4 h-4 text-indigo-400 shrink-0" />,
      count: counts.completed,
    },
    {
      id: 'torrents',
      label: 'Torrents',
      icon: <Magnet className="w-4 h-4 text-amber-400 shrink-0" />,
      count: counts.torrents,
    },
    {
      id: 'http',
      label: 'Direct HTTP',
      icon: <Globe className="w-4 h-4 text-cyan-400 shrink-0" />,
      count: counts.http,
    },
  ];

  return (
    <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
      {/* Mobile Horizontal Swipeable Filter Pills (< md screens only) */}
      <div className="md:hidden bg-[#101520] border-b border-[#1f293d] px-3 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
        {sidebarItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setFilter(item.id)}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 border transition ${
              filter === item.id
                ? 'bg-blue-600/25 text-blue-200 border-blue-500/45'
                : 'bg-[#090c12] text-slate-400 border-[#1f293d]'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
            <span className="px-1.5 py-0.2 rounded-md text-[10px] font-mono bg-[#090c12]/80 text-slate-300 border border-[#1f293d]">
              {item.count}
            </span>
          </button>
        ))}
      </div>

      {/* Collapsible Left Filter Sidebar (Desktop md+ only) */}
      <aside
        className={`hidden md:flex ${
          sidebarCollapsed ? 'w-14' : 'w-48 lg:w-56'
        } bg-[#101520] border-r border-[#1f293d] flex-col justify-between p-2.5 shrink-0 transition-all duration-200`}
      >
        <div className="space-y-1">
          <div className="flex items-center justify-between px-2 py-1">
            {!sidebarCollapsed && (
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Categories
              </span>
            )}
            <button
              type="button"
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-[#161e2e] transition ml-auto"
              title={sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          </div>

          {sidebarItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              title={`${item.label} (${item.count})`}
              className={`w-full flex items-center ${
                sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-2.5'
              } py-2 rounded-xl text-xs font-medium transition ${
                filter === item.id
                  ? 'bg-blue-600/20 text-blue-300 border border-blue-500/35 shadow-sm'
                  : 'text-slate-400 hover:bg-[#151c2b] hover:text-slate-200 border border-transparent'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                {item.icon}
                {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
              </span>
              {!sidebarCollapsed && (
                <span className="px-1.5 py-0.5 rounded-md text-[10px] font-mono tabular-nums bg-[#090c12] text-slate-400 border border-[#1f293d]">
                  {item.count}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Bottom Power Management Card */}
        {sidebarCollapsed ? (
          <button
            type="button"
            onClick={onToggleShutdownOnComplete}
            className={`mx-auto p-2 rounded-xl border transition ${
              settings.shutdownOnComplete
                ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                : 'bg-[#090c12] border-[#1f293d] text-slate-500 hover:text-slate-300'
            }`}
            title={`Auto-Sleep on Finish: ${
              settings.shutdownOnComplete ? 'Enabled' : 'Disabled'
            }`}
          >
            <Power className="w-4 h-4" />
          </button>
        ) : (
          <div className="p-3 rounded-xl bg-[#090c12] border border-[#1f293d] space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                <Power className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="truncate">Auto-Sleep</span>
              </span>
              <button
                type="button"
                onClick={onToggleShutdownOnComplete}
                className={`w-8 h-4 rounded-full transition relative shrink-0 ${
                  settings.shutdownOnComplete ? 'bg-emerald-600' : 'bg-slate-700'
                }`}
                title="Shutdown / Sleep when all downloads complete"
              >
                <span
                  className={`block w-3 h-3 rounded-full bg-white transition-transform ${
                    settings.shutdownOnComplete ? 'translate-x-4' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>
            <p className="text-[10px] text-slate-500 leading-snug">
              Suspend system once active transfers & subtitle syncs finish.
            </p>
          </div>
        )}
      </aside>

      {/* Main High-Density IDM Queue Table */}
      <div className="flex-1 flex flex-col overflow-hidden bg-[#090c12]">
        {/* Sub-Toolbar: Queue Actions, In-Queue Filter & Bulk Selection */}
        <div className="px-4 py-2 bg-[#0d121b] border-b border-[#1f293d] flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-56 sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Filter queue by filename..."
                className="w-full pl-8 pr-7 py-1.5 bg-[#090c12] border border-[#1f293d] focus:border-blue-500 rounded-lg text-xs text-slate-200 placeholder-slate-500 outline-none"
              />
              {searchFilter && (
                <button
                  type="button"
                  onClick={() => setSearchFilter('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1 bg-[#090c12] p-0.5 rounded-lg border border-[#1f293d]">
              <button
                type="button"
                disabled={resumableTotalCount === 0}
                onClick={onResumeAll}
                className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold transition ${
                  resumableTotalCount > 0
                    ? 'bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border border-emerald-500/40'
                    : 'text-slate-500 opacity-40 cursor-not-allowed border border-transparent'
                }`}
                title={
                  resumableTotalCount > 0
                    ? `Resume ${resumableTotalCount} paused/waiting transfer(s)`
                    : 'No paused or waiting transfers to resume'
                }
              >
                <Play className="w-3 h-3" />
                <span>
                  Resume All{resumableTotalCount > 0 ? ` (${resumableTotalCount})` : ''}
                </span>
              </button>
              <button
                type="button"
                disabled={activeTotalCount === 0}
                onClick={onPauseAll}
                className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold transition ${
                  activeTotalCount > 0
                    ? 'bg-amber-600/20 hover:bg-amber-600/35 text-amber-300 border border-amber-500/40'
                    : 'text-slate-500 opacity-40 cursor-not-allowed border border-transparent'
                }`}
                title={
                  activeTotalCount > 0
                    ? `Pause ${activeTotalCount} active transfer(s)`
                    : 'No active transfers to pause'
                }
              >
                <Pause className="w-3 h-3" />
                <span>
                  Pause All{activeTotalCount > 0 ? ` (${activeTotalCount})` : ''}
                </span>
              </button>
              <button
                type="button"
                onClick={onOpenFolder}
                className="flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium hover:bg-[#161e2e] text-blue-300 transition border border-transparent"
                title="Open Download Folder"
              >
                <FolderOpen className="w-3 h-3" />
                <span className="hidden sm:inline">Folder</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400 font-mono tabular-nums">
            {selectedTasks.length > 0 && (
              <div className="flex items-center gap-1.5 pr-2 mr-1 border-r border-[#1f293d] font-sans">
                <span className="px-2 py-0.5 rounded-md bg-blue-600/25 text-blue-200 border border-blue-500/40 text-[11px] font-semibold">
                  {selectedTasks.length} selected
                </span>
                <button
                  type="button"
                  disabled={selectedResumableCount === 0}
                  onClick={handleBulkResume}
                  className="px-2 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 disabled:opacity-35 disabled:cursor-not-allowed text-emerald-300 border border-emerald-500/40 text-[11px] font-semibold inline-flex items-center gap-1 transition"
                  title="Resume selected tasks"
                >
                  <Play className="w-3 h-3" />
                  Resume
                </button>
                <button
                  type="button"
                  disabled={selectedActiveCount === 0}
                  onClick={handleBulkPause}
                  className="px-2 py-1 rounded-lg bg-amber-600/20 hover:bg-amber-600/35 disabled:opacity-35 disabled:cursor-not-allowed text-amber-300 border border-amber-500/40 text-[11px] font-semibold inline-flex items-center gap-1 transition"
                  title="Pause selected tasks"
                >
                  <Pause className="w-3 h-3" />
                  Pause
                </button>
                <button
                  type="button"
                  onClick={handleBulkRemove}
                  className="px-2 py-1 rounded-lg bg-red-600/20 hover:bg-red-600/35 text-red-300 border border-red-500/40 text-[11px] font-semibold inline-flex items-center gap-1 transition"
                  title="Remove selected tasks from queue"
                >
                  <Trash2 className="w-3 h-3" />
                  Remove
                </button>
                <button
                  type="button"
                  onClick={() => setCheckedGids(new Set())}
                  className="p-1 rounded text-slate-400 hover:text-white"
                  title="Clear selection"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            {counts.completed > 0 && (
              <button
                type="button"
                onClick={onClearCompleted}
                className="px-2.5 py-1 rounded-lg bg-[#141a28] hover:bg-[#1f293d] text-slate-300 border border-[#1f293d] font-sans text-xs font-medium transition"
                title="Remove completed items from queue list (keeps downloaded files on disk)"
              >
                Clear Completed ({counts.completed})
              </button>
            )}
            <span>
              Showing <strong className="text-slate-200">{sortedTasks.length}</strong> of{' '}
              {tasks.length} tasks
            </span>
          </div>
        </div>

        {/* Queue Table or Empty State */}
        <div className="flex-1 overflow-auto">
          {sortedTasks.length === 0 ? (
            <div className="h-full min-h-[240px] flex flex-col items-center justify-center text-center p-6">
              <div className="w-12 h-12 rounded-2xl bg-[#101520] border border-[#1f293d] flex items-center justify-center mb-3">
                <ArrowDownCircle className="w-6 h-6 text-blue-400" />
              </div>
              <h3 className="text-sm font-bold text-slate-200">
                No downloads in this view
              </h3>
              <p className="text-xs text-slate-500 max-w-md mt-1">
                Search for movies & TV series with automatic Persian/English release-synced
                subtitles, or paste any direct HTTP/HTTPS link or Magnet URI.
              </p>
              <div className="flex items-center gap-2.5 mt-4">
                <button
                  type="button"
                  onClick={onSwitchToSearch}
                  className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm transition"
                >
                  <Compass className="w-3.5 h-3.5" />
                  Browse Movies & Series
                </button>
                <button
                  type="button"
                  onClick={onOpenAddModal}
                  className="px-3.5 py-2 rounded-xl bg-[#141a28] hover:bg-[#1c2538] text-slate-200 border border-[#1f293d] text-xs font-semibold flex items-center gap-1.5 transition"
                >
                  <PlusCircle className="w-3.5 h-3.5 text-emerald-400" />
                  Add Direct URL / Magnet
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Mobile Touch-Friendly Download Cards (< md screens only) */}
              <div className="md:hidden p-3 space-y-2.5">
                {sortedTasks.map((task) => {
                  const isChecked = checkedGids.has(task.gid);
                  return (
                    <div
                      key={task.gid}
                      onClick={() => onSelectTask(task.gid)}
                      className={`p-3 rounded-2xl border space-y-2.5 transition ${
                        isChecked
                          ? 'bg-indigo-600/15 border-indigo-500/45'
                          : 'bg-[#101520] border-[#1f293d]'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {}}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleCheck(task.gid);
                          }}
                          className="mt-0.5 rounded border-slate-600 bg-[#090c12] text-blue-500 focus:ring-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-mono font-semibold text-slate-100 break-all line-clamp-2">
                            {task.fileName}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px] font-mono">
                            <span
                              className={`px-1.5 py-0.5 rounded font-bold ${
                                task.type === 'TORRENT'
                                  ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                                  : 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                              }`}
                            >
                              {task.type}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded capitalize ${
                                task.status === 'active'
                                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                  : task.status === 'complete'
                                  ? 'bg-blue-500/15 text-blue-300 border border-blue-500/30'
                                  : task.status === 'error'
                                  ? 'bg-red-500/15 text-red-300 border border-red-500/30'
                                  : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                              }`}
                            >
                              {task.status === 'active' ? 'Downloading' : task.status}
                            </span>
                            <span className="text-slate-400">
                              {formatFileSize(task.completedLength)} / {formatFileSize(task.totalLength)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Progress Bar */}
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 bg-[#090c12] rounded-full overflow-hidden border border-[#1f293d]">
                          <div
                            className={`h-full transition-all duration-300 ${
                              task.status === 'complete'
                                ? 'bg-blue-500'
                                : task.status === 'paused'
                                ? 'bg-amber-500'
                                : task.status === 'error'
                                ? 'bg-red-500'
                                : 'bg-gradient-to-r from-blue-600 to-emerald-400'
                            }`}
                            style={{ width: `${Math.min(100, task.progress)}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-mono text-slate-200 tabular-nums w-11 text-right">
                          {task.progress.toFixed(0)}%
                        </span>
                      </div>

                      {/* Card Footer Actions */}
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span className="text-[10px] text-slate-400 truncate">
                          {task.status === 'active' && task.downloadSpeed > 0
                            ? `${formatSpeed(task.downloadSpeed)} • ${formatEta(task.etaSeconds)}`
                            : task.errorMessage || task.subtitleStatus}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {task.status !== 'complete' && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onTogglePauseResume(task);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-[#161e2e] border border-[#24314a] text-xs font-semibold inline-flex items-center gap-1 text-slate-100"
                            >
                              {task.status === 'active' ? (
                                <><Pause className="w-3.5 h-3.5 text-amber-400" /> Pause</>
                              ) : (
                                <><Play className="w-3.5 h-3.5 text-emerald-400" /> Resume</>
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenTaskFolder(task);
                            }}
                            className="p-1.5 rounded-lg bg-[#161e2e] border border-[#24314a] text-blue-400"
                            title="Open"
                          >
                            <FolderOpen className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onRemoveTask(task, false);
                            }}
                            className="p-1.5 rounded-lg bg-[#161e2e] border border-[#24314a] text-red-400"
                            title="Remove"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop High-Density Table (md+ screens only) */}
              <table className="hidden md:table w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-[#101520] border-b border-[#1f293d] text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="py-2.5 pl-3 pr-1 w-8">
                    <input
                      type="checkbox"
                      checked={allVisibleChecked}
                      onChange={toggleCheckAllVisible}
                      aria-label="Select all visible downloads"
                      className="rounded border-slate-600 bg-[#090c12] text-blue-500 focus:ring-0 cursor-pointer"
                    />
                  </th>
                  <th
                    onClick={() => handleSort('fileName')}
                    className="py-2.5 px-2 cursor-pointer hover:text-white select-none w-[24%] max-w-[260px]"
                  >
                    <span className="inline-flex items-center gap-1">
                      File Name <ArrowUpDown className="w-3 h-3" />
                    </span>
                  </th>
                  <th className="py-2.5 px-2 hidden md:table-cell">Type</th>
                  <th
                    onClick={() => handleSort('totalLength')}
                    className="py-2.5 px-2 cursor-pointer hover:text-white select-none whitespace-nowrap"
                  >
                    <span className="inline-flex items-center gap-1">
                      Size <ArrowUpDown className="w-3 h-3" />
                    </span>
                  </th>
                  <th
                    onClick={() => handleSort('status')}
                    className="py-2.5 px-2 cursor-pointer hover:text-white select-none"
                  >
                    Status
                  </th>
                  <th
                    onClick={() => handleSort('progress')}
                    className="py-2.5 px-2 w-32 lg:w-44 cursor-pointer hover:text-white select-none"
                  >
                    <span className="inline-flex items-center gap-1">
                      Progress <ArrowUpDown className="w-3 h-3" />
                    </span>
                  </th>
                  <th
                    onClick={() => handleSort('downloadSpeed')}
                    className="py-2.5 px-2 cursor-pointer hover:text-white select-none whitespace-nowrap"
                  >
                    <span className="inline-flex items-center gap-1">
                      Speed <ArrowUpDown className="w-3 h-3" />
                    </span>
                  </th>
                  <th
                    onClick={() => handleSort('etaSeconds')}
                    className="py-2.5 px-2 cursor-pointer hover:text-white select-none hidden sm:table-cell"
                  >
                    ETA
                  </th>
                  <th className="py-2.5 px-2 hidden xl:table-cell">Peers / Segs</th>
                  <th className="py-2.5 px-2 hidden lg:table-cell">Subtitles</th>
                  <th className="py-2.5 px-3 text-right sticky right-0 z-20 bg-[#101520]">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#151d2c] text-xs">
                {sortedTasks.map((task) => {
                  const isSelected = task.gid === selectedGid;
                  const isChecked = checkedGids.has(task.gid);
                  const isSynced = task.subtitleStatus.includes('Synced');

                  return (
                    <tr
                      key={task.gid}
                      onClick={() => onSelectTask(task.gid)}
                      className={`cursor-pointer transition group ${
                        isChecked
                          ? 'bg-indigo-600/15 hover:bg-indigo-600/20'
                          : isSelected
                          ? 'bg-blue-600/15 hover:bg-blue-600/20'
                          : 'hover:bg-[#121826]'
                      }`}
                    >
                      {/* Row Selector Checkbox */}
                      <td
                        className="py-2.5 pl-3 pr-1 w-8"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleCheck(task.gid);
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {}}
                          aria-label={`Select ${task.fileName}`}
                          className="rounded border-slate-600 bg-[#090c12] text-blue-500 focus:ring-0 cursor-pointer"
                        />
                      </td>

                      {/* File Name */}
                      <td className="py-2.5 px-2 font-medium text-slate-100 max-w-[160px] md:max-w-[200px] lg:max-w-[240px] xl:max-w-[280px]">
                        <span
                          className="block truncate font-mono text-xs"
                          title={task.fileName}
                        >
                          {task.fileName}
                        </span>
                      </td>

                      {/* Type Badge (HTTP vs TORRENT) */}
                      <td className="py-2.5 px-2 whitespace-nowrap hidden md:table-cell">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold ${
                            task.type === 'TORRENT'
                              ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                              : 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                          }`}
                        >
                          {task.type}
                        </span>
                      </td>

                      {/* Size */}
                      <td className="py-2.5 px-2 font-mono text-slate-300 whitespace-nowrap tabular-nums">
                        {formatFileSize(task.completedLength)} /{' '}
                        {formatFileSize(task.totalLength)}
                      </td>

                      {/* Status */}
                      <td className="py-2.5 px-2 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium capitalize ${
                            task.status === 'active'
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                              : task.status === 'complete'
                              ? 'bg-blue-500/15 text-blue-300 border border-blue-500/30'
                              : task.status === 'paused'
                              ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              task.status === 'active'
                                ? 'bg-emerald-400 animate-pulse'
                                : task.status === 'complete'
                                ? 'bg-blue-400'
                                : 'bg-amber-400'
                            }`}
                          />
                          {task.status === 'active' ? 'Downloading' : task.status}
                        </span>
                      </td>

                      {/* Animated IDM Progress Bar */}
                      <td className="py-2.5 px-2">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2.5 bg-[#141b29] rounded-full overflow-hidden border border-[#222d42]">
                            <div
                              className={`h-full transition-all duration-300 ${
                                task.status === 'complete'
                                  ? 'bg-blue-500'
                                  : task.status === 'paused'
                                  ? 'bg-amber-500'
                                  : 'bg-gradient-to-r from-blue-600 via-blue-500 to-emerald-400 kinetix-stripe-active'
                              }`}
                              style={{ width: `${Math.min(100, task.progress)}%` }}
                            />
                          </div>
                          <span className="font-mono text-[11px] text-slate-200 w-10 text-right tabular-nums">
                            {task.progress.toFixed(1)}%
                          </span>
                        </div>
                      </td>

                      {/* Transfer Rate */}
                      <td className="py-2.5 px-2 font-mono text-emerald-400 whitespace-nowrap tabular-nums">
                        {task.status === 'active' ? formatSpeed(task.downloadSpeed) : '—'}
                      </td>

                      {/* ETA */}
                      <td className="py-2.5 px-2 font-mono text-slate-300 whitespace-nowrap tabular-nums hidden sm:table-cell">
                        {task.status === 'active' ? formatEta(task.etaSeconds) : '—'}
                      </td>

                      {/* Seeders / Connections */}
                      <td className="py-2.5 px-2 font-mono text-slate-400 whitespace-nowrap tabular-nums hidden xl:table-cell">
                        {task.type === 'TORRENT'
                          ? `${task.numSeeders}s / ${task.connections}c`
                          : `${task.connections} segs`}
                      </td>

                      {/* Subtitle Status Badge */}
                      <td className="py-2.5 px-2 whitespace-nowrap hidden lg:table-cell">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenSubtitleInspector(task);
                          }}
                          className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11px] font-medium border transition ${
                            isSynced
                              ? 'bg-purple-500/15 text-purple-200 border-purple-500/40 hover:bg-purple-500/25'
                              : 'bg-[#141a28] text-slate-300 border-[#222d42] hover:border-purple-500/40'
                          }`}
                          title="Open Synced Subtitles Drawer & Side-by-Side .srt Files"
                        >
                          <Subtitles className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                          <span className="truncate max-w-[115px]">
                            {task.subtitleStatus}
                          </span>
                        </button>
                      </td>

                      {/* Row Quick Actions (sticky so always visible) */}
                      <td
                        className={`py-2.5 px-3 text-right whitespace-nowrap sticky right-0 z-10 ${
                          isChecked
                            ? 'bg-[#131932]'
                            : isSelected
                            ? 'bg-[#0f1c35]'
                            : 'bg-[#090c12] group-hover:bg-[#121826]'
                        }`}
                      >
                        <div className="inline-flex items-center justify-end gap-1">
                          {task.status !== 'complete' && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onTogglePauseResume(task);
                              }}
                              className="p-1.5 rounded-lg bg-[#141a28] hover:bg-[#1f293d] text-slate-300 border border-[#222d42] transition"
                              title={task.status === 'active' ? 'Pause' : 'Resume'}
                            >
                              {task.status === 'active' ? (
                                <Pause className="w-3.5 h-3.5 text-amber-400" />
                              ) : (
                                <Play className="w-3.5 h-3.5 text-emerald-400" />
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenTaskFolder(task);
                            }}
                            className="p-1.5 rounded-lg bg-[#141a28] hover:bg-[#1f293d] text-slate-300 border border-[#222d42] transition"
                            title="Show in Folder"
                          >
                            <FolderOpen className="w-3.5 h-3.5 text-blue-400" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onRemoveTask(task, false);
                            }}
                            className="p-1.5 rounded-lg bg-[#141a28] hover:bg-red-950/60 text-slate-400 hover:text-red-300 border border-[#222d42] transition"
                            title="Remove Transfer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
