import React, { useState, useEffect } from 'react';
import {
  Activity,
  Subtitles,
  Users,
  Radio,
  CheckCircle2,
  Download,
  FolderOpen,
  Sparkles,
  Loader2,
  ChevronDown,
  ChevronUp,
  Maximize2,
  Minimize2,
  RefreshCw,
} from 'lucide-react';
import type {
  DownloadTaskItem,
  SavedSubtitleInfo,
  SubtitleCandidate,
} from '../types/ipc';
import { formatSpeed } from './TopToolbar';

export type InspectorTab = 'segments' | 'subtitles' | 'peers' | 'trackers';
type DrawerHeightMode = 'collapsed' | 'normal' | 'expanded';

interface InspectorDrawerProps {
  task: DownloadTaskItem | null;
  activeTab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  onSubtitleSaved: (gid: string, saved: SavedSubtitleInfo) => void;
}

export const InspectorDrawer: React.FC<InspectorDrawerProps> = ({
  task,
  activeTab,
  onTabChange,
  onSubtitleSaved,
}) => {
  const [candidates, setCandidates] = useState<SubtitleCandidate[]>([]);
  const [loadingSubs, setLoadingSubs] = useState(false);
  const [downloadingSubId, setDownloadingSubId] = useState<string | null>(null);
  const [subNotice, setSubNotice] = useState<string | null>(null);
  const [subLangFilter, setSubLangFilter] = useState<'all' | 'fa' | 'en'>('all');
  const [heightMode, setHeightMode] = useState<DrawerHeightMode>('normal');

  useEffect(() => {
    if (task && activeTab === 'subtitles') {
      if (heightMode === 'collapsed') {
        setHeightMode('normal');
      }
      void fetchSubtitlesForTask(task);
    }
  }, [task?.gid, activeTab]);

  const fetchSubtitlesForTask = async (targetTask: DownloadTaskItem) => {
    setLoadingSubs(true);
    try {
      const results = await window.kinetix.searchSubtitles({
        imdbId: targetTask.imdbId,
        releaseTitle: targetTask.releaseTitle || targetTask.fileName,
        languages: ['fa', 'en'],
        videoFilePath: targetTask.filePath,
      });
      setCandidates(results);
    } finally {
      setLoadingSubs(false);
    }
  };

  const handleManualSubtitleDownload = async (candidate: SubtitleCandidate) => {
    if (!task) return;
    setDownloadingSubId(candidate.id);
    try {
      const saved = await window.kinetix.downloadSubtitle({
        gid: task.gid,
        candidate,
        videoFilePath: task.filePath,
      });
      onSubtitleSaved(task.gid, saved);
      setSubNotice(`Saved UTF-8 side-by-side subtitle: ${saved.filePath}`);
      setTimeout(() => setSubNotice(null), 5000);
    } finally {
      setDownloadingSubId(null);
    }
  };

  const heightClass =
    heightMode === 'collapsed'
      ? 'h-10'
      : heightMode === 'expanded'
      ? 'h-80 lg:h-96'
      : 'h-60 lg:h-64';

  if (!task) {
    return (
      <div className="h-10 bg-[#101520] border-t border-[#1f293d] px-4 flex items-center justify-between text-xs text-slate-500 shrink-0">
        <span>
          Select a transfer in the queue above to inspect IDM segments, speed telemetry,
          peers, and matched subtitles.
        </span>
      </div>
    );
  }

  const maxSpeed = Math.max(...task.speedHistory, 1024 * 1024);
  const peakSpeed = Math.max(...task.speedHistory, 0);
  const graphPoints = task.speedHistory
    .map((s, idx) => {
      const x = (idx / Math.max(1, task.speedHistory.length - 1)) * 280;
      const y = 66 - (s / maxSpeed) * 56;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const visibleCandidates =
    subLangFilter === 'all'
      ? candidates
      : candidates.filter((c) => c.language.toLowerCase() === subLangFilter);

  const handleTabClick = (tab: InspectorTab) => {
    onTabChange(tab);
    if (heightMode === 'collapsed') {
      setHeightMode('normal');
    }
  };

  return (
    <section
      className={`${heightClass} bg-[#101520] border-t border-[#1f293d] flex flex-col shrink-0 transition-all duration-200`}
    >
      {/* Inspector Header & Tabs */}
      <div className="h-10 px-3 lg:px-4 border-b border-[#1f293d] flex items-center justify-between gap-2 bg-[#0c1018] shrink-0">
        <div className="flex items-center gap-1 overflow-x-auto">
          <button
            type="button"
            onClick={() => handleTabClick('segments')}
            className={`flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition ${
              activeTab === 'segments'
                ? 'bg-blue-600/20 text-blue-300 border border-blue-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Activity className="w-3.5 h-3.5 shrink-0" />
            <span>Speed & 16-Split Segments</span>
          </button>

          <button
            type="button"
            onClick={() => handleTabClick('subtitles')}
            className={`flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition ${
              activeTab === 'subtitles'
                ? 'bg-purple-600/20 text-purple-200 border border-purple-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Subtitles className="w-3.5 h-3.5 text-purple-400 shrink-0" />
            <span>Matched Subtitles</span>
            {task.savedSubtitles.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-purple-500/25 text-purple-200 tabular-nums">
                {task.savedSubtitles.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => handleTabClick('peers')}
            className={`flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition ${
              activeTab === 'peers'
                ? 'bg-blue-600/20 text-blue-300 border border-blue-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Users className="w-3.5 h-3.5 shrink-0" />
            <span>Peers ({task.peers.length})</span>
          </button>

          <button
            type="button"
            onClick={() => handleTabClick('trackers')}
            className={`flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition ${
              activeTab === 'trackers'
                ? 'bg-blue-600/20 text-blue-300 border border-blue-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Radio className="w-3.5 h-3.5 shrink-0" />
            <span>Trackers ({task.trackers.length})</span>
          </button>
        </div>

        {/* Right: Target File Path & Drawer Size Controls */}
        <div className="flex items-center gap-2">
          <div className="hidden md:flex items-center gap-1.5 text-[11px] font-mono text-slate-400 truncate max-w-xs lg:max-w-md">
            <span className="truncate" title={task.filePath}>
              {task.filePath}
            </span>
            <button
              type="button"
              onClick={() => window.kinetix.openFolder(task.filePath)}
              className="text-blue-400 hover:text-blue-300 p-1 rounded hover:bg-[#161e2e] shrink-0"
              title="Open file location"
            >
              <FolderOpen className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center bg-[#090c12] p-0.5 rounded-lg border border-[#1f293d]">
            <button
              type="button"
              onClick={() =>
                setHeightMode(heightMode === 'expanded' ? 'normal' : 'expanded')
              }
              className="p-1 rounded text-slate-400 hover:text-white hover:bg-[#161e2e]"
              title={
                heightMode === 'expanded'
                  ? 'Restore Standard Inspector Height'
                  : 'Expand Inspector Height'
              }
            >
              {heightMode === 'expanded' ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() =>
                setHeightMode(heightMode === 'collapsed' ? 'normal' : 'collapsed')
              }
              className="p-1 rounded text-slate-400 hover:text-white hover:bg-[#161e2e]"
              title={
                heightMode === 'collapsed'
                  ? 'Show Inspector Drawer'
                  : 'Collapse Inspector Drawer'
              }
            >
              {heightMode === 'collapsed' ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Tab Content Area */}
      {heightMode !== 'collapsed' && (
        <div className="flex-1 overflow-y-auto p-3 lg:p-4">
          {/* TAB 1: Real-time Speed Graph & IDM 16-Chunk Progress Grid */}
          {activeTab === 'segments' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 h-full items-stretch">
              {/* Live Speed Telemetry Chart */}
              <div className="lg:col-span-4 bg-[#090c12] border border-[#1f293d] rounded-xl p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400 font-medium">Transfer Rate</span>
                  <div className="flex items-center gap-2 font-mono tabular-nums">
                    <span className="text-[11px] text-slate-500">
                      Peak: {formatSpeed(peakSpeed)}
                    </span>
                    <span className="text-emerald-400 font-bold">
                      {formatSpeed(task.downloadSpeed)}
                    </span>
                  </div>
                </div>

                <svg viewBox="0 0 280 70" className="w-full h-20 my-1 overflow-visible">
                  <defs>
                    <linearGradient id="speedFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10b981" stopOpacity="0.35" />
                      <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
                    </linearGradient>
                  </defs>
                  <line
                    x1="0"
                    y1="20"
                    x2="280"
                    y2="20"
                    stroke="#1a2234"
                    strokeDasharray="3 3"
                  />
                  <line
                    x1="0"
                    y1="45"
                    x2="280"
                    y2="45"
                    stroke="#1a2234"
                    strokeDasharray="3 3"
                  />
                  {task.speedHistory.length > 1 && (
                    <>
                      <polygon
                        points={`0,68 ${graphPoints} 280,68`}
                        fill="url(#speedFill)"
                      />
                      <polyline
                        fill="none"
                        stroke="#10b981"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={graphPoints}
                      />
                    </>
                  )}
                </svg>

                <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 tabular-nums">
                  <span>GID: {task.gid}</span>
                  <span>
                    {task.type === 'TORRENT'
                      ? `${task.numSeeders} Seeders • ${task.connections} Peers`
                      : `${task.connections} Parallel Connections`}
                  </span>
                </div>
              </div>

              {/* IDM 16-Segment Chunk Map */}
              <div className="lg:col-span-8 bg-[#090c12] border border-[#1f293d] rounded-xl p-3 flex flex-col justify-between">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-slate-300 font-medium">
                    IDM 16-Segment Piece Map (Parallel Multi-Connection Buffer)
                  </span>
                  <span className="text-[11px] font-mono text-blue-400">
                    Bitfield: 0x{task.bitfield ? task.bitfield.slice(0, 16) : '00000000'}
                  </span>
                </div>

                <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5 my-1.5">
                  {task.chunks.map((chunkPct, idx) => (
                    <div
                      key={idx}
                      className="bg-[#101520] border border-[#1f293d] rounded-lg px-2 py-1.5 flex flex-col gap-1"
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono tabular-nums">
                        <span className="text-slate-500">#{idx + 1}</span>
                        <span
                          className={
                            chunkPct >= 100
                              ? 'text-emerald-400 font-semibold'
                              : chunkPct > 0
                              ? 'text-blue-400'
                              : 'text-slate-600'
                          }
                        >
                          {chunkPct}%
                        </span>
                      </div>
                      <div className="h-1.5 bg-[#090c12] rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${
                            chunkPct >= 100 ? 'bg-emerald-500' : 'bg-blue-500'
                          }`}
                          style={{ width: `${chunkPct}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span>
                    Auto-Subtitle Sync:{' '}
                    <strong className="text-purple-300">{task.subtitleStatus}</strong>
                  </span>
                  <span className="font-mono text-slate-500 truncate max-w-md">
                    {task.savedSubtitles
                      .map((s) => s.filePath.split(/[\\/]/).pop())
                      .join(' • ') || 'Side-by-side UTF-8 .srt files'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Matched Subtitles & Release-Sync Scoring Algorithm */}
          {activeTab === 'subtitles' && (
            <div className="space-y-2.5">
              {/* Subtitle Filter & Saved Side-by-Side Files Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#090c12] p-2.5 rounded-xl border border-[#1f293d] text-xs">
                <div className="flex items-center gap-2 flex-wrap">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="text-slate-300 font-medium">Side-by-Side Files:</span>
                  {task.savedSubtitles.length === 0 ? (
                    <span className="text-slate-500">
                      Pick any release below to save side-by-side UTF-8 .srt
                    </span>
                  ) : (
                    task.savedSubtitles.map((s) => (
                      <span
                        key={s.filePath}
                        className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-300 border border-emerald-500/30 font-mono text-[11px]"
                        title={s.filePath}
                      >
                        {s.filePath.split(/[\\/]/).pop()}
                      </span>
                    ))
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  {(['all', 'fa', 'en'] as const).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => setSubLangFilter(lang)}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-mono uppercase transition ${
                        subLangFilter === lang
                          ? 'bg-purple-600/30 text-purple-200 border border-purple-500/50'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {lang === 'all' ? 'All Langs' : lang === 'fa' ? 'Persian (FA)' : 'English (EN)'}
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() => fetchSubtitlesForTask(task)}
                    className="p-1 rounded-md bg-[#141a28] hover:bg-[#1f293d] text-slate-300 border border-[#1f293d]"
                    title="Re-scan subtitle providers"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {subNotice && (
                <div className="px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs">
                  {subNotice}
                </div>
              )}

              {loadingSubs ? (
                <div className="flex items-center justify-center py-8 gap-2 text-xs text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin text-purple-400" />
                  Scoring subtitle releases against "{task.releaseTitle || task.fileName}"...
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#1f293d] text-[10px] font-bold uppercase text-slate-400">
                        <th className="py-1.5 px-3">Language</th>
                        <th className="py-1.5 px-3">Subtitle Release Name</th>
                        <th className="py-1.5 px-3">Sync Score & Tokens</th>
                        <th className="py-1.5 px-3">Provider</th>
                        <th className="py-1.5 px-3 text-right">Side-by-Side Save</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#161f30]">
                      {visibleCandidates.map((cand) => (
                        <tr key={cand.id} className="hover:bg-[#141c2c]">
                          <td className="py-2 px-3 whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded-md font-mono text-[11px] font-semibold bg-purple-500/15 text-purple-200 border border-purple-500/30 uppercase">
                              {cand.language} • {cand.languageName}
                            </span>
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-200">
                            {cand.releaseName}
                          </td>
                          <td className="py-2 px-3">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`px-2 py-0.5 rounded-md font-mono text-[11px] font-bold tabular-nums ${
                                  cand.isSyncedMatch
                                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                    : 'bg-slate-800 text-slate-300'
                                }`}
                              >
                                {cand.matchScore}%
                              </span>
                              {cand.isSyncedMatch && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                                  <Sparkles className="w-3 h-3" />
                                  Synced Match
                                </span>
                              )}
                              {cand.matchedTokens.map((tok) => (
                                <span
                                  key={tok}
                                  className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-[#090c12] text-slate-400 border border-[#1f293d]"
                                >
                                  {tok}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="py-2 px-3 text-slate-400 font-mono text-[11px]">
                            {cand.provider}
                          </td>
                          <td className="py-2 px-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleManualSubtitleDownload(cand)}
                              disabled={downloadingSubId === cand.id}
                              className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition"
                            >
                              <Download className="w-3 h-3" />
                              Save .{cand.language}.srt
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: Peers List */}
          {activeTab === 'peers' && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#1f293d] text-[10px] font-bold uppercase text-slate-400">
                  <th className="py-1.5 px-3">Peer IP:Port</th>
                  <th className="py-1.5 px-3">Client</th>
                  <th className="py-1.5 px-3">Download Rate</th>
                  <th className="py-1.5 px-3">Upload Rate</th>
                  <th className="py-1.5 px-3">Peer Progress</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#161f30] font-mono tabular-nums">
                {task.peers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-500 font-sans">
                      {task.type === 'HTTP'
                        ? `Direct HTTP multi-connection stream (${task.connections} parallel HTTP range connections).`
                        : 'Discovering peers via DHT, PEX, and UDP Trackers...'}
                    </td>
                  </tr>
                ) : (
                  task.peers.map((p, idx) => (
                    <tr key={idx} className="hover:bg-[#141c2c]">
                      <td className="py-2 px-3 text-slate-200">
                        {p.ip}:{p.port}
                      </td>
                      <td className="py-2 px-3 text-blue-300">{p.client}</td>
                      <td className="py-2 px-3 text-emerald-400">
                        {formatSpeed(p.downloadSpeed)}
                      </td>
                      <td className="py-2 px-3 text-slate-400">
                        {formatSpeed(p.uploadSpeed)}
                      </td>
                      <td className="py-2 px-3 text-slate-300">{p.progress}%</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {/* TAB 4: Trackers List */}
          {activeTab === 'trackers' && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#1f293d] text-[10px] font-bold uppercase text-slate-400">
                  <th className="py-1.5 px-3">Tracker Announce URL</th>
                  <th className="py-1.5 px-3">Status</th>
                  <th className="py-1.5 px-3">Active Seeders</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#161f30] font-mono">
                {task.trackers.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-slate-500 font-sans">
                      No BitTorrent trackers needed for Direct HTTP/HTTPS transfer.
                    </td>
                  </tr>
                ) : (
                  task.trackers.map((tr, idx) => (
                    <tr key={idx} className="hover:bg-[#141c2c]">
                      <td className="py-2 px-3 text-slate-200">{tr.url}</td>
                      <td className="py-2 px-3">
                        <span className="px-2 py-0.5 rounded-md text-[10px] bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 uppercase">
                          {tr.status}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-emerald-400 tabular-nums">
                        {task.numSeeders || tr.seeders}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      )}
    </section>
  );
};
