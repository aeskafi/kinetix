import React, { useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  X,
  Play,
  Star,
  Clock,
  Tv,
  Film,
  Loader2,
  Terminal,
  Copy,
  Check,
  Download,
  ExternalLink,
  Search,
  Sparkles,
  Volume2,
  Subtitles,
  AlertCircle,
  MonitorPlay,
  CheckCircle2,
  Radio,
} from 'lucide-react';
import type {
  AnimeAudioMode,
  AnimeEpisodeListResult,
  AnimeEpisodeSource,
  AnimeExternalPlayer,
  AnimeQuality,
  AnimeStreamResolveResult,
  AnimeTitleItem,
  AnimeToolInfo,
  AnimeWatchProgress,
  AppSettings,
} from '../types/ipc';

interface AnimeDetailModalProps {
  anime: AnimeTitleItem | null;
  settings: AppSettings;
  tools: AnimeToolInfo | null;
  watchProgress: AnimeWatchProgress | null;
  onClose: () => void;
  onRecordProgress: (anime: AnimeTitleItem, episode: string, audio: AnimeAudioMode) => void;
  onDownloadStream: (url: string, fileName: string, title: string) => Promise<void>;
  onSearchInDiscover: (query: string) => void;
  onNotify: (title: string, subtitle?: string, type?: 'success' | 'error') => void;
}

const QUALITY_OPTIONS: Array<{ id: AnimeQuality; label: string }> = [
  { id: 'best', label: 'Best' },
  { id: '1080p', label: '1080p' },
  { id: '720p', label: '720p' },
  { id: '480p', label: '480p' },
  { id: '360p', label: '360p' },
];

const CHUNK_SIZE = 48;

function formatAiringCountdown(airingAtSec: number): string {
  const diffSec = airingAtSec - Math.floor(Date.now() / 1000);
  if (diffSec <= 0) return 'Airing soon';
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  if (days > 0) return `${days}d ${hours}h`;
  const mins = Math.floor((diffSec % 3600) / 60);
  return `${hours}h ${mins}m`;
}

