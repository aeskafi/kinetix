import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  Star,
  ChevronDown,
  ChevronUp,
  Download,
  Zap,
  Subtitles,
  Users,
  HardDrive,
  Film,
  Tv,
  Link2,
  Loader2,
  Check,
  Copy,
  X,
  SlidersHorizontal,
  Sparkles,
  Globe2,
  Languages,
  RefreshCw,
} from 'lucide-react';
import type {
  AppSettings,
  MediaRelease,
  MediaSearchItem,
  ReleaseQuality,
} from '../types/ipc';

interface SearchDiscoveryViewProps {
  settings: AppSettings;
  searchInputRef?: React.RefObject<HTMLInputElement>;
  onStartDownload: (
    item: MediaSearchItem,
    release: MediaRelease,
    autoSubs: boolean,
    useDebrid?: boolean
  ) => Promise<void>;
  onOpenQueue?: () => void;
  onPreviewSubtitles: (imdbId: string, releaseTitle: string) => void;
}

type CategoryTab = 'all' | 'iranian' | 'international' | 'movie' | 'series';

const QUICK_SUGGESTIONS = [
  { label: 'Dune: Part Two', query: 'Dune: Part Two' },
  { label: 'Oppenheimer', query: 'Oppenheimer' },
  { label: 'پایتخت (Paytakht)', query: 'پایتخت' },
  { label: 'متری شیش و نیم', query: 'متری شیش و نیم' },
  { label: 'جدایی نادر از سیمین', query: 'جدایی نادر از سیمین' },
  { label: 'Squid Game', query: 'Squid Game' },
];

