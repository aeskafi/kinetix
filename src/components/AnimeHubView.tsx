import React, { useEffect, useRef, useState } from 'react';
import {
  Search,
  Sparkles,
  Star,
  Flame,
  Tv,
  Film,
  Radio,
  Trophy,
  RefreshCw,
  Loader2,
  Terminal,
  Play,
  X,
  Clock,
  CheckCircle2,
  History,
  Trash2,
} from 'lucide-react';
import type {
  AnimeAudioMode,
  AnimeCategory,
  AnimeTitleItem,
  AnimeToolInfo,
  AnimeWatchProgress,
  AppSettings,
} from '../types/ipc';
import { AnimeDetailModal } from './AnimeDetailModal';
import { PullToRefresh } from './PullToRefresh';

interface AnimeHubViewProps {
  settings: AppSettings;
  onDownloadStream: (url: string, fileName: string, title: string) => Promise<void>;
  onSearchInDiscover: (query: string) => void;
  onNotify: (title: string, subtitle?: string, type?: 'success' | 'error') => void;
}

const PROGRESS_STORAGE_KEY = 'kinetix_anime_watch_progress';

const ANIME_CATEGORIES: Array<{
  id: AnimeCategory;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'trending', label: 'Trending', icon: Flame },
  { id: 'airing', label: 'Airing Now', icon: Radio },
  { id: 'popular', label: 'Most Popular', icon: Sparkles },
  { id: 'top', label: 'Top Rated', icon: Trophy },
  { id: 'movies', label: 'Anime Movies', icon: Film },
];

const ANIME_GENRES = [
  'All',
  'Action',
  'Adventure',
  'Fantasy',
  'Sci-Fi',
  'Mystery',
  'Comedy',
  'Drama',
  'Romance',
  'Slice of Life',
  'Thriller',
  'Supernatural',
];