export const AnimeDetailModal: React.FC<AnimeDetailModalProps> = ({
  anime,
  settings,
  tools,
  watchProgress,
  onClose,
  onRecordProgress,
  onDownloadStream,
  onSearchInDiscover,
  onNotify,
}) => {
  const [audio, setAudio] = useState<AnimeAudioMode>('sub');
  const [quality, setQuality] = useState<AnimeQuality>('best');
  const [epList, setEpList] = useState<AnimeEpisodeListResult | null>(null);
  const [loadingEps, setLoadingEps] = useState(false);
  const [selectedEp, setSelectedEp] = useState<string>('');
  const [rangeIndex, setRangeIndex] = useState(0);
  const [resolveResult, setResolveResult] = useState<AnimeStreamResolveResult | null>(null);
  const [resolving, setResolving] = useState(false);
  const [showTrailer, setShowTrailer] = useState(false);
  const [embeddedSource, setEmbeddedSource] = useState<AnimeEpisodeSource | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [launching, setLaunching] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl || !embeddedSource || embeddedSource.type === 'embed') return;

    let hls: Hls | null = null;
    if (embeddedSource.type === 'hls' && Hls.isSupported()) {
      hls = new Hls({ enableWorker: true, lowLatencyMode: false });
      hls.loadSource(embeddedSource.url);
      hls.attachMedia(videoEl);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        videoEl.muted = false;
        if (videoEl.volume === 0) videoEl.volume = 1;
        void videoEl.play().catch(() => {});
      });
    } else {
      videoEl.src = embeddedSource.url;
      videoEl.muted = false;
      if (videoEl.volume === 0) videoEl.volume = 1;
      void videoEl.play().catch(() => {});
    }

    return () => {
      if (hls) {
        hls.destroy();
      }
    };
  }, [embeddedSource]);

  useEffect(() => {
    if (!anime) {
      setEpList(null);
      setResolveResult(null);
      setEmbeddedSource(null);
      setShowTrailer(false);
      setSelectedEp('');
      return;
    }

    const targetAudio: AnimeAudioMode =
      watchProgress?.audio || (settings.preferredAudioLanguage === 'en' ? 'dub' : 'sub');
    let cancelled = false;
    setLoadingEps(true);
    setResolveResult(null);
    setEmbeddedSource(null);
    setShowTrailer(false);
    setRangeIndex(0);
    setAudio(targetAudio);

    void window.kinetix.anime
      .getEpisodes(anime.title, anime.episodes, anime.anilistId, anime.malId)
      .then(async (res) => {
        if (cancelled) return;
        setEpList(res);
        const list =
          targetAudio === 'dub' ? res.availableDub : res.availableSub;
        const defaultEp =
          (watchProgress?.lastEpisode && list.includes(watchProgress.lastEpisode)
            ? watchProgress.lastEpisode
            : list[0]) || '1';
        setSelectedEp(defaultEp);

        // Automatically resolve streams for the initially selected episode
        setResolving(true);
        try {
          const resolved = await window.kinetix.anime.resolveStreams({
            title: anime.title,
            showId: res.showId || undefined,
            anilistId: anime.anilistId,
            malId: anime.malId,
            episode: defaultEp,
            audio: targetAudio,
            preferredQuality: quality,
          });
          if (!cancelled) {
            setResolveResult(resolved);
          }
        } finally {
          if (!cancelled) setResolving(false);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingEps(false);
      });

    return () => {
      cancelled = true;
    };
  }, [anime]);

  const episodesForAudio = useMemo(() => {
    if (!epList) return [];
    const list = audio === 'dub' ? epList.availableDub : epList.availableSub;
    return list.length > 0 ? list : epList.availableSub;
  }, [epList, audio]);

  const chunks = useMemo(() => {
    const out: string[][] = [];
    for (let i = 0; i < episodesForAudio.length; i += CHUNK_SIZE) {
      out.push(episodesForAudio.slice(i, i + CHUNK_SIZE));
    }
    return out;
  }, [episodesForAudio]);

  const activeChunk = chunks[rangeIndex] || episodesForAudio;

  if (!anime) return null;

  const preferredPlayer: AnimeExternalPlayer | null = tools?.mpv
    ? 'mpv'
    : tools?.vlc
    ? 'vlc'
    : tools?.ffplay
    ? 'ffplay'
    : null;

  const copyText = (text: string, key: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedKey(key);
    onNotify('Copied to clipboard', text.slice(0, 72));
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleResolveEpisode = async (ep: string, targetAudio: AnimeAudioMode = audio) => {
    setSelectedEp(ep);
    setEmbeddedSource(null);
    setShowTrailer(false);
    setResolving(true);
    setResolveResult(null);
    try {
      const res = await window.kinetix.anime.resolveStreams({
        title: anime.title,
        showId: epList?.showId || undefined,
        anilistId: anime.anilistId,
        malId: anime.malId,
        episode: ep,
        audio: targetAudio,
        preferredQuality: quality,
      });
      setResolveResult(res);
      onRecordProgress(anime, ep, targetAudio);
    } finally {
      setResolving(false);
    }
  };

  const handlePlayExternal = async (
    source: AnimeEpisodeSource,
    player: AnimeExternalPlayer
  ) => {
    setLaunching(`${player}-${source.url}`);
    try {
      const res = await window.kinetix.anime.playExternal({
        url: source.url,
        title: `${anime.title} — Ep ${selectedEp} (${source.audio.toUpperCase()})`,
        player,
        referer: source.referer,
        origin: source.origin,
        audioUrl: source.audioUrl,
        audioTracks: source.audioTracks,
        preferredAudioLanguage: settings.preferredAudioLanguage,
        subtitleUrl: source.subtitleUrl,
        subtitles: source.subtitles,
        preferredSubLangs: settings.preferredSubtitleLanguages,
        autoStreamSubtitles: settings.autoStreamSubtitles,
        detectSystemSubtitleLanguage: settings.detectSystemSubtitleLanguage,
        streamSubtitleMode: settings.streamSubtitleMode,
      });
      onNotify(
        res.ok ? `Opened in ${player.toUpperCase()}` : `Could not open ${player}`,
        res.message,
        res.ok ? 'success' : 'error'
      );
      if (res.ok) onRecordProgress(anime, selectedEp, source.audio);
    } finally {
      setLaunching(null);
    }
  };

  const handleLaunchAniCli = async () => {
    setLaunching('ani-cli');
    try {
      const res = await window.kinetix.anime.launchAniCli({
        title: anime.title,
        episode: selectedEp || '1',
        audio,
        quality,
      });
      onNotify(
        res.ok ? 'Launched ani-cli' : 'ani-cli Not Installed',
        res.message,
        res.ok ? 'success' : 'error'
      );
      if (res.ok && selectedEp) onRecordProgress(anime, selectedEp, audio);
    } finally {
      setLaunching(null);
    }
  };

  const handleDownloadSource = async (source: AnimeEpisodeSource) => {
    const safeTitle = anime.title.replace(/[^\w\s.-]/g, '').trim().replace(/\s+/g, '.');
    const ext = source.type === 'hls' ? 'm3u8' : 'mp4';
    const fileName = `${safeTitle}.Ep${selectedEp.padStart(2, '0')}.${source.audio.toUpperCase()}.${ext}`;
    await onDownloadStream(source.url, fileName, `${anime.title} Ep ${selectedEp}`);
  };

  const cliPreview =
    resolveResult?.cliCommand ||
    `ani-cli${quality !== 'best' ? ` -q ${quality.replace(/p$/i, '')}` : ''}${
      audio === 'dub' ? ' --dub' : ''
    }${selectedEp ? ` -e ${selectedEp}` : ''} '${anime.title.replace(/'/g, `'\\''`)}'`;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-0 md:p-5 kinetix-backdrop-enter"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl h-full md:h-auto md:max-h-[92vh] bg-[#0e131e] md:border border-[#24314a] rounded-none md:rounded-2xl shadow-2xl overflow-hidden flex flex-col kinetix-sheet-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Hero Banner Header (padded cleanly below mobile status bar & notch) */}
        <div className="relative h-52 sm:h-56 md:h-52 pt-[max(1.75rem,env(safe-area-inset-top))] md:pt-0 shrink-0 bg-[#090d16] overflow-hidden border-b border-[#1f293d]">
          {anime.bannerUrl && (
            <img
              src={anime.bannerUrl}
              alt=""
              className="absolute inset-0 w-full h-full object-cover opacity-40"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0e131e] via-[#0e131e]/75 to-[#0e131e]/25" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0e131e] via-[#0e131e]/60 to-transparent" />

          <button
            type="button"
            onClick={onClose}
            className="absolute top-[max(0.85rem,env(safe-area-inset-top))] right-3 z-20 p-2 rounded-xl bg-black/65 hover:bg-black/85 text-slate-100 border border-white/15 backdrop-blur-sm transition"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="absolute inset-x-0 bottom-0 p-3.5 sm:p-5 flex items-end gap-3.5 sm:gap-4">
            {anime.posterUrl && (
              <img
                src={anime.posterUrl}
                alt={anime.title}
                className="w-20 h-28 sm:w-24 sm:h-36 rounded-xl object-cover border border-white/20 shadow-2xl shrink-0"
              />
            )}
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/40 inline-flex items-center gap-1">
                  {anime.format === 'MOVIE' ? (
                    <Film className="w-3 h-3" />
                  ) : (
                    <Tv className="w-3 h-3" />
                  )}
                  {anime.format}
                </span>
                {anime.rating > 0 && (
                  <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/35 inline-flex items-center gap-1 tabular-nums">
                    <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                    {anime.rating.toFixed(1)}
                  </span>
                )}
                {anime.year > 0 && (
                  <span className="text-xs font-mono text-slate-300">{anime.year}</span>
                )}
                {anime.duration && (
                  <span className="text-xs text-slate-400 inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {anime.duration}m
                  </span>
                )}
                {anime.status === 'RELEASING' && (
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 inline-flex items-center gap-1">
                    <Radio className="w-3 h-3 animate-pulse" />
                    Airing
                    {anime.nextAiringEpisode
                      ? ` • Ep ${anime.nextAiringEpisode.episode} in ${formatAiringCountdown(
                          anime.nextAiringEpisode.airingAt
                        )}`
                      : ''}
                  </span>
                )}
              </div>

              <h2 className="font-display text-lg sm:text-2xl font-extrabold text-white tracking-tight truncate">
                {anime.title}
              </h2>
              {(anime.nativeTitle || anime.romajiTitle) && (
                <div className="text-xs text-slate-400 truncate">
                  {[anime.romajiTitle !== anime.title ? anime.romajiTitle : null, anime.nativeTitle]
                    .filter(Boolean)
                    .join(' • ')}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {anime.genres.slice(0, 5).map((g) => (
                  <span
                    key={g}
                    className="px-2 py-0.5 rounded-md text-[10px] bg-white/10 text-slate-200 border border-white/10"
                  >
                    {g}
                  </span>
                ))}
                {anime.studios[0] && (
                  <span className="text-[11px] text-cyan-300 ml-1 font-medium">
                    Studio: {anime.studios[0]}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Synopsis + Quick Action Bar */}
          <div className="flex flex-col md:flex-row gap-4 justify-between items-start">
            <p className="text-xs sm:text-[13px] text-slate-300 leading-relaxed flex-1">
              {anime.synopsis}
            </p>
            <div className="flex flex-wrap gap-2 shrink-0">
              {anime.trailerYoutubeId && (
                <button
                  type="button"
                  onClick={() => {
                    setShowTrailer((v) => !v);
                    setEmbeddedSource(null);
                  }}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition ${
                    showTrailer
                      ? 'bg-red-600/25 text-red-200 border-red-500/50'
                      : 'bg-[#151c2c] hover:bg-[#1e2940] text-slate-200 border-[#25324a]'
                  }`}
                >
                  <Play className="w-3.5 h-3.5 text-red-400" />
                  <span>{showTrailer ? 'Hide Trailer' : 'Watch Trailer'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSearchInDiscover(
                    selectedEp ? `${anime.title} ${selectedEp}` : anime.title
                  );
                }}
                className="px-3 py-2 rounded-xl bg-blue-600/20 hover:bg-blue-600/35 text-blue-200 border border-blue-500/40 text-xs font-semibold inline-flex items-center gap-1.5 transition"
                title="Search high-bitrate MKV torrents with auto FA/EN subtitles in Discover"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Find Torrents</span>
              </button>
            </div>
          </div>

          {/* Embedded YouTube Trailer */}
          {showTrailer && anime.trailerYoutubeId && (
            <div className="rounded-xl overflow-hidden border border-[#24314a] bg-black aspect-video max-h-80 w-full mx-auto">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${anime.trailerYoutubeId}?autoplay=1&rel=0`}
                title={`${anime.title} Trailer`}
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          )}

          {/* Embedded Built-in HTML5 Video Player */}
          {embeddedSource && (
            <div className="rounded-xl overflow-hidden border border-fuchsia-500/40 bg-black space-y-0">
              <div className="px-3 py-2 bg-[#141a28] border-b border-[#24314a] flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 text-fuchsia-200 font-semibold truncate">
                  <MonitorPlay className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    Built-in Preview — Ep {selectedEp} ({embeddedSource.provider} •{' '}
                    {embeddedSource.quality})
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {preferredPlayer && (
                    <button
                      type="button"
                      onClick={() => void handlePlayExternal(embeddedSource, preferredPlayer)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 text-emerald-200 border border-emerald-500/40 text-[11px] font-semibold"
                    >
                      Open in {preferredPlayer}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setEmbeddedSource(null)}
                    className="text-slate-400 hover:text-white p-1"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              {embeddedSource.type === 'embed' ? (
                <iframe
                  src={embeddedSource.url}
                  title={`${anime.title} Ep ${selectedEp}`}
                  className="w-full aspect-video max-h-96 bg-black"
                  allowFullScreen
                />
              ) : (
                <video
                  ref={videoRef}
                  controls
                  autoPlay
                  playsInline
                  crossOrigin="anonymous"
                  muted={false}
                  onLoadedMetadata={(e) => {
                    e.currentTarget.muted = false;
                    if (e.currentTarget.volume === 0) e.currentTarget.volume = 1;
                  }}
                  className="w-full max-h-96 bg-black"
                >
                  {settings.autoStreamSubtitles !== false &&
                    (embeddedSource.subtitles || []).map((sub, i) => (
                      <track
                        key={sub.url}
                        kind="subtitles"
                        srcLang={sub.language}
                        label={sub.label}
                        src={sub.url}
                        default={i === 0}
                      />
                    ))}
                </video>
              )}
              {embeddedSource.type === 'hls' && (
                <div className="px-3 py-2 bg-amber-500/10 border-t border-amber-500/25 text-[11px] text-amber-200 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {embeddedSource.audioTracks && embeddedSource.audioTracks.length > 0
                      ? 'This HLS stream splits audio & video into separate playlists — open in mpv or VLC for full synced audio & subtitles.'
                      : 'Tip: HLS (.m3u8) streams with Referer/Origin headers play most reliably in mpv or VLC.'}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {tools?.mpv && (
                      <button
                        type="button"
                        onClick={() => void handlePlayExternal(embeddedSource, 'mpv')}
                        className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                      >
                        Open in mpv
                      </button>
                    )}
                    {tools?.vlc && (
                      <button
                        type="button"
                        onClick={() => void handlePlayExternal(embeddedSource, 'vlc')}
                        className="px-2 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-white font-semibold"
                      >
                        Open in VLC
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ani-cli Controls: Sub/Dub, Quality & Launch */}
          <div className="p-3.5 rounded-2xl bg-[#121826] border border-[#1f293d] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                {/* Sub / Dub Switcher */}
                <div className="flex items-center bg-[#090c12] p-0.5 rounded-lg border border-[#1f293d]">
                  <button
                    type="button"
                    onClick={() => {
                      setAudio('sub');
                      setRangeIndex(0);
                      if (selectedEp && audio !== 'sub') {
                        void handleResolveEpisode(selectedEp, 'sub');
                      }
                    }}
                    className={`px-3 py-1 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                      audio === 'sub'
                        ? 'bg-fuchsia-600/30 text-fuchsia-200 border border-fuchsia-500/50'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Subtitles className="w-3.5 h-3.5" />
                    SUB ({epList?.availableSub.length ?? anime.episodes ?? '—'})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAudio('dub');
                      setRangeIndex(0);
                      if (selectedEp && audio !== 'dub') {
                        void handleResolveEpisode(selectedEp, 'dub');
                      }
                    }}
                    className={`px-3 py-1 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                      audio === 'dub'
                        ? 'bg-indigo-600/30 text-indigo-200 border border-indigo-500/50'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    DUB ({epList?.availableDub.length ?? '—'})
                  </button>
                </div>

                {/* Quality Selector */}
                <div className="flex items-center bg-[#090c12] p-0.5 rounded-lg border border-[#1f293d]">
                  {QUALITY_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setQuality(opt.id)}
                      className={`px-2 py-1 rounded-md text-[11px] font-mono font-medium transition ${
                        quality === opt.id
                          ? 'bg-blue-600/30 text-blue-200 border border-blue-500/40'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* CLI Action Buttons */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => copyText(cliPreview, 'cli')}
                  className="px-2.5 py-1.5 rounded-lg bg-[#090c12] hover:bg-[#192235] text-slate-200 border border-[#1f293d] text-xs font-mono inline-flex items-center gap-1.5 transition"
                  title={cliPreview}
                >
                  {copiedKey === 'cli' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-slate-400" />
                  )}
                  <span className="hidden sm:inline">Copy ani-cli cmd</span>
                </button>
                <button
                  type="button"
                  disabled={launching === 'ani-cli'}
                  onClick={() => void handleLaunchAniCli()}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border transition ${
                    tools?.aniCli
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500'
                      : 'bg-[#1a2234] hover:bg-[#232f47] text-slate-300 border-[#2b3954]'
                  }`}
                  title={
                    tools?.aniCli
                      ? 'Launch ani-cli in your terminal'
                      : 'ani-cli not detected on PATH — click for install hint or copy the command'
                  }
                >
                  <Terminal className="w-3.5 h-3.5" />
                  <span>{tools?.aniCli ? 'Launch ani-cli' : 'ani-cli (copy)'}</span>
                </button>
              </div>
            </div>

            {/* Episode Range Selector & Grid */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-fuchsia-400" />
                  Episodes
                  {(epList?.source === 'Miruro' || epList?.source === 'AllAnime') && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                      ani-cli ({epList.source})
                    </span>
                  )}
                </span>
                {watchProgress?.lastEpisode && (
                  <span className="text-[11px] text-amber-300 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    Last watched: Ep {watchProgress.lastEpisode}
                  </span>
                )}
              </div>

              {chunks.length > 1 && (
                <div className="flex flex-wrap gap-1">
                  {chunks.map((chunk, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setRangeIndex(idx)}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-mono border transition ${
                        idx === rangeIndex
                          ? 'bg-fuchsia-600/25 text-fuchsia-200 border-fuchsia-500/45'
                          : 'bg-[#090c12] text-slate-400 border-[#1f293d] hover:text-slate-200'
                      }`}
                    >
                      {chunk[0]}–{chunk[chunk.length - 1]}
                    </button>
                  ))}
                </div>
              )}

              {loadingEps ? (
                <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin text-fuchsia-400" />
                  <span>Fetching episode list from ani-cli upstream index...</span>
                </div>
              ) : (
                <div className="grid grid-cols-6 sm:grid-cols-10 md:grid-cols-12 gap-1.5 max-h-44 overflow-y-auto pr-1">
                  {activeChunk.map((ep) => {
                    const isSelected = selectedEp === ep;
                    const isLastWatched = watchProgress?.lastEpisode === ep;
                    return (
                      <button
                        key={ep}
                        type="button"
                        onClick={() => void handleResolveEpisode(ep, audio)}
                        className={`h-8 rounded-lg text-xs font-mono font-semibold border transition flex items-center justify-center ${
                          isSelected
                            ? 'bg-gradient-to-r from-fuchsia-600 to-indigo-600 text-white border-fuchsia-400 shadow-sm'
                            : isLastWatched
                            ? 'bg-amber-500/15 text-amber-300 border-amber-500/40 hover:bg-amber-500/25'
                            : 'bg-[#090c12] text-slate-300 border-[#1f293d] hover:border-fuchsia-500/50 hover:text-white'
                        }`}
                      >
                        {ep}
                      </button>
                    );
                  })}
                </div>
              )}

              {epList?.note && (
                <div className="text-[11px] text-amber-300/90 flex items-center gap-1.5 pt-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{epList.note}</span>
                </div>
              )}
            </div>
          </div>

          {/* Resolved Stream Mirrors Panel */}
          <div className="p-3.5 rounded-2xl bg-[#121826] border border-[#1f293d] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-200 flex items-center gap-2">
                <Play className="w-3.5 h-3.5 text-emerald-400" />
                <span>
                  {selectedEp
                    ? `Streams for Episode ${selectedEp} (${audio.toUpperCase()})`
                    : 'Click an episode above to resolve playable streams'}
                </span>
              </h3>
              {selectedEp && !resolving && (
                <button
                  type="button"
                  onClick={() => void handleResolveEpisode(selectedEp, audio)}
                  className="px-2.5 py-1 rounded-lg bg-[#090c12] hover:bg-[#1a2235] text-slate-300 border border-[#1f293d] text-[11px] font-medium transition"
                >
                  Re-resolve
                </button>
              )}
            </div>

            {resolving ? (
              <div className="py-8 flex flex-col items-center justify-center gap-2 text-xs text-slate-400">
                <Loader2 className="w-5 h-5 animate-spin text-fuchsia-400" />
                <span>
                  Resolving direct MP4/HLS streams for Episode {selectedEp} ({audio.toUpperCase()})...
                </span>
              </div>
            ) : !resolveResult ? (
              <div className="py-5 text-center text-xs text-slate-500">
                Select any episode button above to fetch live stream links, open in{' '}
                <strong>{preferredPlayer || 'mpv'}</strong>, preview in-app, or queue in Aria2.
              </div>
            ) : resolveResult.sources.length === 0 ? (
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2.5 text-xs">
                <div className="flex items-start gap-2 text-amber-200">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    {resolveResult.note ||
                      'No direct mirrors returned for this episode right now.'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <code className="flex-1 min-w-[220px] px-2.5 py-1.5 rounded-lg bg-[#090c12] border border-[#1f293d] text-[11px] text-emerald-300 font-mono truncate">
                    {cliPreview}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyText(cliPreview, 'cli-fallback')}
                    className="px-2.5 py-1.5 rounded-lg bg-[#1a2234] hover:bg-[#232f47] text-slate-200 border border-[#2b3954] text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <Copy className="w-3 h-3" />
                    Copy Command
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onSearchInDiscover(`${anime.title} ${selectedEp}`);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <Search className="w-3 h-3" />
                    Search Torrents
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                {resolveResult.sources.map((src, idx) => (
                  <div
                    key={`${src.url}-${idx}`}
                    className="p-2.5 rounded-xl bg-[#090c12] border border-[#1f293d] hover:border-fuchsia-500/40 flex flex-wrap items-center justify-between gap-2 transition"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase bg-fuchsia-500/15 text-fuchsia-300 border border-fuchsia-500/35 shrink-0">
                        {src.quality}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono uppercase shrink-0 ${
                          src.type === 'mp4'
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                            : src.type === 'hls'
                            ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                            : 'bg-slate-700/60 text-slate-300 border border-slate-600'
                        }`}
                      >
                        {src.type}
                      </span>
                      <span className="text-xs font-semibold text-slate-200 truncate">
                        {src.provider}
                      </span>
                      {src.audioTracks && src.audioTracks.length > 1 && (
                        <span
                          className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0"
                          title={`Audio tracks: ${src.audioTracks.map((a) => a.label).join(', ')}`}
                        >
                          <Volume2 className="w-2.5 h-2.5" />
                          {src.audioTracks.length} Audio
                        </span>
                      )}
                      {src.subtitles && src.subtitles.length > 0 && (
                        <span
                          className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono bg-purple-500/15 text-purple-300 border border-purple-500/30 shrink-0"
                          title={`Available subtitles: ${src.subtitles.map((s) => s.label).join(', ')}`}
                        >
                          <Subtitles className="w-2.5 h-2.5" />
                          {src.subtitles
                            .slice(0, 3)
                            .map((s) => s.language.toUpperCase())
                            .join('·')}
                          {src.subtitles.length > 3 ? `+${src.subtitles.length - 3}` : ''}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {preferredPlayer && src.type !== 'embed' && (
                        <button
                          type="button"
                          disabled={launching === `${preferredPlayer}-${src.url}`}
                          onClick={() => void handlePlayExternal(src, preferredPlayer)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition"
                        >
                          <Play className="w-3 h-3" />
                          <span>Play ({preferredPlayer})</span>
                        </button>
                      )}
                      {tools?.vlc && preferredPlayer !== 'vlc' && src.type !== 'embed' && (
                        <button
                          type="button"
                          onClick={() => void handlePlayExternal(src, 'vlc')}
                          className="px-2 py-1 rounded-lg bg-[#161e2e] hover:bg-[#1f293d] text-slate-200 border border-[#25324a] text-[11px] font-medium transition"
                        >
                          VLC
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEmbeddedSource(src);
                          setShowTrailer(false);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-fuchsia-600/20 hover:bg-fuchsia-600/35 text-fuchsia-200 border border-fuchsia-500/40 text-[11px] font-semibold inline-flex items-center gap-1 transition"
                      >
                        <MonitorPlay className="w-3 h-3" />
                        <span>In-App</span>
                      </button>
                      {src.type === 'mp4' && (
                        <button
                          type="button"
                          onClick={() => void handleDownloadSource(src)}
                          className="px-2.5 py-1 rounded-lg bg-blue-600/20 hover:bg-blue-600/35 text-blue-200 border border-blue-500/40 text-[11px] font-semibold inline-flex items-center gap-1 transition"
                        >
                          <Download className="w-3 h-3" />
                          <span>Queue</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => copyText(src.url, src.url)}
                        className="p-1.5 rounded-lg bg-[#161e2e] hover:bg-[#1f293d] text-slate-300 border border-[#25324a] transition"
                        title="Copy direct stream URL"
                      >
                        {copiedKey === src.url ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void window.kinetix.openExternal(src.url)}
                        className="p-1.5 rounded-lg bg-[#161e2e] hover:bg-[#1f293d] text-slate-300 border border-[#25324a] transition"
                        title="Open link in browser"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
