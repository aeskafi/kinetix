import React, { useEffect, useRef, useState } from 'react';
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
  ClipboardPaste,
  FolderDown,
  AlertCircle,
  Check,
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
  const [pasted, setPasted] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setAutoSubs(settings.autoDownloadSubtitles);
    setError(null);
    const timer = setTimeout(() => {
      if (!batchMode) inputRef.current?.focus();
    }, 60);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, batchMode, settings.autoDownloadSubtitles, onClose]);

  if (!isOpen) return null;

  const batchCount = batchLinks
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean).length;

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) return;
      if (batchMode) {
        setBatchLinks((prev) => (prev.trim() ? `${prev.trim()}\n${text.trim()}` : text.trim()));
      } else {
        setUrlOrMagnet(text.trim());
        setProbeResult(null);
      }
      setError(null);
      setPasted(true);
      setTimeout(() => setPasted(false), 1400);
    } catch {
      setError('Clipboard access denied — paste manually with Ctrl+V.');
    }
  };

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

  const hasValidInput = batchMode ? batchCount > 0 : urlOrMagnet.trim().length > 0;
  const isMagnet = !batchMode && urlOrMagnet.trim().startsWith('magnet:');

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 kinetix-backdrop-enter"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl bg-[#111621] border-t sm:border border-[#222b3d] rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] kinetix-sheet-enter pb-[env(safe-area-inset-bottom)]"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#1f293d] flex items-center justify-between gap-3 bg-[#0d111a] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 border border-emerald-400/25 flex items-center justify-center shadow-md shadow-emerald-950/40 shrink-0">
              <Link2 className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold text-white leading-tight">
                Add Download
              </h2>
              <p className="text-[11px] text-slate-400 truncate mt-0.5">
                Direct HTTP/HTTPS, Magnet URI, .torrent, or Batch Queue
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Add Download dialog"
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-[#1a2234] transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (hasValidInput && !submitting) void handleSubmit(false);
          }}
          className="flex-1 overflow-y-auto p-5 space-y-4 text-xs"
        >
          {/* Clean Segmented Mode Switcher */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#090c12] border border-[#1f293d]">
            <button
              type="button"
              onClick={() => {
                setBatchMode(false);
                setError(null);
              }}
              className={`py-2 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition ${
                !batchMode
                  ? 'bg-[#1a2335] text-white border border-[#2a3854] shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Single URL / Magnet</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setBatchMode(true);
                setError(null);
              }}
              className={`py-2 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition ${
                batchMode
                  ? 'bg-[#1a2335] text-white border border-[#2a3854] shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <ListPlus className="w-3.5 h-3.5" />
              <span>Batch Links</span>
              {batchCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-emerald-500/20 text-emerald-300 border border-emerald-500/35">
                  {batchCount}
                </span>
              )}
            </button>
          </div>

          {!batchMode ? (
            <>
              {/* Single URL / Magnet Input */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-slate-300 font-semibold">
                    Source URL or Magnet Link
                  </label>
                  <button
                    type="button"
                    onClick={() => void handlePaste()}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10 transition"
                  >
                    {pasted ? (
                      <>
                        <Check className="w-3 h-3" />
                        <span>Pasted</span>
                      </>
                    ) : (
                      <>
                        <ClipboardPaste className="w-3 h-3" />
                        <span>Paste</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <input
                      ref={inputRef}
                      type="text"
                      value={urlOrMagnet}
                      onChange={(e) => {
                        setUrlOrMagnet(e.target.value);
                        if (probeResult) setProbeResult(null);
                      }}
                      placeholder="https://example.com/movie.mp4 or magnet:?xt=urn:btih:..."
                      className="w-full px-3.5 py-2.5 bg-[#090c12] border border-[#1f293d] focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 rounded-xl text-slate-100 placeholder-slate-500 font-mono text-xs outline-none transition"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleProbe()}
                    disabled={probing || !urlOrMagnet.trim()}
                    className="px-3.5 py-2.5 bg-[#141a28] hover:bg-[#1c2538] disabled:opacity-40 text-blue-300 border border-[#1f293d] rounded-xl font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition"
                    title="Inspect size, content-type & multi-connection resume support"
                  >
                    {probing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Search className="w-3.5 h-3.5" />
                    )}
                    <span>{probing ? 'Probing...' : isMagnet ? 'Inspect' : 'Probe URL'}</span>
                  </button>
                </div>
              </div>

              {/* HTTP HEAD Probe Telemetry Result */}
              {probeResult && (
                <div className="p-3.5 rounded-xl bg-emerald-950/20 border border-emerald-500/30 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-emerald-400 font-semibold inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Link Verified & Ready</span>
                    </span>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-mono bg-blue-500/15 text-blue-300 border border-blue-500/30">
                      {probeResult.acceptRanges
                        ? '16x Multi-Segment Resumable'
                        : 'Single Stream'}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] font-mono text-slate-300">
                    <div className="truncate">
                      <span className="text-slate-500">Size:</span> {probeResult.sizeFormatted}
                    </div>
                    <div className="truncate">
                      <span className="text-slate-500">Type:</span> {probeResult.contentType}
                    </div>
                  </div>
                </div>
              )}

              {/* Custom Filename & IMDb ID */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-slate-300 font-medium">
                    Save Filename <span className="text-slate-500 font-normal">(optional)</span>
                  </label>
                  <input
                    type="text"
                    value={customFilename}
                    onChange={(e) => setCustomFilename(e.target.value)}
                    placeholder="Movie.2026.1080p.WEB-DL.mkv"
                    className="w-full px-3 py-2 bg-[#090c12] border border-[#1f293d] focus:border-blue-500 rounded-xl text-slate-100 placeholder-slate-500 font-mono text-xs outline-none transition"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-slate-300 font-medium">
                    IMDb ID <span className="text-slate-500 font-normal">(for subtitles)</span>
                  </label>
                  <input
                    type="text"
                    value={imdbId}
                    onChange={(e) => setImdbId(e.target.value)}
                    placeholder="e.g. tt1832382"
                    className="w-full px-3 py-2 bg-[#090c12] border border-[#1f293d] focus:border-blue-500 rounded-xl text-slate-100 placeholder-slate-500 font-mono text-xs outline-none transition"
                  />
                </div>
              </div>
            </>
          ) : (
            /* Batch Multi-Link Queue Input */
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-slate-300 font-semibold">
                  Links <span className="text-slate-500 font-normal">(one HTTP or Magnet per line)</span>
                </label>
                <button
                  type="button"
                  onClick={() => void handlePaste()}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10 transition"
                >
                  {pasted ? (
                    <>
                      <Check className="w-3 h-3" />
                      <span>Pasted</span>
                    </>
                  ) : (
                    <>
                      <ClipboardPaste className="w-3 h-3" />
                      <span>Append Clipboard</span>
                    </>
                  )}
                </button>
              </div>
              <textarea
                rows={5}
                value={batchLinks}
                onChange={(e) => setBatchLinks(e.target.value)}
                placeholder={
                  'https://archive.org/download/example/episode-01.mp4\nhttps://archive.org/download/example/episode-02.mp4\nmagnet:?xt=urn:btih:...'
                }
                className="w-full p-3.5 bg-[#090c12] border border-[#1f293d] focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 rounded-xl text-slate-100 placeholder-slate-500 font-mono text-xs outline-none resize-none transition"
              />
            </div>
          )}

          {/* Auto-Subtitle Switch */}
          <div
            onClick={() => setAutoSubs((v) => !v)}
            className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 cursor-pointer transition ${
              autoSubs
                ? 'bg-purple-950/25 border-purple-500/40'
                : 'bg-[#090c12] border-[#1f293d] hover:border-[#2a3854]'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition ${
                  autoSubs ? 'bg-purple-500/20 text-purple-300' : 'bg-[#141a28] text-slate-400'
                }`}
              >
                <Subtitles className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-slate-200 font-semibold truncate">
                  Auto-Download Subtitles (
                  {settings.preferredSubtitleLanguages.map((l) => l.toUpperCase()).join(' + ')})
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  Syncs UTF-8 .srt next to video file automatically
                </div>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={autoSubs}
              onClick={(e) => {
                e.stopPropagation();
                setAutoSubs((v) => !v);
              }}
              className={`relative w-10 h-[22px] rounded-full shrink-0 transition ${
                autoSubs ? 'bg-purple-600' : 'bg-slate-700'
              }`}
            >
              <span
                className={`absolute top-[3px] left-[3px] w-4 h-4 rounded-full bg-white shadow-sm transition-transform ${
                  autoSubs ? 'translate-x-[18px]' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-950/40 border border-red-500/40 text-red-300 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
              <span className="leading-relaxed">{error}</span>
            </div>
          )}

          {/* Save Destination Hint */}
          <div className="flex items-center gap-2 px-1 text-[11px] text-slate-400 min-w-0">
            <FolderDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span className="shrink-0">Save to:</span>
            <span className="font-mono text-slate-300 truncate">{settings.downloadDir}</span>
          </div>
        </form>

        {/* Sticky Footer Actions */}
        <div className="px-5 py-3.5 bg-[#0d111a] border-t border-[#1f293d] flex flex-wrap items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[#141a28] hover:bg-[#1c2538] border border-[#1f293d] text-xs font-medium text-slate-300 hover:text-white transition"
          >
            Cancel
          </button>

          {settings.realDebridApiKey && (
            <button
              type="button"
              onClick={() => void handleSubmit(true)}
              disabled={submitting || !hasValidInput}
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap shadow-sm transition"
            >
              {submitting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Zap className="w-3.5 h-3.5" />
              )}
              <span>Real-Debrid</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleSubmit(false)}
            disabled={submitting || !hasValidInput}
            className="px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 border border-emerald-400/25 disabled:opacity-40 text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap shadow-sm shadow-emerald-950/40 active:scale-[0.98] transition"
          >
            {submitting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>
              {submitting
                ? 'Adding...'
                : batchMode
                ? `Queue ${batchCount > 0 ? `${batchCount} ` : ''}Downloads`
                : 'Start Download'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