export const SearchDiscoveryView: React.FC<SearchDiscoveryViewProps> = ({
  settings,
  searchInputRef,
  onStartDownload,
  onOpenQueue,
  onPreviewSubtitles,
}) => {
  const localInputRef = useRef<HTMLInputElement>(null);
  const inputRef = searchInputRef || localInputRef;

  const [query, setQuery] = useState('');
  const [items, setItems] = useState<MediaSearchItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [autoSubState, setAutoSubState] = useState<Record<string, boolean>>({});
  const [sortBy, setSortBy] = useState<'quality' | 'seeds' | 'size'>('quality');
  const [categoryTab, setCategoryTab] = useState<CategoryTab>('all');
  const [qualityFilter, setQualityFilter] = useState<'all' | ReleaseQuality>('all');
  const [busyReleaseId, setBusyReleaseId] = useState<string | null>(null);
  const [queuedReleaseIds, setQueuedReleaseIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [recentQueries, setRecentQueries] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('kinetix_recent_searches');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const saveRecentQuery = (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || trimmed.length < 2) return;
    setRecentQueries((prev) => {
      const next = [
        trimmed,
        ...prev.filter((x) => x.toLowerCase() !== trimmed.toLowerCase()),
      ].slice(0, 6);
      try {
        localStorage.setItem('kinetix_recent_searches', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Per-Series Season & Episode selection state
  const [seriesSelection, setSeriesSelection] = useState<
    Record<string, { season: number; episode: number; loading: boolean }>
  >({});

  const performSearch = async (q: string) => {
    setLoading(true);
    if (q.trim()) {
      saveRecentQuery(q);
    }
    try {
      const results = await window.kinetix.searchMedia(q);
      setItems(results);
      if (results.length > 0) {
        const initialExpand: Record<string, boolean> = {};
        results.slice(0, 4).forEach((it) => {
          initialExpand[it.id] = true;
        });
        setExpandedIds(initialExpand);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void performSearch('');
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void performSearch(query);
  };

  const handleQuickTag = (term: string) => {
    setQuery(term);
    void performSearch(term);
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const getAutoSubForRelease = (relId: string): boolean => {
    return autoSubState[relId] ?? settings.autoDownloadSubtitles;
  };

  const toggleAutoSubForRelease = (relId: string) => {
    setAutoSubState((prev) => ({
      ...prev,
      [relId]: !getAutoSubForRelease(relId),
    }));
  };

  const handleCopyMagnet = (rel: MediaRelease) => {
    const link = rel.magnetUri || rel.directUrl || rel.torrentUrl;
    if (!link) return;
    void navigator.clipboard.writeText(link);
    setCopiedId(rel.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const getSeriesEpState = (itemId: string) => {
    return seriesSelection[itemId] || { season: 1, episode: 1, loading: false };
  };

  const handleLoadEpisodeReleases = async (
    item: MediaSearchItem,
    season: number,
    episode: number
  ) => {
    setSeriesSelection((prev) => ({
      ...prev,
      [item.id]: { season, episode, loading: true },
    }));
    try {
      const epReleases = await window.kinetix.fetchEpisodeReleases(
        item.imdbId,
        season,
        episode
      );
      if (epReleases.length > 0) {
        setItems((prev) =>
          prev.map((it) =>
            it.id === item.id ? { ...it, releases: epReleases } : it
          )
        );
      }
    } finally {
      setSeriesSelection((prev) => ({
        ...prev,
        [item.id]: { season, episode, loading: false },
      }));
    }
  };

  const filterAndSortReleases = (releases: MediaRelease[]): MediaRelease[] => {
    const qualityWeight: Record<string, number> = {
      '2160p': 4,
      '1080p': 3,
      '720p': 2,
      '480p': 1,
      Unknown: 0,
    };

    const filtered =
      qualityFilter === 'all'
        ? releases
        : releases.filter((r) => r.quality === qualityFilter);

    return [...filtered].sort((a, b) => {
      if (sortBy === 'seeds') return b.seeds - a.seeds;
      if (sortBy === 'size') return b.sizeBytes - a.sizeBytes;
      const qDiff = (qualityWeight[b.quality] || 0) - (qualityWeight[a.quality] || 0);
      return qDiff !== 0 ? qDiff : b.seeds - a.seeds;
    });
  };

  const handleTriggerDownload = async (
    item: MediaSearchItem,
    release: MediaRelease,
    useDebrid = false
  ) => {
    setBusyReleaseId(`${release.id}-${useDebrid ? 'debrid' : 'torrent'}`);
    try {
      await onStartDownload(item, release, getAutoSubForRelease(release.id), useDebrid);
      setQueuedReleaseIds((prev) => ({ ...prev, [release.id]: true }));
    } finally {
      setBusyReleaseId(null);
    }
  };

  const visibleItems = items.filter((item) => {
    if (categoryTab === 'iranian') {
      const isIranian =
        item.region === 'iranian' ||
        item.genres.some((g) => /iranian|persian/i.test(g)) ||
        (item.language && /persian|فارسی/i.test(item.language));
      if (!isIranian) return false;
    } else if (categoryTab === 'international') {
      const isWorld =
        item.region === 'international' ||
        item.region === 'iranian' ||
        item.genres.some((g) => /korean|japanese|german|anime|iranian/i.test(g));
      if (!isWorld) return false;
    } else if (categoryTab === 'movie' && item.type !== 'movie') {
      return false;
    } else if (categoryTab === 'series' && item.type !== 'series') {
      return false;
    }

    if (qualityFilter !== 'all') {
      return item.releases.some((r) => r.quality === qualityFilter);
    }
    return true;
  });

  const iranianCount = items.filter(
    (it) =>
      it.region === 'iranian' ||
      it.genres.some((g) => /iranian|persian/i.test(g))
  ).length;

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-[#090c12]">
      {/* Top Search & Bilingual Discovery Control Panel */}
      <div className="px-4 py-3 bg-[#101520] border-b border-[#1f293d] flex flex-col gap-2.5 shrink-0">
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search Global, Iranian (پایتخت، متری شیش و نیم، جدایی نادر از سیمین) or World Cinema / paste HTTP or Magnet link... (Ctrl+K)"
              className="w-full pl-10 pr-20 py-2.5 bg-[#090c12] border border-[#1f293d] focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 rounded-xl text-xs sm:text-sm text-slate-100 placeholder-slate-500 outline-none transition"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  void performSearch('');
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-white hover:bg-[#161e2e]"
                title="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="px-4 lg:px-5 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-50 text-white text-xs font-semibold rounded-xl flex items-center gap-2 shadow-sm shadow-blue-900/30 shrink-0 transition"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Search className="w-4 h-4" />
            )}
            <span>Search</span>
            <span className="hidden sm:inline">& Probe</span>
          </button>
        </form>

        {/* Responsive Filter Bar: Region/Language Tabs, Quality Pills & Sort */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Region & Media Category Tabs */}
            <div className="flex items-center bg-[#090c12] p-0.5 rounded-lg border border-[#1f293d] flex-wrap">
              {(
                [
                  { id: 'all', label: 'All Global' },
                  {
                    id: 'iranian',
                    label: `Iranian Cinema & TV (ایرانی${
                      iranianCount > 0 ? ` • ${iranianCount}` : ''
                    })`,
                  },
                  { id: 'international', label: 'World & Anime' },
                  { id: 'movie', label: 'Movies' },
                  { id: 'series', label: 'TV Series' },
                ] as Array<{ id: CategoryTab; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategoryTab(tab.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition ${
                    categoryTab === tab.id
                      ? tab.id === 'iranian'
                        ? 'bg-emerald-600/25 text-emerald-300 border border-emerald-500/40'
                        : 'bg-blue-600/25 text-blue-300 border border-blue-500/40'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Quality Filter Pills */}
            <div className="flex items-center bg-[#090c12] p-0.5 rounded-lg border border-[#1f293d]">
              {(['all', '2160p', '1080p', '720p'] as const).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setQualityFilter(q)}
                  className={`px-2 py-1 rounded-md text-[11px] font-mono font-medium transition ${
                    qualityFilter === q
                      ? 'bg-indigo-600/25 text-indigo-200 border border-indigo-500/40'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {q === 'all' ? 'Any Res' : q === '2160p' ? '4K UHD' : q}
                </button>
              ))}
            </div>

            {/* Quick Bilingual Search Suggestions & Recent Searches */}
            <div className="hidden 2xl:flex items-center gap-1 pl-1">
              <span className="text-[11px] text-slate-500 flex items-center gap-1 mr-0.5">
                <Sparkles className="w-3 h-3 text-blue-400" />
                {recentQueries.length > 0 ? 'Recent:' : 'Quick:'}
              </span>
              {(recentQueries.length > 0
                ? recentQueries.map((rq) => ({ label: rq, query: rq }))
                : QUICK_SUGGESTIONS
              ).map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => handleQuickTag(s.query)}
                  className="px-2 py-0.5 rounded-md text-[11px] bg-[#141a28] hover:bg-[#1c2538] text-slate-300 border border-[#1f293d] transition"
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* Sort Controls */}
          <div className="flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
            <span className="text-slate-500 hidden sm:inline">Sort:</span>
            {(['quality', 'seeds', 'size'] as const).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setSortBy(key)}
                className={`px-2 py-1 rounded-md text-[11px] font-medium transition ${
                  sortBy === key
                    ? 'bg-blue-600/20 text-blue-300 border border-blue-500/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {key === 'quality' ? 'Resolution' : key === 'seeds' ? 'Seeders' : 'Size'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Media Cards & Expandable Release Tables */}
      <div className="flex-1 overflow-y-auto p-3 lg:p-4 space-y-3.5">
        {visibleItems.length === 0 ? (
          <div className="h-64 flex flex-col items-center justify-center text-center p-6 bg-[#101520]/60 border border-[#1f293d] rounded-2xl">
            <Globe2 className="w-8 h-8 text-slate-600 mb-2" />
            <div className="text-sm font-semibold text-slate-300">
              No releases match the active filter
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Try switching to "All Global" or "Any Res", or search in English or Persian
              (فارسی).
            </p>
          </div>
        ) : (
          visibleItems.map((item) => {
            const isExpanded = Boolean(expandedIds[item.id]);
            const sortedReleases = filterAndSortReleases(item.releases);
            const topSeeds = Math.max(...item.releases.map((r) => r.seeds), 0);
            const epState = getSeriesEpState(item.id);
            const maxSeasons = item.totalSeasons || 5;

            return (
              <div
                key={item.id}
                className="bg-[#101520] border border-[#1f293d] hover:border-[#2c3a57] rounded-2xl overflow-hidden shadow-sm transition"
              >
                {/* Card Header */}
                <div
                  onClick={() => toggleExpand(item.id)}
                  className="p-3.5 lg:p-4 flex items-start gap-3.5 lg:gap-4 cursor-pointer select-none"
                >
                  {/* Poster Thumbnail */}
                  <div className="w-16 h-24 sm:w-20 sm:h-28 rounded-xl bg-gradient-to-br from-[#161e2e] to-[#0d121c] border border-[#232f46] overflow-hidden shrink-0 flex items-center justify-center shadow-inner">
                    {item.posterUrl ? (
                      <img
                        src={item.posterUrl}
                        alt={item.title}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = 'none';
                        }}
                      />
                    ) : item.type === 'series' ? (
                      <Tv className="w-7 h-7 text-indigo-400/70" />
                    ) : item.type === 'direct' ? (
                      <Link2 className="w-7 h-7 text-blue-400" />
                    ) : (
                      <Film className="w-7 h-7 text-blue-400/70" />
                    )}
                  </div>

                  {/* Title, Native Persian/International Title, Metadata & Synopsis */}
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm sm:text-base font-bold text-white truncate">
                          {item.title}
                        </h3>
                        {item.nativeTitle && (
                          <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                            {item.nativeTitle}
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-md text-xs font-mono bg-[#161e2e] text-slate-300 border border-[#232f46]">
                          {item.year}
                        </span>
                        <span className="flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30 tabular-nums">
                          <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                          {item.rating.toFixed(1)}
                        </span>
                        {item.language && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] bg-purple-500/15 text-purple-300 border border-purple-500/30">
                            <Languages className="w-3 h-3" />
                            {item.language}
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-mono bg-blue-500/10 text-blue-400 border border-blue-500/25">
                          {item.imdbId}
                        </span>
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-mono uppercase bg-slate-800/90 text-slate-300">
                          {item.type}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-mono text-emerald-400 bg-emerald-500/10 px-2 py-1 rounded-lg border border-emerald-500/25 tabular-nums">
                          <Users className="w-3 h-3" />
                          Up to {topSeeds} seeds
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleExpand(item.id);
                          }}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#161e2e] hover:bg-[#1e293f] text-xs font-semibold text-slate-200 border border-[#25324a] transition"
                        >
                          <span>{sortedReleases.length} Releases</span>
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <p className="text-xs text-slate-400 mt-1.5 line-clamp-2 leading-relaxed">
                      {item.synopsis}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 mt-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {item.genres.map((g) => (
                          <span
                            key={g}
                            className="px-2 py-0.5 rounded-md text-[11px] bg-[#090c12] text-slate-400 border border-[#1f293d]"
                          >
                            {g}
                          </span>
                        ))}
                      </div>

                      {/* Interactive TV Series Season & Episode Picker */}
                      {item.type === 'series' && item.imdbId.startsWith('tt') && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="flex items-center gap-1.5 bg-[#090c12] px-2.5 py-1 rounded-xl border border-[#1f293d] text-xs"
                        >
                          <Tv className="w-3.5 h-3.5 text-indigo-400" />
                          <span className="text-[11px] text-slate-400">Episode:</span>
                          <select
                            value={epState.season}
                            onChange={(e) => {
                              const nextS = Number(e.target.value);
                              void handleLoadEpisodeReleases(item, nextS, epState.episode);
                            }}
                            className="bg-[#141a28] border border-[#232f46] rounded-md px-1.5 py-0.5 text-[11px] font-mono text-slate-200 outline-none"
                          >
                            {Array.from({ length: maxSeasons }, (_, i) => i + 1).map((s) => (
                              <option key={s} value={s}>
                                S{String(s).padStart(2, '0')}
                              </option>
                            ))}
                          </select>

                          <select
                            value={epState.episode}
                            onChange={(e) => {
                              const nextE = Number(e.target.value);
                              void handleLoadEpisodeReleases(item, epState.season, nextE);
                            }}
                            className="bg-[#141a28] border border-[#232f46] rounded-md px-1.5 py-0.5 text-[11px] font-mono text-slate-200 outline-none"
                          >
                            {Array.from({ length: 16 }, (_, i) => i + 1).map((ep) => (
                              <option key={ep} value={ep}>
                                E{String(ep).padStart(2, '0')}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            disabled={epState.loading}
                            onClick={() =>
                              void handleLoadEpisodeReleases(
                                item,
                                epState.season,
                                epState.episode
                              )
                            }
                            className="px-2 py-0.5 rounded-md bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-200 border border-indigo-500/40 text-[11px] font-medium flex items-center gap-1 transition"
                            title="Load streams for selected Season & Episode"
                          >
                            {epState.loading ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <RefreshCw className="w-3 h-3" />
                            )}
                            <span>Load</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Expandable Responsive Release Table */}
                {isExpanded && (
                  <div className="border-t border-[#1f293d] bg-[#0b0f17] overflow-x-auto">
                    <table className="w-full min-w-[760px] text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#1f293d] text-[10px] font-bold uppercase tracking-wider text-slate-400 bg-[#101520]/80">
                          <th className="py-2.5 px-4">Release Name & Group</th>
                          <th className="py-2.5 px-2.5">Resolution</th>
                          <th className="py-2.5 px-2.5">Source</th>
                          <th className="py-2.5 px-2.5">Size</th>
                          <th className="py-2.5 px-2.5">Health / Seeds</th>
                          <th className="py-2.5 px-2.5">Auto-Subtitles</th>
                          <th className="py-2.5 px-4 text-right sticky right-0 bg-[#101520]">
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#161f30] text-xs">
                        {sortedReleases.map((rel) => {
                          const autoSub = getAutoSubForRelease(rel.id);
                          const is4K = rel.quality === '2160p';
                          const is1080 = rel.quality === '1080p';
                          const isCopied = copiedId === rel.id;

                          return (
                            <tr
                              key={rel.id}
                              className="hover:bg-[#141c2c] transition group"
                            >
                              <td className="py-2.5 px-4 font-mono text-xs text-slate-200">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span
                                    className="truncate max-w-[260px] lg:max-w-md xl:max-w-lg font-medium"
                                    title={rel.title}
                                  >
                                    {rel.title}
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded text-[10px] bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                                    {rel.releaseGroup}
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-800/90 text-slate-400">
                                    {rel.tracker || rel.provider}
                                  </span>
                                </div>
                              </td>

                              <td className="py-2.5 px-2.5 whitespace-nowrap">
                                <span
                                  className={`px-2 py-0.5 rounded-md font-mono text-[11px] font-bold ${
                                    is4K
                                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                      : is1080
                                      ? 'bg-blue-500/20 text-blue-300 border border-blue-500/40'
                                      : 'bg-slate-700/50 text-slate-300 border border-slate-600'
                                  }`}
                                >
                                  {rel.quality === '2160p' ? '4K 2160p' : rel.quality}
                                </span>
                              </td>

                              <td className="py-2.5 px-2.5 whitespace-nowrap">
                                <span className="px-2 py-0.5 rounded-md text-[11px] bg-[#161e2e] text-slate-300 border border-[#232f46]">
                                  {rel.source}
                                </span>
                              </td>

                              <td className="py-2.5 px-2.5 font-mono text-slate-300 whitespace-nowrap tabular-nums">
                                <span className="inline-flex items-center gap-1">
                                  <HardDrive className="w-3.5 h-3.5 text-slate-500" />
                                  {rel.sizeFormatted}
                                </span>
                              </td>

                              <td className="py-2.5 px-2.5 font-mono whitespace-nowrap tabular-nums">
                                <div className="inline-flex items-center gap-1.5">
                                  <Users className="w-3.5 h-3.5 text-emerald-400" />
                                  <span className="text-emerald-400 font-semibold">
                                    {rel.seeds}
                                  </span>
                                  <span className="text-slate-500">/ {rel.peers}</span>
                                </div>
                              </td>

                              <td className="py-2.5 px-2.5 whitespace-nowrap">
                                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                                  <input
                                    type="checkbox"
                                    checked={autoSub}
                                    onChange={() => toggleAutoSubForRelease(rel.id)}
                                    className="rounded border-slate-600 bg-[#090c12] text-purple-600 focus:ring-0"
                                  />
                                  <span className="text-[11px] text-purple-300 font-medium">
                                    {settings.preferredSubtitleLanguages
                                      .map((l) => l.toUpperCase())
                                      .join('+')}
                                  </span>
                                </label>
                              </td>

                              <td className="py-2.5 px-4 text-right whitespace-nowrap sticky right-0 bg-[#0b0f17]/95 group-hover:bg-[#141c2c]/95 backdrop-blur-sm">
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => onPreviewSubtitles(item.imdbId, rel.title)}
                                    className="px-2 py-1 rounded-lg bg-[#161e2e] hover:bg-purple-950/70 text-purple-300 border border-purple-500/30 text-[11px] font-medium inline-flex items-center gap-1 transition"
                                    title="Inspect & Score Synced Subtitles for this Release"
                                  >
                                    <Subtitles className="w-3.5 h-3.5" />
                                    <span>Subs</span>
                                  </button>

                                  {(rel.magnetUri || rel.directUrl) && (
                                    <button
                                      type="button"
                                      onClick={() => handleCopyMagnet(rel)}
                                      className="p-1.5 rounded-lg bg-[#161e2e] hover:bg-[#222e47] text-slate-300 border border-[#232f46] transition"
                                      title={
                                        isCopied
                                          ? 'Copied link!'
                                          : 'Copy Magnet / Direct URI to Clipboard'
                                      }
                                    >
                                      {isCopied ? (
                                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                                      ) : (
                                        <Copy className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  )}

                                  {queuedReleaseIds[rel.id] && onOpenQueue && (
                                    <button
                                      type="button"
                                      onClick={onOpenQueue}
                                      className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-[11px] font-semibold inline-flex items-center gap-1 transition"
                                      title="Already queued! Click to view in Download Queue"
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                      <span>In Queue →</span>
                                    </button>
                                  )}

                                  {rel.magnetUri && (
                                    <button
                                      type="button"
                                      onClick={() => handleTriggerDownload(item, rel, false)}
                                      disabled={busyReleaseId === `${rel.id}-torrent`}
                                      className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 active:scale-[0.98] text-white text-[11px] font-semibold inline-flex items-center gap-1 shadow-sm transition"
                                      title="Download via Embedded Aria2c Engine"
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                      <span>Download</span>
                                    </button>
                                  )}

                                  {(settings.realDebridApiKey || rel.directUrl) && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleTriggerDownload(
                                          item,
                                          rel,
                                          Boolean(settings.realDebridApiKey) && !rel.directUrl
                                        )
                                      }
                                      disabled={busyReleaseId === `${rel.id}-debrid`}
                                      className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] text-white text-[11px] font-semibold inline-flex items-center gap-1 shadow-sm transition"
                                      title={
                                        rel.directUrl
                                          ? 'Direct 16-Connection HTTPS Download via Aria2c'
                                          : 'Unrestrict via Real-Debrid REST API into High-Speed Direct HTTPS'
                                      }
                                    >
                                      <Zap className="w-3.5 h-3.5" />
                                      <span>
                                        {rel.directUrl ? 'Direct HTTP (16x)' : 'Debrid'}
                                      </span>
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
