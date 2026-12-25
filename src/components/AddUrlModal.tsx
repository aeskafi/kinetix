import React, { useState } from 'react';
import {
  X,
  Link2,
  Search,
  Download,
  Zap,
  CheckCircle2,
  Subtitles,
  Loader2,
  ListPlus,
} from 'lucide-react';
import type {
  AddDownloadPayload,
  AppSettings,
  DirectProbeResult,
} from '../types/ipc';

interface AddUrlModalProps {
  isOpen: boolean;
  settings: AppSettings;
  onClose: () => void;
  onAdd: (payload: AddDownloadPayload) => Promise<void>;
}

export const AddUrlModal: React.FC<AddUrlModalProps> = ({
  isOpen,
  settings,
  onClose,
  onAdd,
}) => {
  const [batchMode, setBatchMode] = useState(false);
  const [urlOrMagnet, setUrlOrMagnet] = useState('');
  const [batchLinks, setBatchLinks] = useState('');
  const [probing, setProbing] = useState(false);
  const [probeResult, setProbeResult] = useState<DirectProbeResult | null>(null);
  const [customFilename, setCustomFilename] = useState('');
  const [imdbId, setImdbId] = useState('');
  const [autoSubs, setAutoSubs] = useState(settings.autoDownloadSubtitles);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleProbe = async () => {
    if (!urlOrMagnet.trim()) return;
    setProbing(true);
    setError(null);
    try {
      const res = await window.kinetix.probeDirectUrl(urlOrMagnet.trim());
      setProbeResult(res);
      setCustomFilename(res.filename);
    } catch (err: any) {
      setError(err?.message || 'Could not probe URL');
    } finally {
      setProbing(false);
    }
  };

  const handleSubmit = async (useDebrid = false) => {
    setSubmitting(true);
    setError(null);
    try {
      if (batchMode) {
        const lines = batchLinks
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        if (lines.length === 0) return;

        for (const link of lines) {
          let targetUrl = link;
          let targetFilename: string | undefined;
          let sizeHint: number | undefined;

          if (useDebrid && settings.realDebridApiKey) {
            const resolved = await window.kinetix.resolveRealDebrid(targetUrl);
            targetUrl = resolved.directUrl;
            targetFilename = resolved.filename;
            sizeHint = resolved.sizeBytes;
          }

          await onAdd({
            urlOrMagnet: targetUrl,
            fileName: targetFilename,
            targetDir: settings.downloadDir,
            imdbId: imdbId.trim() || undefined,
            autoSubtitles: autoSubs,
            subtitleLanguages: settings.preferredSubtitleLanguages,
            totalSizeHint: sizeHint,
          });
        }
        onClose();
        return;
      }

      if (!urlOrMagnet.trim()) return;
      let targetUrl = urlOrMagnet.trim();
      let targetFilename = customFilename.trim() || probeResult?.filename;
      let sizeHint = probeResult?.sizeBytes;

      if (useDebrid) {
        const resolved = await window.kinetix.resolveRealDebrid(targetUrl);
        targetUrl = resolved.directUrl;
        targetFilename = resolved.filename;
        sizeHint = resolved.sizeBytes;
      }

      await onAdd({
        urlOrMagnet: targetUrl,
        fileName: targetFilename,
        targetDir: settings.downloadDir,
        imdbId: imdbId.trim() || undefined,
        releaseTitle: targetFilename,
        autoSubtitles: autoSubs,
        subtitleLanguages: settings.preferredSubtitleLanguages,
        totalSizeHint: sizeHint,
      });
      onClose();
    } catch (err: any) {
      const rawMsg = String(err?.message || 'Failed to add download');
      setError(rawMsg.replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/i, ''));
    } finally {
      setSubmitting(false);
    }
  };

  const hasValidInput = batchMode
    ? batchLinks.trim().length > 0
    : urlOrMagnet.trim().length > 0;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-xl bg-[#111621] border border-[#222b3d] rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#222b3d] flex items-center justify-between bg-[#0d111a]">
          <div className="flex items-center gap-2">
            <Link2 className="w-4 h-4 text-blue-400" />
            <h2 className="text-sm font-bold text-white">
              Add Direct HTTP/HTTPS URL, Magnet URI, or Batch Queue
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center bg-[#090c12] p-0.5 rounded-lg border border-[#222b3d] text-[11px]">
              <button
                type="button"
                onClick={() => setBatchMode(false)}
                className={`px-2.5 py-1 rounded-md font-medium transition ${
                  !batchMode
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Single URL
              </button>
              <button
                type="button"
                onClick={() => setBatchMode(true)}
                className={`px-2.5 py-1 rounded-md font-medium flex items-center gap-1 transition ${
                  batchMode
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <ListPlus className="w-3 h-3" />
                Batch Links
              </button>
            </div>
            <button
              onClick={onClose}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-[#161c2a]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {!batchMode ? (
            <>
              {/* Single URL / Magnet Input */}
              <div>
                <label className="block text-slate-300 font-medium mb-1.5">
                  Source URL or Magnet Link
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={urlOrMagnet}
                    onChange={(e) => setUrlOrMagnet(e.target.value)}
                    placeholder="https://example.com/Paytakht_S05E01.mp4 or magnet:?xt=urn:btih:..."
                    className="flex-1 px-3 py-2 bg-[#0b0e14] border border-[#222b3d] focus:border-blue-500 rounded-lg text-slate-100 font-mono text-xs outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleProbe}
                    disabled={probing || !urlOrMagnet.trim()}
                    className="px-3 py-2 bg-[#161c2a] hover:bg-[#1f293d] disabled:opacity-40 text-blue-300 border border-[#222b3d] rounded-lg font-medium flex items-center gap-1.5 transition"
                  >
                    {probing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Search className="w-3.5 h-3.5" />
                    )}
                    HEAD Probe
                  </button>
                </div>
              </div>

              {/* HTTP HEAD Probe Telemetry Result */}
              {probeResult && (
                <div className="p-3 rounded-xl bg-[#0b0e14] border border-[#222b3d] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-emerald-400 font-semibold flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Link Probed Successfully
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-blue-500/15 text-blue-300 border border-blue-500/30">
                      {probeResult.acceptRanges
                        ? 'Accept-Ranges: bytes (16x Multi-Segment Ready)'
                        : 'Single Stream'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] font-mono text-slate-400 pt-1">
                    <div>Detected Size: {probeResult.sizeFormatted}</div>
                    <div>Content-Type: {probeResult.contentType}</div>
                  </div>
                </div>
              )}

              {/* Custom Filename & IMDb ID for Auto-Subtitle Sync */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">
                    Save Filename (Release Title)
                  </label>
                  <input
                    type="text"
                    value={customFilename}
                    onChange={(e) => setCustomFilename(e.target.value)}
                    placeholder="Movie.2024.1080p.BluRay.x264-YIFY.mkv"
                    className="w-full px-3 py-2 bg-[#0b0e14] border border-[#222b3d] rounded-lg text-slate-100 font-mono text-xs outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">
                    IMDb ID (Optional for Subtitles)
                  </label>
                  <input
                    type="text"
                    value={imdbId}
                    onChange={(e) => setImdbId(e.target.value)}
                    placeholder="e.g. tt1832382"
                    className="w-full px-3 py-2 bg-[#0b0e14] border border-[#222b3d] rounded-lg text-slate-100 font-mono text-xs outline-none"
                  />
                </div>
              </div>
            </>
          ) : (
            /* Batch Multi-Link Queue Input */
            <div>
              <label className="block text-slate-300 font-medium mb-1.5">
                Paste Multiple Direct HTTP / Magnet Links (One per line)
              </label>
              <textarea
                rows={5}
                value={batchLinks}
                onChange={(e) => setBatchLinks(e.target.value)}
                placeholder={
                  'https://archive.org/download/paytakht-s05/Paytakht_S05E01.mp4\nhttps://archive.org/download/paytakht-s05/Paytakht_S05E02.mp4\nmagnet:?xt=urn:btih:...'
                }
                className="w-full p-3 bg-[#0b0e14] border border-[#222b3d] focus:border-blue-500 rounded-lg text-slate-100 font-mono text-xs outline-none resize-none"
              />
            </div>
          )}

          {/* Auto-Subtitle Side-by-Side Toggle */}
          <div className="p-3 rounded-xl bg-purple-950/20 border border-purple-500/30 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Subtitles className="w-4 h-4 text-purple-400" />
              <div>
                <div className="text-slate-200 font-semibold">
                  Auto-Download & Sync Side-by-Side Subtitles (
                  {settings.preferredSubtitleLanguages.map((l) => l.toUpperCase()).join(' + ')})
                </div>
                <div className="text-[11px] text-slate-400">
                  Matches release group/resolution & saves UTF-8 .srt next to video file
                </div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={autoSubs}
              onChange={(e) => setAutoSubs(e.target.checked)}
              className="w-4 h-4 rounded border-slate-600 text-purple-600 focus:ring-0"
            />
          </div>

          {error && (
            <div className="p-2.5 rounded-lg bg-red-950/50 border border-red-500/40 text-red-300 text-xs">
              {error}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 bg-[#0d111a] border-t border-[#222b3d] flex items-center justify-end gap-2.5">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-[#161c2a] hover:bg-[#1f293d] text-xs font-medium text-slate-300"
          >
            Cancel
          </button>

          {settings.realDebridApiKey && (
            <button
              onClick={() => handleSubmit(true)}
              disabled={submitting || !hasValidInput}
              className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-xs font-semibold text-white flex items-center gap-1.5"
            >
              <Zap className="w-3.5 h-3.5" />
              Unrestrict via Real-Debrid
            </button>
          )}

          <button
            onClick={() => handleSubmit(false)}
            disabled={submitting || !hasValidInput}
            className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-xs font-semibold text-white flex items-center gap-1.5 shadow-sm"
          >
            <Download className="w-3.5 h-3.5" />
            {batchMode ? 'Queue Batch Downloads' : 'Start Aria2c Download'}
          </button>
        </div>
      </div>
    </div>
  );
};