function loadWatchHistory(): AnimeWatchProgress[] {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const AnimeHubView: React.FC<AnimeHubViewProps> = ({
  settings,
  onDownloadStream,
  onSearchInDiscover,
  onNotify,
}) => {
  const [category, setCategory] = useState<AnimeCategory>('trending');
  const [genre, setGenre] = useState<string>('All');
  const [query, setQuery] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [items, setItems] = useState<AnimeTitleItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [tools, setTools] = useState<AnimeToolInfo | null>(null);
  const [installingCli, setInstallingCli] = useState(false);
  const [selectedAnime, setSelectedAnime] = useState<AnimeTitleItem | null>(null);
  const [spotlightIdx, setSpotlightIdx] = useState(0);
  const [watchHistory, setWatchHistory] = useState<AnimeWatchProgress[]>(loadWatchHistory);
  const [page, setPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const fetchFeed = async (
    cat: AnimeCategory,
    selectedGenre: string,
    forceRefresh = false
  ) => {
    if (forceRefresh) setRefreshing(true);
    else setLoading(true);
    setActiveQuery('');
    setPage(1);
    setHasMore(true);
    try {
      const results = await window.kinetix.anime.discover(
        cat,
        selectedGenre === 'All' ? undefined : selectedGenre,
        forceRefresh,
        1
      );
      setItems(results);
      setHasMore(results.length >= 20);
      setSpotlightIdx(0);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const loadMoreAnime = async () => {
    if (activeQuery || loading || loadingMore || !hasMore) return;
    const nextPage = page + 1;
    setLoadingMore(true);
    try {
      const more = await window.kinetix.anime.discover(
        category,
        genre === 'All' ? undefined : genre,
        false,
        nextPage
      );
      if (more.length === 0) {
        setHasMore(false);
        return;
      }
      setItems((prev) => {
        const seen = new Set(prev.map((it) => it.id));
        const fresh = more.filter((it) => {
          if (seen.has(it.id)) return false;
          seen.add(it.id);
          return true;
        });
        if (fresh.length === 0) {
          setHasMore(false);
          return prev;
        }
        return [...prev, ...fresh];
      });
      setPage(nextPage);
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el || activeQuery || !hasMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void loadMoreAnime();
        }
      },
      { rootMargin: '320px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [activeQuery, hasMore, page, loading, loadingMore, category, genre]);

  const runSearch = async (q: string, selectedGenre: string = genre) => {
    const trimmed = q.trim();
    if (!trimmed) {
      await fetchFeed(category, selectedGenre, false);
      return;
    }
    setLoading(true);
    setActiveQuery(trimmed);
    try {
      const results = await window.kinetix.anime.search(
        trimmed,
        selectedGenre === 'All' ? undefined : selectedGenre
      );
      setItems(results);
    } finally {
      setLoading(false);
    }
  };

  const handleInstallAniCli = async () => {
    setInstallingCli(true);
    try {
      const res = await window.kinetix.anime.installAniCli();
      onNotify(
        res.ok ? 'ani-cli Ready' : 'Install Note',
        res.message,
        res.ok ? 'success' : 'error'
      );
      const updated = await window.kinetix.anime.detectTools();
      setTools(updated);
    } finally {
      setInstallingCli(false);
    }
  };

  useEffect(() => {
    void window.kinetix.anime.detectTools().then(setTools);
    void fetchFeed('trending', 'All', false);
  }, []);

  const handleCategoryChange = (cat: AnimeCategory) => {
    setCategory(cat);
    setQuery('');
    void fetchFeed(cat, genre, false);
  };

  const handleGenreChange = (nextGenre: string) => {
    setGenre(nextGenre);
    if (activeQuery) {
      void runSearch(activeQuery, nextGenre);
    } else {
      void fetchFeed(category, nextGenre, false);
    }
  };

  const handleRecordProgress = (
    anime: AnimeTitleItem,
    episode: string,
    audio: AnimeAudioMode
  ) => {
    setWatchHistory((prev) => {
      const entry: AnimeWatchProgress = {
        animeId: anime.id,
        title: anime.title,
        posterUrl: anime.posterUrl,
        lastEpisode: episode,
        totalEpisodes: anime.episodes,
        audio,
        updatedAt: Date.now(),
      };
      const next = [entry, ...prev.filter((p) => p.animeId !== anime.id)].slice(0, 10);
      try {
        localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota
      }
      return next;
    });
  };

  const handleClearHistory = () => {
    setWatchHistory([]);
    try {
      localStorage.removeItem(PROGRESS_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const openFromHistory = async (entry: AnimeWatchProgress) => {
    const existing = items.find((i) => i.id === entry.animeId);
    if (existing) {
      setSelectedAnime(existing);
      return;
    }
    const found = await window.kinetix.anime.search(entry.title);
    const match = found.find((i) => i.id === entry.animeId) || found[0];
    if (match) {
      setSelectedAnime(match);
    } else {
      onNotify('Anime not found', `Try searching “${entry.title}” above.`, 'error');
    }
  };

  const spotlightPool = !activeQuery ? items.slice(0, 5) : [];
  const spotlight =
    spotlightPool[spotlightIdx % Math.max(1, spotlightPool.length)] || null;

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-[#090c12]">
      {/* Header & Search Panel */}
      <div className="px-3 sm:px-4 py-2.5 sm:py-3 bg-[#101520] border-b border-[#1f293d] flex flex-col gap-2 shrink-0">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runSearch(query);
          }}
          className="flex items-center gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-fuchsia-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search anime (Frieren, One Piece, Ghibli...)"
              className="w-full pl-10 pr-10 py-2 sm:py-2.5 bg-[#090c12] border border-[#1f293d] focus:border-fuchsia-500 focus:ring-2 focus:ring-fuchsia-500/15 rounded-xl text-xs sm:text-sm text-slate-100 placeholder-slate-500 outline-none transition"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  void fetchFeed(category, genre, false);
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-white hover:bg-[#161e2e]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="px-4 lg:px-5 py-2.5 bg-gradient-to-r from-fuchsia-600 to-indigo-600 hover:from-fuchsia-500 hover:to-indigo-500 disabled:opacity-50 text-white text-xs font-semibold rounded-xl flex items-center gap-2 shadow-sm shrink-0 transition"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Search className="w-4 h-4" />
            )}
            <span>Search Anime</span>
          </button>

          <button
            type="button"
            disabled={refreshing || loading}
            onClick={() => void fetchFeed(category, genre, true)}
            className="hidden md:flex px-3 py-2.5 bg-[#141a28] hover:bg-[#1c2538] disabled:opacity-50 text-slate-200 border border-[#1f293d] rounded-xl text-xs font-medium items-center gap-1.5 shrink-0 transition"
            title="Refresh live anime catalog from AniList / Jikan"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-fuchsia-400 ${refreshing ? 'animate-spin' : ''}`}
            />
            <span className="hidden lg:inline">Refresh</span>
          </button>
        </form>

        {/* Category Tabs (single-row swipe carousel on mobile) + Desktop CLI Tools Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center bg-[#090c12] p-0.5 rounded-lg border border-[#1f293d] flex-nowrap overflow-x-auto no-scrollbar max-w-full">
            {ANIME_CATEGORIES.map((tab) => {
              const Icon = tab.icon;
              const active = !activeQuery && category === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleCategoryChange(tab.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition ${
                    active
                      ? 'bg-fuchsia-600/25 text-fuchsia-200 border border-fuchsia-500/45'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {tools && (
            <div
              className="hidden md:flex flex-wrap items-center gap-1.5 text-[10px] font-mono"
              title="Detected local CLI tools & players for ani-cli-style streaming"
            >
              <span className="text-slate-500 inline-flex items-center gap-1 mr-0.5">
                <Terminal className="w-3 h-3" />
                CLI:
              </span>
              {[
                { label: 'ani-cli', ok: tools.aniCli },
                { label: 'mpv', ok: tools.mpv },
                { label: 'vlc', ok: tools.vlc },
                { label: 'ffplay', ok: tools.ffplay },
                { label: 'yt-dlp', ok: tools.ytDlp },
              ].map((t) => (
                <span
                  key={t.label}
                  className={`px-1.5 py-0.5 rounded border inline-flex items-center gap-1 ${
                    t.ok
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                      : 'bg-[#090c12] text-slate-500 border-[#1f293d]'
                  }`}
                >
                  {t.ok && <CheckCircle2 className="w-2.5 h-2.5" />}
                  {t.label}
                </span>
              ))}
              {!tools.aniCli && (
                <button
                  type="button"
                  disabled={installingCli}
                  onClick={() => void handleInstallAniCli()}
                  className="px-2 py-0.5 rounded border bg-fuchsia-600/20 hover:bg-fuchsia-600/35 text-fuchsia-200 border-fuchsia-500/40 font-semibold inline-flex items-center gap-1 transition"
                  title="Download latest pystardust/ani-cli into ~/.local/bin/ani-cli"
                >
                  {installingCli && <Loader2 className="w-2.5 h-2.5 animate-spin" />}
                  <span>{installingCli ? 'Installing...' : 'Install ani-cli'}</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Genre Chips */}
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
          {ANIME_GENRES.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => handleGenreChange(g)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-medium shrink-0 border transition ${
                genre === g
                  ? 'bg-indigo-600/30 text-indigo-200 border-indigo-500/50'
                  : 'bg-[#090c12] text-slate-400 border-[#1f293d] hover:text-slate-200'
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Body */}
      <PullToRefresh
        onRefresh={() => fetchFeed(category, genre, true)}
        refreshing={refreshing}
        disabled={loading}
        accent="fuchsia"
        className="flex-1 overflow-y-auto p-3 pb-6 lg:p-4 space-y-4"
      >
        {/* Featured Anime Spotlight */}
        {!loading && spotlight && (
          <div className="relative rounded-2xl overflow-hidden border border-[#2a2948] bg-[#0e1222] shadow-lg">
            {spotlight.bannerUrl && (
              <img
                src={spotlight.bannerUrl}
                alt=""
                className="absolute inset-0 w-full h-full object-cover opacity-30 pointer-events-none"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-r from-[#090b16] via-[#090b16]/88 to-[#090b16]/35 pointer-events-none" />
            <div className="relative z-10 p-4 sm:p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div className="flex items-start gap-4 min-w-0 flex-1">
                {spotlight.posterUrl && (
                  <img
                    src={spotlight.posterUrl}
                    alt={spotlight.title}
                    className="w-16 h-24 sm:w-20 sm:h-28 rounded-xl object-cover border border-white/15 shadow-xl shrink-0"
                  />
                )}
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/40">
                      <Sparkles className="w-3 h-3" />
                      Anime Spotlight
                    </span>
                    {spotlight.rating > 0 && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/35 tabular-nums">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                        {spotlight.rating.toFixed(1)}
                      </span>
                    )}
                    {spotlight.episodes && (
                      <span className="text-xs font-mono text-slate-300">
                        {spotlight.episodes} eps
                      </span>
                    )}
                    {spotlight.studios[0] && (
                      <span className="text-xs text-cyan-300">{spotlight.studios[0]}</span>
                    )}
                  </div>
                  <h2 className="font-display text-lg sm:text-xl font-extrabold text-white tracking-tight truncate">
                    {spotlight.title}
                  </h2>
                  <p className="text-xs sm:text-[13px] text-slate-300 line-clamp-2 max-w-2xl leading-relaxed">
                    {spotlight.synopsis}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setSelectedAnime(spotlight)}
                      className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-fuchsia-600 to-indigo-600 hover:from-fuchsia-500 hover:to-indigo-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-md transition"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Browse Episodes & Watch</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSearchInDiscover(spotlight.title)}
                      className="px-3 py-2 rounded-xl bg-[#161e2e]/90 hover:bg-[#1f293d] text-slate-200 border border-[#2a3954] text-xs font-semibold transition"
                    >
                      Find Torrents
                    </button>
                  </div>
                </div>
              </div>

              {spotlightPool.length > 1 && (
                <div className="flex md:flex-col items-center gap-1.5 shrink-0 self-end md:self-center">
                  {spotlightPool.map((sp, idx) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => setSpotlightIdx(idx)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition max-w-[160px] truncate text-left ${
                        idx === spotlightIdx % spotlightPool.length
                          ? 'bg-fuchsia-600/30 text-white border-fuchsia-400/60'
                          : 'bg-[#0b101a]/75 text-slate-400 border-[#1f293d] hover:text-slate-200'
                      }`}
                    >
                      {sp.title}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Continue Watching Shelf */}
        {watchHistory.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-xs font-bold text-slate-200 inline-flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-amber-400" />
                Continue Watching
              </h3>
              <button
                type="button"
                onClick={handleClearHistory}
                className="text-[11px] text-slate-500 hover:text-red-300 inline-flex items-center gap-1 transition"
              >
                <Trash2 className="w-3 h-3" />
                Clear
              </button>
            </div>
            <div className="flex gap-2.5 overflow-x-auto pb-1">
              {watchHistory.map((h) => (
                <button
                  key={h.animeId}
                  type="button"
                  onClick={() => void openFromHistory(h)}
                  className="w-56 shrink-0 p-2 rounded-xl bg-[#101520] hover:bg-[#171f31] border border-[#1f293d] hover:border-amber-500/40 flex items-center gap-2.5 text-left transition"
                >
                  {h.posterUrl && (
                    <img
                      src={h.posterUrl}
                      alt={h.title}
                      className="w-10 h-14 rounded-lg object-cover shrink-0 border border-white/10"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-slate-100 truncate">
                      {h.title}
                    </div>
                    <div className="text-[11px] font-mono text-amber-300 mt-0.5">
                      Ep {h.lastEpisode}
                      {h.totalEpisodes ? ` / ${h.totalEpisodes}` : ''} •{' '}
                      {h.audio.toUpperCase()}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Results Status Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <span className="font-display font-semibold text-slate-200">
              {activeQuery
                ? `Search Results for “${activeQuery}”`
                : ANIME_CATEGORIES.find((c) => c.id === category)?.label || 'Anime'}
              {genre !== 'All' ? ` • ${genre}` : ''}
            </span>
            <span className="px-2 py-0.5 rounded-md text-[11px] font-mono bg-[#101520] border border-[#1f293d] text-slate-300 tabular-nums">
              {items.length} titles
            </span>
          </div>
          <span className="text-[11px] text-slate-500">
            Metadata: AniList GraphQL • Jikan MAL fallback | Resolver: ani-cli / AllAnime • mpv
          </span>
        </div>

        {/* Anime Poster Grid */}
        {loading ? (
          <div className="h-64 flex flex-col items-center justify-center gap-3 bg-[#101520]/60 border border-[#1f293d] rounded-2xl">
            <Loader2 className="w-7 h-7 animate-spin text-fuchsia-400" />
            <div className="text-xs text-slate-400">
              Loading live anime catalog from AniList...
            </div>
          </div>
        ) : items.length === 0 ? (
          <div className="h-56 flex flex-col items-center justify-center gap-2 bg-[#101520]/60 border border-[#1f293d] rounded-2xl text-center p-6">
            <Tv className="w-8 h-8 text-slate-600" />
            <div className="text-sm font-semibold text-slate-300">No anime found</div>
            <p className="text-xs text-slate-500">
              Try another search term or switch the genre chip to “All”.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
            {items.map((anime) => {
              const progress = watchHistory.find((h) => h.animeId === anime.id);
              return (
                <button
                  key={anime.id}
                  type="button"
                  onClick={() => setSelectedAnime(anime)}
                  className="group bg-[#101520] hover:bg-[#151c2c] border border-[#1f293d] hover:border-fuchsia-500/50 rounded-2xl overflow-hidden flex flex-col text-left transition shadow-sm"
                >
                  <div className="relative aspect-[2/3] w-full bg-[#0b0f18] overflow-hidden">
                    {anime.posterUrl ? (
                      <img
                        src={anime.posterUrl}
                        alt={anime.title}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-600">
                        <Tv className="w-8 h-8" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-80" />

                    {/* Score Badge */}
                    {anime.rating > 0 && (
                      <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-black/75 text-amber-300 border border-amber-500/40 inline-flex items-center gap-0.5 backdrop-blur-sm tabular-nums">
                        <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                        {anime.rating.toFixed(1)}
                      </span>
                    )}

                    {/* Format Badge */}
                    <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md text-[9px] font-mono font-bold uppercase bg-black/75 text-slate-200 border border-white/15 backdrop-blur-sm">
                      {anime.format}
                    </span>

                    {/* Hover Play Overlay */}
                    <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 bg-black/35 transition-opacity">
                      <span className="w-11 h-11 rounded-full bg-fuchsia-600/90 text-white flex items-center justify-center shadow-lg">
                        <Play className="w-5 h-5 fill-white ml-0.5" />
                      </span>
                    </div>

                    {/* Bottom Meta Strip */}
                    <div className="absolute inset-x-2 bottom-2 flex items-center justify-between text-[10px] font-mono text-white">
                      <span className="px-1.5 py-0.5 rounded bg-black/70 border border-white/10">
                        {anime.episodes ? `${anime.episodes} EP` : anime.status === 'RELEASING' ? 'Airing' : '—'}
                      </span>
                      {progress && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/85 text-black font-bold">
                          Ep {progress.lastEpisode}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="p-2.5 space-y-1 flex-1 flex flex-col justify-between">
                    <div className="text-xs font-bold text-slate-100 line-clamp-2 leading-snug group-hover:text-fuchsia-200 transition-colors">
                      {anime.title}
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-400 pt-0.5">
                      <span className="truncate">{anime.genres[0] || 'Anime'}</span>
                      <span className="font-mono shrink-0 ml-1 inline-flex items-center gap-0.5">
                        {anime.year > 0 ? (
                          anime.year
                        ) : (
                          <>
                            <Clock className="w-2.5 h-2.5" /> Soon
                          </>
                        )}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
        {!activeQuery && items.length > 0 && (
          <div ref={loadMoreRef} className="py-5 flex flex-col items-center justify-center gap-2">
            {loadingMore ? (
              <div className="inline-flex items-center gap-2 text-xs text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin text-fuchsia-400" />
                <span>Loading more anime...</span>
              </div>
            ) : hasMore ? (
              <button
                type="button"
                onClick={() => void loadMoreAnime()}
                className="px-4 py-2 rounded-xl bg-[#141a28] hover:bg-[#1c2538] border border-[#1f293d] text-xs font-medium text-slate-200 transition"
              >
                Load More
              </button>
            ) : (
              <span className="text-[11px] text-slate-500">You&apos;ve reached the end</span>
            )}
          </div>
        )}
      </PullToRefresh>

      {/* Episode Browser, ani-cli Resolver & Player Modal */}
      <AnimeDetailModal
        anime={selectedAnime}
        settings={settings}
        tools={tools}
        watchProgress={
          selectedAnime
            ? watchHistory.find((h) => h.animeId === selectedAnime.id) || null
            : null
        }
        onClose={() => setSelectedAnime(null)}
        onRecordProgress={handleRecordProgress}
        onDownloadStream={onDownloadStream}
        onSearchInDiscover={onSearchInDiscover}
        onNotify={onNotify}
      />
    </div>
  );
};
