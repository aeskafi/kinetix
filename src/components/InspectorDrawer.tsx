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
} from 'lucide-react';
import type {
  DownloadTaskItem,
  SavedSubtitleInfo,
  SubtitleCandidate,
} from '../types/ipc';
import { formatSpeed } from './TopToolbar';

export type InspectorTab = 'segments' | 'subtitles' | 'peers' | 'trackers';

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

  useEffect(() => {
    if (task && activeTab === 'subtitles') {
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

  if (!task) {
    return (
      <div className="h-56 bg-[#111621] border-t border-[#222b3d] flex items-center justify-center text-xs text-slate-500">
        Select a download item above to inspect real-time IDM segments, speed graph, peers, and matched subtitles.
      </div>
    );
  }

  // Build SVG path for real-time speed telemetry
  const maxSpeed = Math.max(...task.speedHistory, 1024 * 1024);
  const graphPoints = task.speedHistory
    .map((s, idx) => {
      const x = (idx / Math.max(1, task.speedHistory.length - 1)) * 280;
      const y = 68 - (s / maxSpeed) * 58;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <section className="h-64 bg-[#111621] border-t border-[#222b3d] flex flex-col shrink-0">
      {/* Inspector Header & Tabs */}
      <div className="h-10 px-4 border-b border-[#222b3d] flex items-center justify-between bg-[#0d121b]">
        <div className="flex items-center gap-1">
          <button
            onClick={() => onTabChange('segments')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition ${
              activeTab === 'segments'
                ? 'bg-blue-600/20 text-blue-300 border border-blue-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            Speed & IDM Segments (16-Split)
          </button>

          <button
            onClick={() => onTabChange('subtitles')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition ${
              activeTab === 'subtitles'
                ? 'bg-purple-600/20 text-purple-200 border border-purple-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Subtitles className="w-3.5 h-3.5 text-purple-400" />
            Matched Subtitles (FA / EN)
            {task.savedSubtitles.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-purple-500/25 text-purple-200">
                {task.savedSubtitles.length} Saved
              </span>
            )}
          </button>

          <button
            onClick={() => onTabChange('peers')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition ${
              activeTab === 'peers'
                ? 'bg-blue-600/20 text-blue-300 border border-blue-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Peers ({task.peers.length})
          </button>

          <button
            onClick={() => onTabChange('trackers')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition ${
              activeTab === 'trackers'
                ? 'bg-blue-600/20 text-blue-300 border border-blue-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            Trackers ({task.trackers.length})
          </button>
        </div>

        {/* File Path Indicator */}
        <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400 truncate max-w-md">
          <span className="truncate" title={task.filePath}>
            Target: {task.filePath}
          </span>
          <button
            onClick={() => window.kinetix.openFolder(task.filePath)}
            className="text-blue-400 hover:text-blue-300 flex items-center gap-1 shrink-0"
          >
            <FolderOpen className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Tab Content Area */}
      <div className="flex-1 overflow-y-auto p-4">
        {/* TAB 1: Real-time Speed Graph & IDM 16-Chunk Progress Grid */}
        {activeTab === 'segments' && (
          <div className="grid grid-cols-12 gap-4 h-full items-center">
            {/* Live Speed Telemetry Chart */}
            <div className="col-span-4 bg-[#0b0e14] border border-[#222b3d] rounded-xl p-3 h-full flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400 font-medium">Real-Time Transfer Graph</span>
                <span className="font-mono text-emerald-400 font-semibold">
                  {formatSpeed(task.downloadSpeed)}
                </span>
              </div>
              <svg viewBox="0 0 280 72" className="w-full h-20 overflow-visible">
                <defs>
                  <linearGradient id="speedFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10b981" stopOpacity="0.35" />
                    <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
                  </linearGradient>
                </defs>
                {task.speedHistory.length > 1 && (
                  <>
                    <polygon
                      points={`0,70 ${graphPoints} 280,70`}
                      fill="url(#speedFill)"
                    />
                    <polyline
                      fill="none"
                      stroke="#10b981"
                      strokeWidth="2"
                      points={graphPoints}
                    />
                  </>
                )}
              </svg>
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                <span>GID: {task.gid}</span>
                <span>Connections: {task.connections}</span>
              </div>
            </div>

            {/* IDM 16-Segment Chunk Map */}
            <div className="col-span-8 bg-[#0b0e14] border border-[#222b3d] rounded-xl p-3 h-full flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300 font-medium">
                  IDM Multi-Connection Chunk Map (16 Parallel Connections • min-split-size=1M)
                </span>
                <span className="text-[11px] font-mono text-blue-400">
                  Bitfield: 0x{task.bitfield}
                </span>
              </div>

              <div className="grid grid-cols-8 gap-2 my-1">
                {task.chunks.map((chunkPct, idx) => (
                  <div
                    key={idx}
                    className="bg-[#111621] border border-[#222b3d] rounded-lg p-1.5 flex flex-col gap-1"
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono">
                      <span className="text-slate-400">Seg #{idx + 1}</span>
                      <span
                        className={
                          chunkPct >= 100 ? 'text-emerald-400' : 'text-blue-400'
                        }
                      >
                        {chunkPct}%
                      </span>
                    </div>
                    <div className="h-1.5 bg-[#0b0e14] rounded-full overflow-hidden">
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

              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>
                  Side-by-Side Subtitles:{' '}
                  <strong className="text-purple-300">{task.subtitleStatus}</strong>
                </span>
                <span className="font-mono text-slate-500">
                  {task.savedSubtitles.map((s) => s.filePath.split(/[\\/]/).pop()).join(' • ') ||
                    'Auto-saving to target folder'}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: Matched Subtitles & Release-Sync Scoring Algorithm */}
        {activeTab === 'subtitles' && (
          <div className="space-y-2.5">
            {/* Already Saved Side-by-Side Files Banner */}
            {task.savedSubtitles.length > 0 && (
              <div className="p-2.5 rounded-lg bg-purple-950/30 border border-purple-500/30 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 flex-wrap">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="text-purple-200 font-medium">
                    Saved Side-by-Side (UTF-8 Verified):
                  </span>
                  {task.savedSubtitles.map((s) => (
                    <span
                      key={s.filePath}
                      className="px-2 py-0.5 rounded bg-[#0b0e14] text-emerald-300 border border-emerald-500/30 font-mono text-[11px]"
                      title={s.filePath}
                    >
                      {s.filePath.split(/[\\/]/).pop()}
                    </span>
                  ))}
                </div>
                <button
                  onClick={() => window.kinetix.openFolder(task.filePath)}
                  className="text-xs text-purple-300 hover:text-white underline font-medium"
                >
                  Verify in Folder
                </button>
              </div>
            )}

            {subNotice && (
              <div className="px-3 py-1.5 rounded bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs">
                {subNotice}
              </div>
            )}

            {loadingSubs ? (
              <div className="flex items-center justify-center py-8 gap-2 text-xs text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin text-purple-400" />
                Scoring subtitle releases against "{task.releaseTitle || task.fileName}"...
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#222b3d] text-[10px] font-semibold uppercase text-slate-400">
                    <th className="py-1.5 px-3">Language</th>
                    <th className="py-1.5 px-3">Subtitle Release Name</th>
                    <th className="py-1.5 px-3">Sync Score & Matched Tokens</th>
                    <th className="py-1.5 px-3">Provider</th>
                    <th className="py-1.5 px-3 text-right">Side-by-Side Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1a2232]">
                  {candidates.map((cand) => (
                    <tr key={cand.id} className="hover:bg-[#161c2a]/60">
                      <td className="py-2 px-3">
                        <span className="px-2 py-0.5 rounded font-mono text-[11px] font-semibold bg-purple-500/15 text-purple-200 border border-purple-500/30 uppercase">
                          {cand.language} • {cand.languageName}
                        </span>
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-200">{cand.releaseName}</td>
                      <td className="py-2 px-3">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded font-mono text-[11px] font-bold ${
                              cand.isSyncedMatch
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {cand.matchScore}%
                          </span>
                          {cand.isSyncedMatch && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                              <Sparkles className="w-3 h-3" />
                              Synced Match
                            </span>
                          )}
                          {cand.matchedTokens.map((tok) => (
                            <span
                              key={tok}
                              className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-[#0b0e14] text-slate-400 border border-[#222b3d]"
                            >
                              {tok}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-slate-400 font-mono text-[11px]">
                        {cand.provider}
                      </td>
                      <td className="py-2 px-3 text-right">
                        <button
                          onClick={() => handleManualSubtitleDownload(cand)}
                          disabled={downloadingSubId === cand.id}
                          className="px-2.5 py-1 rounded bg-purple-600 hover:bg-purple-500 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition"
                        >
                          <Download className="w-3 h-3" />
                          Save .{cand.language}.srt
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* TAB 3: Peers List */}
        {activeTab === 'peers' && (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#222b3d] text-[10px] font-semibold uppercase text-slate-400">
                <th className="py-1.5 px-3">Peer IP:Port</th>
                <th className="py-1.5 px-3">Client</th>
                <th className="py-1.5 px-3">Download Rate</th>
                <th className="py-1.5 px-3">Upload Rate</th>
                <th className="py-1.5 px-3">Peer Progress</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1a2232] font-mono">
              {task.peers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500 font-sans">
                    Direct HTTP multi-connection stream ({task.connections} parallel HTTP range connections active).
                  </td>
                </tr>
              ) : (
                task.peers.map((p, idx) => (
                  <tr key={idx} className="hover:bg-[#161c2a]/50">
                    <td className="py-2 px-3 text-slate-200">
                      {p.ip}:{p.port}
                    </td>
                    <td className="py-2 px-3 text-blue-300">{p.client}</td>
                    <td className="py-2 px-3 text-emerald-400">{formatSpeed(p.downloadSpeed)}</td>
                    <td className="py-2 px-3 text-slate-400">{formatSpeed(p.uploadSpeed)}</td>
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
              <tr className="border-b border-[#222b3d] text-[10px] font-semibold uppercase text-slate-400">
                <th className="py-1.5 px-3">Tracker Announce URL</th>
                <th className="py-1.5 px-3">Status</th>
                <th className="py-1.5 px-3">Seeders</th>
                <th className="py-1.5 px-3">Peers</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1a2232] font-mono">
              {task.trackers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-slate-500 font-sans">
                    No BitTorrent trackers needed for Direct HTTP/HTTPS transfer.
                  </td>
                </tr>
              ) : (
                task.trackers.map((tr, idx) => (
                  <tr key={idx} className="hover:bg-[#161c2a]/50">
                    <td className="py-2 px-3 text-slate-200">{tr.url}</td>
                    <td className="py-2 px-3">
                      <span className="px-2 py-0.5 rounded text-[10px] bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 uppercase">
                        {tr.status}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-emerald-400">{tr.seeders}</td>
                    <td className="py-2 px-3 text-slate-300">{tr.peers}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
};
