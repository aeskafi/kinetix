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
  }, [isOpen, imdbId, releaseTitle]);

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
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-3xl bg-[#111621] border border-[#222b3d] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[82vh]">
        <div className="px-5 py-4 border-b border-[#222b3d] flex items-center justify-between bg-[#0d111a]">
          <div className="flex items-center gap-2">
            <Subtitles className="w-4 h-4 text-purple-400" />
            <div>
              <h2 className="text-sm font-bold text-white">
                Release-Sync Subtitle Matcher — {releaseTitle}
              </h2>
              <p className="text-[11px] text-slate-400">
                Tokenizes Release Group, Source (BluRay/WEB-DL), and Resolution (2160p/1080p/720p)
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-[#161c2a]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto flex-1 space-y-3 text-xs">
          {savedPath && (
            <div className="p-2.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Saved UTF-8 side-by-side subtitle to: {savedPath}</span>
            </div>
          )}

          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin text-purple-400" />
              Querying OpenSubtitles v3, Official API & SubDL...
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#222b3d] text-[10px] font-semibold uppercase text-slate-400">
                  <th className="py-2 px-3">Language</th>
                  <th className="py-2 px-3">Candidate Subtitle Release</th>
                  <th className="py-2 px-3">Release-Sync Score</th>
                  <th className="py-2 px-3">Provider</th>
                  <th className="py-2 px-3 text-right">Download</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1a2232]">
                {candidates.map((c) => (
                  <tr key={c.id} className="hover:bg-[#161c2a]/60">
                    <td className="py-2.5 px-3 font-mono uppercase text-purple-200">
                      {c.language} ({c.languageName})
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-200">{c.releaseName}</td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="px-2 py-0.5 rounded font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                          {c.matchScore}%
                        </span>
                        {c.isSyncedMatch && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                            <Sparkles className="w-3 h-3" />
                            Synced Match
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
                    <td className="py-2.5 px-3 font-mono text-slate-400">{c.provider}</td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        onClick={() => handleSavePreviewSub(c)}
                        className="px-2.5 py-1 rounded bg-purple-600 hover:bg-purple-500 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                      >
                        <Download className="w-3 h-3" />
                        Save .{c.language}.srt
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
