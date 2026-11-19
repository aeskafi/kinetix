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
} from 'lucide-react';
import type { AppSettings, DownloadTaskItem } from '../types/ipc';
import { formatSpeed } from './TopToolbar';

export type QueueFilter = 'all' | 'downloading' | 'completed' | 'torrents' | 'http';
type SortColumn = 'fileName' | 'totalLength' | 'status' | 'progress' | 'downloadSpeed' | 'etaSeconds';

interface DownloadQueueTableProps {
  tasks: DownloadTaskItem[];
  selectedGid: string | null;
  onSelectTask: (gid: string) => void;
  onOpenSubtitleInspector: (task: DownloadTaskItem) => void;
  onTogglePauseResume: (task: DownloadTaskItem) => void;
  onOpenTaskFolder: (task: DownloadTaskItem) => void;
  settings: AppSettings;
  onToggleShutdownOnComplete: () => void;
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(2)} GB`;
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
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
  onOpenTaskFolder,
  settings,
  onToggleShutdownOnComplete,
}) => {
  const [filter, setFilter] = useState<QueueFilter>('all');
  const [sortCol, setSortCol] = useState<SortColumn>('progress');
  const [sortAsc, setSortAsc] = useState(false);

  const handleSort = (col: SortColumn) => {
    if (sortCol === col) {
      setSortAsc(!sortAsc);
    } else {
      setSortCol(col);
      setSortAsc(false);
    }
  };

  const filteredTasks = tasks.filter((t) => {
    if (filter === 'downloading') return t.status === 'active' || t.status === 'waiting';
    if (filter === 'completed') return t.status === 'complete';
    if (filter === 'torrents') return t.type === 'TORRENT';
    if (filter === 'http') return t.type === 'HTTP';
    return true;
  });

  const sortedTasks = [...filteredTasks].sort((a, b) => {
    const dir = sortAsc ? 1 : -1;
    if (sortCol === 'fileName') return a.fileName.localeCompare(b.fileName) * dir;
    if (sortCol === 'status') return a.status.localeCompare(b.status) * dir;
    return ((a[sortCol] as number) - (b[sortCol] as number)) * dir;
  });

  const counts = {
    all: tasks.length,
    downloading: tasks.filter((t) => t.status === 'active' || t.status === 'waiting').length,
    completed: tasks.filter((t) => t.status === 'complete').length,
    torrents: tasks.filter((t) => t.type === 'TORRENT').length,
    http: tasks.filter((t) => t.type === 'HTTP').length,
  };

  const sidebarItems: Array<{ id: QueueFilter; label: string; icon: React.ReactNode; count: number }> = [
    { id: 'all', label: 'All Downloads', icon: <Layers className="w-4 h-4 text-blue-400" />, count: counts.all },
    { id: 'downloading', label: 'Downloading', icon: <ArrowDownCircle className="w-4 h-4 text-emerald-400" />, count: counts.downloading },
    { id: 'completed', label: 'Completed', icon: <CheckCircle2 className="w-4 h-4 text-indigo-400" />, count: counts.completed },
    { id: 'torrents', label: 'Torrents', icon: <Magnet className="w-4 h-4 text-amber-400" />, count: counts.torrents },
    { id: 'http', label: 'Direct HTTP', icon: <Globe className="w-4 h-4 text-cyan-400" />, count: counts.http },
  ];

  return (
    <div className="flex-1 flex overflow-hidden">
      {/* Left Filter Sidebar */}
      <aside className="w-56 bg-[#111621] border-r border-[#222b3d] flex flex-col justify-between p-3 shrink-0">
        <div className="space-y-1">
          <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Transfer Categories
          </div>
          {sidebarItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setFilter(item.id)}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition ${
                filter === item.id
                  ? 'bg-blue-600/15 text-blue-300 border border-blue-500/30'
                  : 'text-slate-400 hover:bg-[#161c2a] hover:text-slate-200 border border-transparent'
              }`}
            >
              <span className="flex items-center gap-2.5">
                {item.icon}
                {item.label}
              </span>
              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-[#0b0e14] text-slate-400 border border-[#222b3d]">
                {item.count}
              </span>
            </button>
          ))}
        </div>

        {/* Bottom Power Management Card */}
        <div className="p-3 rounded-xl bg-[#0b0e14] border border-[#222b3d] space-y-2">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
              <Power className="w-3.5 h-3.5 text-amber-400" />
              Auto-Sleep on Finish
            </span>
            <button
              onClick={onToggleShutdownOnComplete}
              className={`w-8 h-4 rounded-full transition relative ${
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
          <p className="text-[10px] text-slate-500 leading-relaxed">
            Suspend system automatically once all active aria2c queues and subtitle syncs complete.
          </p>
        </div>
      </aside>

      {/* Main High-Density IDM Queue Table */}
      <div className="flex-1 flex flex-col overflow-hidden bg-[#0b0e14]">
        <div className="flex-1 overflow-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-[#111621] border-b border-[#222b3d] text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <tr>
                <th
                  onClick={() => handleSort('fileName')}
                  className="py-2.5 px-4 cursor-pointer hover:text-white select-none"
                >
                  <span className="inline-flex items-center gap-1">
                    File Name <ArrowUpDown className="w-3 h-3" />
                  </span>
                </th>
                <th className="py-2.5 px-2.5">Type</th>
                <th
                  onClick={() => handleSort('totalLength')}
                  className="py-2.5 px-3 cursor-pointer hover:text-white select-none"
                >
                  <span className="inline-flex items-center gap-1">
                    Size <ArrowUpDown className="w-3 h-3" />
                  </span>
                </th>
                <th
                  onClick={() => handleSort('status')}
                  className="py-2.5 px-3 cursor-pointer hover:text-white select-none"
                >
                  Status
                </th>
                <th
                  onClick={() => handleSort('progress')}
                  className="py-2.5 px-3 w-48 cursor-pointer hover:text-white select-none"
                >
                  <span className="inline-flex items-center gap-1">
                    Progress <ArrowUpDown className="w-3 h-3" />
                  </span>
                </th>
                <th
                  onClick={() => handleSort('downloadSpeed')}
                  className="py-2.5 px-3 cursor-pointer hover:text-white select-none"
                >
                  <span className="inline-flex items-center gap-1">
                    Transfer Rate <ArrowUpDown className="w-3 h-3" />
                  </span>
                </th>
                <th
                  onClick={() => handleSort('etaSeconds')}
                  className="py-2.5 px-3 cursor-pointer hover:text-white select-none"
                >
                  ETA
                </th>
                <th className="py-2.5 px-3">Seeds / Conn</th>
                <th className="py-2.5 px-4">Subtitle Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#182030] text-xs">
              {sortedTasks.map((task) => {
                const isSelected = task.gid === selectedGid;
                const isSynced = task.subtitleStatus.includes('Synced');

                return (
                  <tr
                    key={task.gid}
                    onClick={() => onSelectTask(task.gid)}
                    className={`cursor-pointer transition ${
                      isSelected
                        ? 'bg-blue-600/15 hover:bg-blue-600/20'
                        : 'hover:bg-[#131926]'
                    }`}
                  >
                    {/* File Name + Quick Hover Controls */}
                    <td className="py-2.5 px-4 font-medium text-slate-100">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate max-w-xs font-mono text-xs" title={task.fileName}>
                          {task.fileName}
                        </span>
                        <div className="flex items-center gap-1 opacity-80">
                          {task.status !== 'complete' && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onTogglePauseResume(task);
                              }}
                              className="p-1 rounded hover:bg-[#222b3d] text-slate-300"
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
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenTaskFolder(task);
                            }}
                            className="p-1 rounded hover:bg-[#222b3d] text-slate-300"
                            title="Show in Folder"
                          >
                            <FolderOpen className="w-3.5 h-3.5 text-blue-400" />
                          </button>
                        </div>
                      </div>
                    </td>

                    {/* Type Badge (HTTP vs TORRENT) */}
                    <td className="py-2.5 px-2.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                          task.type === 'TORRENT'
                            ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                            : 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                        }`}
                      >
                        {task.type}
                      </span>
                    </td>

                    {/* Size */}
                    <td className="py-2.5 px-3 font-mono text-slate-300 whitespace-nowrap">
                      {formatFileSize(task.completedLength)} / {formatFileSize(task.totalLength)}
                    </td>

                    {/* Status */}
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium capitalize ${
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

                    {/* IDM Progress Bar */}
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 bg-[#161c2a] rounded-full overflow-hidden border border-[#222b3d]">
                          <div
                            className={`h-full transition-all duration-300 ${
                              task.status === 'complete'
                                ? 'bg-blue-500'
                                : task.status === 'paused'
                                ? 'bg-amber-500'
                                : 'bg-gradient-to-r from-blue-500 to-emerald-400'
                            }`}
                            style={{ width: `${Math.min(100, task.progress)}%` }}
                          />
                        </div>
                        <span className="font-mono text-[11px] text-slate-300 w-11 text-right">
                          {task.progress.toFixed(1)}%
                        </span>
                      </div>
                    </td>

                    {/* Transfer Rate */}
                    <td className="py-2.5 px-3 font-mono text-emerald-400 whitespace-nowrap">
                      {task.status === 'active' ? formatSpeed(task.downloadSpeed) : '—'}
                    </td>

                    {/* ETA */}
                    <td className="py-2.5 px-3 font-mono text-slate-300 whitespace-nowrap">
                      {task.status === 'active' ? formatEta(task.etaSeconds) : '—'}
                    </td>

                    {/* Seeders / Connections */}
                    <td className="py-2.5 px-3 font-mono text-slate-300">
                      {task.type === 'TORRENT'
                        ? `${task.numSeeders} seeds (${task.connections} conn)`
                        : `${task.connections} segments`}
                    </td>

                    {/* Subtitle Status Badge */}
                    <td className="py-2.5 px-4">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenSubtitleInspector(task);
                        }}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium border transition ${
                          isSynced
                            ? 'bg-purple-500/15 text-purple-200 border-purple-500/40 hover:bg-purple-500/25'
                            : 'bg-[#161c2a] text-slate-300 border-[#222b3d] hover:border-purple-500/40'
                        }`}
                        title="Click to open Synced Subtitles Drawer & side-by-side .srt files"
                      >
                        <Subtitles className="w-3.5 h-3.5 text-purple-400" />
                        <span>{task.subtitleStatus}</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
