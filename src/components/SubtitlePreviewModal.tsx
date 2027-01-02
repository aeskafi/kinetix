import React, { useEffect, useState } from 'react';
import { X, Subtitles, Sparkles, Loader2, CheckCircle2, Download } from 'lucide-react';
import type { SubtitleCandidate } from '../types/ipc';

interface SubtitlePreviewModalProps {
  isOpen: boolean;
  imdbId: string;
  releaseTitle: string;
  downloadDir: string;
  onClose: () => void;
}

export const SubtitlePreviewModal: React.FC<SubtitlePreviewModalProps> = ({
  isOpen,
  imdbId,
  releaseTitle,
  downloadDir,
  onClose,
}) => {
  const [candidates, setCandidates] = useState<SubtitleCandidate[]>([]);
  const [loading, setLoading] = useState(false);
  const [savedPath, setSavedPath] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setLoading(true);
    setSavedPath(null);
    window.kinetix
      .searchSubtitles({
        imdbId,
        releaseTitle,
        languages: ['fa', 'en'],
      })
      .then(setCandidates)
      .finally(() => setLoading(false));

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, imdbId, releaseTitle, onClose]);

  if (!isOpen) return null;

  const handleSavePreviewSub = async (cand: SubtitleCandidate) => {
    const videoFilePath = `${downloadDir}/${releaseTitle}.mkv`;
    const saved = await window.kinetix.downloadSubtitle({
      candidate: cand,
      videoFilePath,
    });
    setSavedPath(saved.filePath);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 kinetix-backdrop-enter"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl bg-[#111621] border-t sm:border border-[#222b3d] rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[86vh] kinetix-sheet-enter pb-[env(safe-area-inset-bottom)]"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#1f293d] flex items-center justify-between gap-3 bg-[#0d111a] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-500 to-indigo-600 border border-purple-400/25 flex items-center justify-center shadow-md shadow-purple-950/40 shrink-0">
              <Subtitles className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold text-white truncate">
                Release-Sync Subtitle Matcher
              </h2>
              <p className="text-[11px] text-slate-400 truncate font-mono">
                {releaseTitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Subtitle Matcher"
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-[#1a2234] transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto overflow-x-auto flex-1 space-y-3 text-xs">
          {savedPath && (
            <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="break-all">Saved UTF-8 side-by-side subtitle to: {savedPath}</span>
            </div>
          )}

          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2.5 text-slate-400">
              <Loader2 className="w-5 h-5 animate-spin text-purple-400" />
              <span>Querying OpenSubtitles v3, Official API &amp; SubDL...</span>
            </div>
          ) : candidates.length === 0 ? (
            <div className="py-12 text-center text-slate-400 space-y-1">
              <div className="font-semibold text-slate-300">No subtitle matches found</div>
              <div className="text-[11px]">
                Try adding an OpenSubtitles or SubDL API key in Settings for broader coverage.
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[600px]">
                <thead>
                  <tr className="border-b border-[#1f293d] text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    <th className="py-2.5 px-3">Language</th>
                    <th className="py-2.5 px-3">Candidate Subtitle Release</th>
                    <th className="py-2.5 px-3">Match Score</th>
                    <th className="py-2.5 px-3">Provider</th>
                    <th className="py-2.5 px-3 text-right">Download</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1a2232]">
                  {candidates.map((c) => (
                    <tr key={c.id} className="hover:bg-[#161c2a]/70 transition">
                      <td className="py-2.5 px-3 font-mono uppercase text-purple-200 whitespace-nowrap">
                        {c.language} ({c.languageName})
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-200">{c.releaseName}</td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-2 py-0.5 rounded-md font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                            {c.matchScore}%
                          </span>
                          {c.isSyncedMatch && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                              <Sparkles className="w-3 h-3" />
                              Synced
                            </span>
                          )}
                          {c.matchedTokens.map((t) => (
                            <span
                              key={t}
                              className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-[#0b0e14] text-slate-400 border border-[#222b3d]"
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-400 whitespace-nowrap">{c.provider}</td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => void handleSavePreviewSub(c)}
                          className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 shadow-sm transition"
                        >
                          <Download className="w-3 h-3" />
                          <span>Save .{c.language}.srt</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
