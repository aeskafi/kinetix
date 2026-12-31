import React, { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  X,
  Play,
  Film,
  Star,
  Clock,
  Users,
  Clapperboard,
  ExternalLink,
  Download,
  Zap,
  Loader2,
  Scale,
  Tv,
  Sparkles,
  Volume2,
  MonitorPlay,
  Copy,
  Check,
} from 'lucide-react';
import type {
  AnimeExternalPlayer,
  AnimeToolInfo,
  MediaPreviewInfo,
  MediaRelease,
  MediaSearchItem,
} from '../types/ipc';

interface MediaPreviewModalProps {
  item: MediaSearchItem | null;
  initialStreamRelease?: MediaRelease | null;
  onClose: () => void;
  onSelectReleaseDownload: (
    item: MediaSearchItem,
    release: MediaRelease,
    autoSubs: boolean,
    useDebrid?: boolean
  ) => Promise<void>;
  autoSubDefault: boolean;
  hasRealDebrid: boolean;
  onNotify?: (title: string, subtitle?: string, type?: 'success' | 'error') => void;
}

function containsRtlScript(text?: string): boolean {
  if (!text) return false;
  return /[\u0600-\u06FF\u0750-\u077F]/.test(text);
}

export const MediaPreviewModal: React.FC<MediaPreviewModalProps> = ({
  item,
  initialStreamRelease,
  onClose,
  onSelectReleaseDownload,
  autoSubDefault,
  hasRealDebrid,
  onNotify,
}) => {
  const [preview, setPreview] = useState<MediaPreviewInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeTrailerIdx, setActiveTrailerIdx] = useState(0);
  const [quickReleases, setQuickReleases] = useState<MediaRelease[]>([]);
  const [loadingReleases, setLoadingReleases] = useState(false);
  const [busyRelId, setBusyRelId] = useState<string | null>(null);
  const [tools, setTools] = useState<AnimeToolInfo | null>(null);
  const [activeStream, setActiveStream] = useState<{
    url: string;
    title: string;
    source: 'direct' | 'debrid' | 'p2p';
    streamId?: string;
  } | null>(null);
  const [p2pStatus, setP2pStatus] = useState<{
    streamId: string;
    url: string;
    title: string;
    fileName: string;
    state: 'metadata' | 'buffering' | 'ready' | 'error';
    progress: number;
    downloadSpeed: number;
    numSeeders: number;
    error?: string;
  } | null>(null);
  const activeP2pIdRef = useRef<string | null>(null);
  const p2pPollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [resolvingStreamId, setResolvingStreamId] = useState<string | null>(null);
  const [launchingPlayer, setLaunchingPlayer] = useState<string | null>(null);
  const [copiedStream, setCopiedStream] = useState(false);
  const [selectedSeason, setSelectedSeason] = useState(1);
  const [selectedEpisode, setSelectedEpisode] = useState(1);
  const [loadingEpisode, setLoadingEpisode] = useState(false);
  const streamVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const videoEl = streamVideoRef.current;
    if (!videoEl || !activeStream) return;

    const isHls = /\.m3u8(\?|$)/i.test(activeStream.url);
    let hls: Hls | null = null;
    if (isHls && Hls.isSupported()) {
      hls = new Hls({ enableWorker: true, lowLatencyMode: false });
      hls.loadSource(activeStream.url);
      hls.attachMedia(videoEl);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        videoEl.muted = false;
        if (videoEl.volume === 0) videoEl.volume = 1;
        void videoEl.play().catch(() => {});
      });
    } else {
      videoEl.src = activeStream.url;
      videoEl.muted = false;
      if (videoEl.volume === 0) videoEl.volume = 1;
      void videoEl.play().catch(() => {});
    }

    return () => {
      if (hls) {
        hls.destroy();
      }
    };
  }, [activeStream]);

  const handleLoadEpisode = async (season: number, episode: number) => {
    if (!item || !item.imdbId.startsWith('tt')) return;
    setLoadingEpisode(true);
    try {
      const rels = await window.kinetix.fetchEpisodeReleases(item.imdbId, season, episode);
      setQuickReleases(rels);
      if (rels.length === 0) {
        onNotify?.(
          `No releases found for S${String(season).padStart(2, '0')}E${String(episode).padStart(2, '0')}`,
          'Try another episode number or close preview to search indexers.',
          'error'
        );
      }
    } catch (err) {
      onNotify?.(
        'Could not load episode releases',
        err instanceof Error ? err.message : 'Network error',
        'error'
      );
    } finally {
      setLoadingEpisode(false);
    }
  };

  const preferredPlayer: AnimeExternalPlayer | null = tools?.mpv
    ? 'mpv'
    : tools?.vlc
    ? 'vlc'
    : tools?.ffplay
    ? 'ffplay'
    : null;

  useEffect(() => {
    void window.kinetix.anime.detectTools().then(setTools);
  }, []);

  const stopActiveP2p = async () => {
    if (p2pPollRef.current) {
      clearInterval(p2pPollRef.current);
      p2pPollRef.current = null;
    }
    const id = activeP2pIdRef.current;
    activeP2pIdRef.current = null;
    setP2pStatus(null);
    if (id) {
      try {
        await window.kinetix.stopTorrentStream(id);
      } catch {
        // ignore
      }
    }
  };

  useEffect(() => {
    return () => {
      void stopActiveP2p();
    };
  }, []);

  const handleStreamRelease = async (rel: MediaRelease, openExternalPlayer?: AnimeExternalPlayer) => {
    if (!item) return;
    await stopActiveP2p();

    if (rel.directUrl) {
      const streamTitle = `${item.title} — ${rel.quality}`;
      if (openExternalPlayer) {
        void handlePlayExternal(rel.directUrl, streamTitle, openExternalPlayer);
      } else {
        setActiveStream({
          url: rel.directUrl,
          title: streamTitle,
          source: 'direct',
        });
      }
      return;
    }
    if (hasRealDebrid && (rel.magnetUri || rel.torrentUrl)) {
      setResolvingStreamId(rel.id);
      try {
        const target = rel.magnetUri || rel.torrentUrl!;
        const resolved = await window.kinetix.resolveRealDebrid(target);
        const streamTitle = `${item.title} — ${resolved.filename || rel.quality}`;
        onNotify?.('Stream Ready (Real-Debrid)', resolved.filename || rel.title);
        if (openExternalPlayer) {
          void handlePlayExternal(resolved.directUrl, streamTitle, openExternalPlayer);
        } else {
          setActiveStream({
            url: resolved.directUrl,
            title: streamTitle,
            source: 'debrid',
          });
        }
      } catch (err) {
        onNotify?.(
          'Could Not Resolve Stream',
          err instanceof Error ? err.message : 'Real-Debrid failed to unlock this magnet.',
          'error'
        );
      } finally {
        setResolvingStreamId(null);
      }
      return;
    }
    if (rel.magnetUri || rel.torrentUrl) {
      setResolvingStreamId(rel.id);
      try {
        const target = rel.magnetUri || rel.torrentUrl!;
        const streamTitle = `${item.title} — ${rel.quality}`;
        const started = await window.kinetix.startTorrentStream(target, streamTitle);
        activeP2pIdRef.current = started.streamId;
        setP2pStatus({
          streamId: started.streamId,
          url: started.url,
          title: streamTitle,
          fileName: 'Fetching torrent metadata...',
          state: 'metadata',
          progress: 0,
          downloadSpeed: 0,
          numSeeders: 0,
        });

        let launched = false;
        p2pPollRef.current = setInterval(() => {
          void window.kinetix.getTorrentStreamStatus(started.streamId).then((st) => {
            if (activeP2pIdRef.current !== started.streamId) return;
            setP2pStatus({
              streamId: st.streamId,
              url: st.url,
              title: streamTitle,
              fileName: st.fileName || streamTitle,
              state: st.state,
              progress: st.progress,
              downloadSpeed: st.downloadSpeed,
              numSeeders: st.numSeeders,
              error: st.error,
            });
            if (st.ready && !launched) {
              launched = true;
              if (openExternalPlayer) {
                // Do NOT mount the in-app <video> element behind an external player
                // (avoids dual competing HTTP streams and background Chromium decode lag)
                void handlePlayExternal(st.url, streamTitle, openExternalPlayer);
              } else {
                setActiveStream({
                  url: st.url,
                  title: `${item.title} — ${st.fileName || rel.quality}`,
                  source: 'p2p',
                  streamId: st.streamId,
                });
              }
            }
            if (st.state === 'error' && p2pPollRef.current) {
              clearInterval(p2pPollRef.current);
              p2pPollRef.current = null;
            }
          });
        }, 1000);
      } catch (err) {
        onNotify?.(
          'Could Not Start P2P Stream',
          err instanceof Error ? err.message : 'Failed to start local torrent stream.',
          'error'
        );
      } finally {
        setResolvingStreamId(null);
      }
    }
  };

  const handlePlayExternal = async (
    url: string,
    title: string,
    player: AnimeExternalPlayer
  ) => {
    setLaunchingPlayer(`${player}-${url}`);
    try {
      const res = await window.kinetix.anime.playExternal({
        url,
        title,
        player,
      });
      onNotify?.(
        res.ok ? `Opened in ${player.toUpperCase()}` : `Could not open ${player}`,
        res.message,
        res.ok ? 'success' : 'error'
      );
    } finally {
      setLaunchingPlayer(null);
    }
  };

  useEffect(() => {
    if (!item) {
      setPreview(null);
      setQuickReleases([]);
      setActiveStream(null);
      void stopActiveP2p();
      return;
    }

    let cancelled = false;
    setLoading(true);
    setActiveTrailerIdx(0);
    setActiveStream(null);
    setSelectedSeason(1);
    setSelectedEpisode(1);
    setQuickReleases(item.releases || []);

    if (initialStreamRelease) {
      void handleStreamRelease(initialStreamRelease);
    } else {
      void stopActiveP2p();
    }

    void window.kinetix
      .getMediaPreview(item)
      .then((info) => {
        if (!cancelled) {
          setPreview(info);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    if (item.releases.length === 0 && item.imdbId && item.imdbId !== 'direct') {
      setLoadingReleases(true);
      void window.kinetix
        .fetchMediaReleases(item.imdbId, item.type, item.title)
        .then((rels) => {
          if (!cancelled && rels.length > 0) {
            setQuickReleases(rels);
          }
        })
        .finally(() => {
          if (!cancelled) setLoadingReleases(false);
        });
    }

    return () => {
      cancelled = true;
    };
  }, [item]);

  if (!item) return null;

  const trailers = preview?.trailers || [];
  const activeTrailer = trailers[activeTrailerIdx];

  const handleOpenYoutubeSearch = () => {
    const q = encodeURIComponent(`${item.title} ${item.year} official trailer`);
    void window.kinetix.openExternal(
      `https://www.youtube.com/results?search_query=${q}`
    );
  };

  const handleOpenActiveYoutube = () => {
    if (activeTrailer?.youtubeId) {
      void window.kinetix.openExternal(
        `https://www.youtube.com/watch?v=${activeTrailer.youtubeId}`
      );
    } else {
      handleOpenYoutubeSearch();
    }
  };

  const handleOpenImdb = () => {
    if (item.imdbId.startsWith('tt')) {
      void window.kinetix.openExternal(`https://www.imdb.com/title/${item.imdbId}/`);
    }
  };

  const handleDownloadQuick = async (rel: MediaRelease, useDebrid = false) => {
    setBusyRelId(rel.id);
    try {
      await onSelectReleaseDownload(item, rel, autoSubDefault, useDebrid);
    } finally {
      setBusyRelId(null);
    }
  };

  const isNativeRtl = containsRtlScript(preview?.nativeTitle || item.nativeTitle);
  const topReleases = quickReleases.slice(0, 12);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl bg-[#0f1420] border border-[#24314a] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* Top Modal Header */}
        <div className="px-5 py-3.5 border-b border-[#1f293d] bg-[#0b1019] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center shrink-0">
              <Play className="w-3.5 h-3.5 text-white fill-white ml-0.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-display text-sm sm:text-base font-bold text-white truncate">
                  {preview?.title || item.title}
                </h2>
                {(preview?.nativeTitle || item.nativeTitle) && (
                  <span
                    dir={isNativeRtl ? 'rtl' : 'auto'}
                    className={`px-2 py-0.5 rounded-md text-xs font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 ${
                      isNativeRtl ? 'font-persian' : ''
                    }`}
                  >
                    {preview?.nativeTitle || item.nativeTitle}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400">
                Trial Preview & Official Trailer • Pick your best release before downloading
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {item.imdbId.startsWith('tt') && (
              <button
                type="button"
                onClick={handleOpenImdb}
                className="px-2.5 py-1.5 rounded-lg bg-[#161e2e] hover:bg-[#1f293d] text-amber-300 border border-[#26344d] text-xs font-medium inline-flex items-center gap-1 transition"
                title="Open IMDb page in browser"
              >
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                <span>IMDb</span>
                <ExternalLink className="w-3 h-3 opacity-70" />
              </button>
            )}
            <button
              type="button"
              onClick={handleOpenActiveYoutube}
              className="px-2.5 py-1.5 rounded-lg bg-[#161e2e] hover:bg-[#1f293d] text-slate-200 border border-[#26344d] text-xs font-medium inline-flex items-center gap-1 transition"
              title="Open trailer in external browser"
            >
              <ExternalLink className="w-3.5 h-3.5 text-blue-400" />
              <span className="hidden sm:inline">Open YouTube</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#161e2e] transition"
              title="Close preview (Esc)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto">
          {/* 16:9 Cinema Preview / Online Stream Stage */}
          <div className="relative w-full aspect-video bg-black border-b border-[#1f293d] overflow-hidden">
            {activeStream ? (
              <div className="relative w-full h-full bg-black">
                <video
                  key={activeStream.url}
                  ref={streamVideoRef}
                  poster={preview?.backdropUrl || item.backdropUrl || item.posterUrl}
                  controls
                  autoPlay
                  playsInline
                  muted={false}
                  onLoadedMetadata={(e) => {
                    e.currentTarget.muted = false;
                    if (e.currentTarget.volume === 0) e.currentTarget.volume = 1;
                  }}
                  className="w-full h-full object-contain bg-black"
                />
                <div className="absolute top-3 left-3 pointer-events-none px-2.5 py-1 rounded-lg bg-black/75 backdrop-blur-sm border border-fuchsia-500/40 text-fuchsia-200 text-[11px] font-semibold flex items-center gap-1.5">
                  <MonitorPlay className="w-3.5 h-3.5" />
                  <span>
                    {activeStream.source === 'debrid'
                      ? 'Real-Debrid Direct Stream'
                      : activeStream.source === 'p2p'
                      ? 'Local P2P Stream (aria2c)'
                      : 'Direct Online Stream'}
                  </span>
                </div>
                {/\.(mkv|avi|mov)(\?|$)/i.test(activeStream.title) && preferredPlayer && (
                  <div className="absolute bottom-14 left-1/2 -translate-x-1/2 max-w-[92%] px-3 py-2 rounded-xl bg-black/85 backdrop-blur-sm border border-amber-500/45 text-amber-200 text-[11px] flex items-center gap-2.5 shadow-lg">
                    <span>
                      MKV/HEVC/AC3 may have no audio or black screen in-app — open in{' '}
                      <strong>{preferredPlayer.toUpperCase()}</strong> for full playback.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const url = activeStream.url;
                        const title = activeStream.title;
                        setActiveStream(null);
                        void handlePlayExternal(url, title, preferredPlayer);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shrink-0 transition"
                    >
                      Open {preferredPlayer}
                    </button>
                  </div>
                )}
                <div className="absolute top-3 right-3 flex items-center gap-1.5">
                  {preferredPlayer && (
                    <button
                      type="button"
                      disabled={launchingPlayer === `${preferredPlayer}-${activeStream.url}`}
                      onClick={() =>
                        void handlePlayExternal(
                          activeStream.url,
                          activeStream.title,
                          preferredPlayer
                        )
                      }
                      className="px-2.5 py-1 rounded-lg bg-emerald-600/90 hover:bg-emerald-500 text-white text-[11px] font-semibold inline-flex items-center gap-1 shadow-md transition"
                    >
                      <Play className="w-3 h-3 fill-white" />
                      <span>Open in {preferredPlayer}</span>
                    </button>
                  )}
                  {tools?.vlc && preferredPlayer !== 'vlc' && (
                    <button
                      type="button"
                      onClick={() =>
                        void handlePlayExternal(activeStream.url, activeStream.title, 'vlc')
                      }
                      className="px-2.5 py-1 rounded-lg bg-black/75 hover:bg-black/95 text-slate-200 border border-white/15 text-[11px] font-semibold transition"
                    >
                      VLC
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(activeStream.url);
                      setCopiedStream(true);
                      onNotify?.('Stream URL Copied', 'Ready to paste in mpv or VLC');
                      setTimeout(() => setCopiedStream(false), 1800);
                    }}
                    className="p-1.5 rounded-lg bg-black/75 hover:bg-black/95 text-slate-200 border border-white/15 transition"
                    title="Copy direct stream URL"
                  >
                    {copiedStream ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveStream(null);
                      void stopActiveP2p();
                    }}
                    className="px-2.5 py-1 rounded-lg bg-black/75 hover:bg-black/95 text-slate-200 border border-white/15 text-[11px] font-medium transition"
                  >
                    Trailer
                  </button>
                </div>
              </div>
            ) : p2pStatus ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#090d16] p-6 text-center">
                <Loader2 className={`w-8 h-8 text-fuchsia-400 ${p2pStatus.state === 'error' ? 'hidden' : 'animate-spin'}`} />
                <div className="space-y-1 max-w-md">
                  <div className="text-sm font-semibold text-white">
                    {p2pStatus.state === 'metadata'
                      ? 'Connecting to P2P peers & fetching metadata...'
                      : p2pStatus.state === 'buffering'
                      ? 'Buffering opening segment for instant playback...'
                      : p2pStatus.state === 'error'
                      ? 'P2P Stream Error'
                      : 'Starting player...'}
                  </div>
                  <div className="text-xs text-slate-400 font-mono truncate">
                    {p2pStatus.error || p2pStatus.fileName}
                  </div>
                </div>
                {p2pStatus.state !== 'error' && (
                  <div className="w-full max-w-xs space-y-1.5">
                    <div className="w-full h-1.5 rounded-full bg-[#1a2234] overflow-hidden">
                      <div
                        className="h-full bg-fuchsia-500 transition-all duration-300"
                        style={{ width: `${Math.max(4, Math.min(100, p2pStatus.progress))}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums">
                      <span>{p2pStatus.numSeeders} seeds</span>
                      <span>{(p2pStatus.downloadSpeed / (1024 * 1024)).toFixed(2)} MB/s</span>
                      <span>{p2pStatus.progress.toFixed(1)}%</span>
                    </div>
                  </div>
                )}
                <div className="flex items-center gap-2 pt-1">
                  {preferredPlayer && p2pStatus.state !== 'error' && (
                    <button
                      type="button"
                      onClick={() =>
                        void handlePlayExternal(p2pStatus.url, p2pStatus.title, preferredPlayer)
                      }
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
                    >
                      <Play className="w-3.5 h-3.5 fill-white" />
                      <span>Open in {preferredPlayer}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void stopActiveP2p()}
                    className="px-3 py-1.5 rounded-lg bg-[#161e2e] hover:bg-[#1f293d] text-slate-200 border border-[#26344d] text-xs font-medium transition"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : loading ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-[#090d16]">
                <Loader2 className="w-7 h-7 animate-spin text-blue-400" />
                <span className="text-xs text-slate-300 font-medium">
                  Fetching official trailer & direct trial stream...
                </span>
              </div>
            ) : activeTrailer?.type === 'direct' && activeTrailer.directVideoUrl ? (
              <div className="relative w-full h-full bg-black">
                <video
                  key={activeTrailer.directVideoUrl}
                  src={activeTrailer.directVideoUrl}
                  poster={preview?.backdropUrl || item.backdropUrl || item.posterUrl}
                  controls
                  autoPlay
                  playsInline
                  muted={false}
                  onLoadedMetadata={(e) => {
                    e.currentTarget.muted = false;
                    if (e.currentTarget.volume === 0) e.currentTarget.volume = 1;
                  }}
                  className="w-full h-full object-contain bg-black"
                />
                <div className="absolute top-3 left-3 pointer-events-none px-2.5 py-1 rounded-lg bg-black/70 backdrop-blur-sm border border-emerald-500/40 text-emerald-300 text-[11px] font-semibold flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Direct HTML5 Trial Stream</span>
                </div>
              </div>
            ) : activeTrailer?.type === 'youtube' && activeTrailer.youtubeId ? (
              <iframe
                key={activeTrailer.youtubeId}
                src={`https://www.youtube-nocookie.com/embed/${activeTrailer.youtubeId}?autoplay=1&rel=0&modestbranding=1`}
                title={`${item.title} Trailer`}
                className="w-full h-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                allowFullScreen
              />
            ) : (
              /* Cinematic Backdrop Fallback when no embedded trailer exists */
              <div className="relative w-full h-full flex flex-col items-center justify-center text-center p-6 bg-[#090d16]">
                {(preview?.backdropUrl || item.backdropUrl || item.posterUrl) && (
                  <img
                    src={preview?.backdropUrl || item.backdropUrl || item.posterUrl}
                    alt={item.title}
                    className="absolute inset-0 w-full h-full object-cover opacity-25 blur-[2px]"
                  />
                )}
                <div className="relative z-10 flex flex-col items-center max-w-md">
                  <div className="w-14 h-14 rounded-2xl bg-blue-600/20 border border-blue-500/40 flex items-center justify-center mb-3">
                    <Film className="w-7 h-7 text-blue-400" />
                  </div>
                  <h3 className="font-display text-base font-bold text-white">
                    No Direct Embedded Trailer Found
                  </h3>
                  <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                    You can launch an instant trailer search on YouTube or inspect the full
                    overview and verified releases below.
                  </p>
                  <button
                    type="button"
                    onClick={handleOpenYoutubeSearch}
                    className="mt-4 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-md transition"
                  >
                    <Play className="w-3.5 h-3.5 fill-white" />
                    <span>Search Official Trailer on YouTube</span>
                    <ExternalLink className="w-3.5 h-3.5 opacity-80" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Trailer / Stream Switcher Strip (if multiple streams or fallback note) */}
          {trailers.length > 0 && (
            <div className="px-5 py-2.5 bg-[#0c111c] border-b border-[#1f293d] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mr-1">
                  Preview Source:
                </span>
                {trailers.map((tr, idx) => (
                  <button
                    key={`${tr.type}-${tr.youtubeId || tr.directVideoUrl}-${idx}`}
                    type="button"
                    onClick={() => {
                      setActiveStream(null);
                      setActiveTrailerIdx(idx);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition inline-flex items-center gap-1.5 ${
                      !activeStream && activeTrailerIdx === idx
                        ? tr.type === 'direct'
                          ? 'bg-emerald-600/25 text-emerald-300 border-emerald-500/45'
                          : 'bg-blue-600/25 text-blue-300 border-blue-500/45'
                        : 'bg-[#141a28] text-slate-400 border-[#222d42] hover:text-slate-200'
                    }`}
                  >
                    <Play className="w-3 h-3" />
                    <span>{tr.title}</span>
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                {!activeStream &&
                  activeTrailer?.type === 'direct' &&
                  activeTrailer.directVideoUrl &&
                  preferredPlayer && (
                    <button
                      type="button"
                      onClick={() =>
                        void handlePlayExternal(
                          activeTrailer.directVideoUrl!,
                          item.title,
                          preferredPlayer
                        )
                      }
                      className="px-2.5 py-1 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 text-emerald-200 border border-emerald-500/40 text-[11px] font-semibold inline-flex items-center gap-1 transition"
                    >
                      <Play className="w-3 h-3" />
                      <span>Play in {preferredPlayer}</span>
                    </button>
                  )}
                {!activeStream && activeTrailer?.type === 'youtube' && (
                  <button
                    type="button"
                    onClick={handleOpenActiveYoutube}
                    className="text-[11px] text-slate-400 hover:text-blue-300 inline-flex items-center gap-1 transition"
                  >
                    <span>Studio blocked embed? Watch on YouTube</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Media Details + Quick Release Picker */}
          <div className="p-5 space-y-5">
            {/* Metadata & Synopsis Row */}
            <div className="flex flex-col sm:flex-row gap-4">
              {item.posterUrl && (
                <img
                  src={item.posterUrl}
                  alt={item.title}
                  className="w-24 h-36 rounded-xl object-cover border border-[#24314a] shrink-0 hidden sm:block shadow-md"
                />
              )}

              <div className="flex-1 min-w-0 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-500/35 font-semibold tabular-nums">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    {(preview?.rating || item.rating).toFixed(1)} / 10
                  </span>
                  <span className="px-2.5 py-0.5 rounded-lg bg-[#161e2e] text-slate-200 border border-[#24314a] font-mono">
                    {preview?.year || item.year}
                  </span>
                  {(preview?.runtime || item.runtime) && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#161e2e] text-slate-300 border border-[#24314a]">
                      <Clock className="w-3.5 h-3.5 text-blue-400" />
                      {preview?.runtime || item.runtime}
                    </span>
                  )}
                  {(preview?.totalSeasons || item.totalSeasons) && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-indigo-500/15 text-indigo-300 border border-indigo-500/35">
                      <Tv className="w-3.5 h-3.5" />
                      {preview?.totalSeasons || item.totalSeasons} Seasons
                    </span>
                  )}
                  {(preview?.license || item.license) && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 font-medium">
                      <Scale className="w-3.5 h-3.5" />
                      {preview?.license || item.license}
                    </span>
                  )}
                </div>

                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  {preview?.synopsis || item.synopsis}
                </p>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-400 pt-0.5">
                  {(preview?.director || item.director) && (
                    <span className="inline-flex items-center gap-1.5">
                      <Clapperboard className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                      <strong className="text-slate-200">Director:</strong>{' '}
                      {preview?.director || item.director}
                    </span>
                  )}
                  {preview?.cast && preview.cast.length > 0 && (
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                      <strong className="text-slate-200">Cast:</strong>{' '}
                      {preview.cast.slice(0, 4).join(', ')}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {(preview?.genres || item.genres).map((g) => (
                    <span
                      key={g}
                      className="px-2 py-0.5 rounded-md text-[11px] bg-[#141a28] text-slate-300 border border-[#222d42]"
                    >
                      {g}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Quick-Pick Releases & Stream Picker */}
            <div className="p-4 rounded-xl bg-[#0b0f17] border border-[#1f293d] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  <Sparkles className="w-3.5 h-3.5 text-blue-400" />
                  <span>
                    {item.type === 'series'
                      ? 'Pick Episode & Stream or Download'
                      : 'Stream or Download Releases'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {item.type === 'series' && item.imdbId.startsWith('tt') && (
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <label className="text-slate-400">S</label>
                      <input
                        type="number"
                        min={1}
                        max={Math.max(preview?.totalSeasons || item.totalSeasons || 50, 50)}
                        value={selectedSeason}
                        onChange={(e) =>
                          setSelectedSeason(Math.max(1, parseInt(e.target.value, 10) || 1))
                        }
                        className="w-12 px-1.5 py-0.5 rounded bg-[#141a28] border border-[#24314a] text-white font-mono text-center"
                      />
                      <label className="text-slate-400">E</label>
                      <input
                        type="number"
                        min={1}
                        max={999}
                        value={selectedEpisode}
                        onChange={(e) =>
                          setSelectedEpisode(Math.max(1, parseInt(e.target.value, 10) || 1))
                        }
                        className="w-12 px-1.5 py-0.5 rounded bg-[#141a28] border border-[#24314a] text-white font-mono text-center"
                      />
                      <button
                        type="button"
                        disabled={loadingEpisode}
                        onClick={() => void handleLoadEpisode(selectedSeason, selectedEpisode)}
                        className="px-2 py-0.5 rounded bg-blue-600 hover:bg-blue-500 text-white font-semibold disabled:opacity-60 transition"
                      >
                        {loadingEpisode ? 'Loading...' : 'Load'}
                      </button>
                    </div>
                  )}
                  <span className="text-[11px] text-slate-400 font-mono">
                    {quickReleases.length} available
                  </span>
                </div>
              </div>

              {loadingReleases || loadingEpisode ? (
                <div className="py-4 flex items-center justify-center gap-2 text-xs text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
                  <span>
                    {loadingEpisode
                      ? `Loading S${String(selectedSeason).padStart(2, '0')}E${String(selectedEpisode).padStart(2, '0')} releases...`
                      : 'Discovering highest-seed releases across trackers...'}
                  </span>
                </div>
              ) : topReleases.length === 0 ? (
                <div className="py-3 text-xs text-slate-400">
                  Close preview and expand this title in Discover to search additional
                  episodes or indexers.
                </div>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {topReleases.map((rel) => (
                    <div
                      key={rel.id}
                      className="p-2.5 rounded-xl bg-[#111726] border border-[#1f293d] flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span
                          className={`px-2 py-0.5 rounded-md font-mono text-[11px] font-bold shrink-0 ${
                            rel.quality === '2160p'
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                              : rel.quality === '1080p'
                              ? 'bg-blue-500/20 text-blue-300 border border-blue-500/40'
                              : 'bg-slate-700/60 text-slate-200 border border-slate-600'
                          }`}
                        >
                          {rel.quality === '2160p' ? '4K UHD' : rel.quality}
                        </span>
                        <span className="font-mono text-slate-200 truncate" title={rel.title}>
                          {rel.title}
                        </span>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                          {rel.sizeFormatted}
                        </span>
                        <span className="font-mono text-[11px] text-emerald-400 font-semibold tabular-nums">
                          {rel.seeds} seeds
                        </span>
                        {(rel.directUrl || rel.magnetUri || rel.torrentUrl) && (
                          <button
                            type="button"
                            disabled={resolvingStreamId === rel.id}
                            onClick={() => void handleStreamRelease(rel)}
                            className="px-2.5 py-1 rounded-lg bg-fuchsia-600 hover:bg-fuchsia-500 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition"
                            title={
                              rel.directUrl
                                ? 'Stream online directly in Kinetix or mpv/VLC'
                                : hasRealDebrid
                                ? 'Resolve via Real-Debrid and stream online'
                                : 'Stream via local P2P buffer in Kinetix, mpv, or VLC'
                            }
                          >
                            {resolvingStreamId === rel.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <MonitorPlay className="w-3.5 h-3.5" />
                            )}
                            <span>Stream</span>
                          </button>
                        )}
                        {(rel.directUrl || rel.magnetUri || rel.torrentUrl) && preferredPlayer && (
                          <button
                            type="button"
                            disabled={resolvingStreamId === rel.id}
                            onClick={() => void handleStreamRelease(rel, preferredPlayer)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border border-emerald-500/40 text-[11px] font-semibold inline-flex items-center gap-1 transition"
                            title={`Play directly in ${preferredPlayer.toUpperCase()}`}
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>{preferredPlayer}</span>
                          </button>
                        )}
                        {rel.directUrl ? (
                          <button
                            type="button"
                            disabled={busyRelId === rel.id}
                            onClick={() => handleDownloadQuick(rel, false)}
                            className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition"
                          >
                            <Zap className="w-3.5 h-3.5" />
                            <span>Direct HTTP (16x)</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busyRelId === rel.id}
                            onClick={() => handleDownloadQuick(rel, hasRealDebrid)}
                            className="px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>{hasRealDebrid ? 'Debrid Download' : 'Download'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
