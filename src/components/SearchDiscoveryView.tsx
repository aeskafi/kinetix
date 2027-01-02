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
  PlayCircle,
  Flame,
  Code2,
  Scale,
  Clock,
  Database,
  Upload,
  Globe,
} from 'lucide-react';
import { useI18n } from '../i18n';
import { PullToRefresh } from './PullToRefresh';
import { DEFAULT_GITHUB_REPO_URL } from './RepositoryManagerModal';
import type {
  AppSettings,
  DiscoverCategory,
  MediaRelease,
  MediaSearchItem,
  ReleaseQuality,
  RepositorySummary,
} from '../types/ipc';

interface SearchDiscoveryViewProps {
  settings: AppSettings;
  repoSummary: RepositorySummary | null;
  repoVersion: number;
  searchInputRef?: React.RefObject<HTMLInputElement>;
  externalSearchRequest?: { query: string; nonce: number } | null;
  onStartDownload: (
    item: MediaSearchItem,
    release: MediaRelease,
    autoSubs: boolean,
    useDebrid?: boolean
  ) => Promise<void>;
  onOpenQueue?: () => void;
  onOpenRepoModal: () => void;
  onRepositoryChanged: () => void;
  onPreviewSubtitles: (imdbId: string, releaseTitle: string) => void;
  onPreviewMedia: (item: MediaSearchItem, streamRelease?: MediaRelease) => void;
}

const QUICK_SUGGESTIONS = [
  { label: 'Dune: Part Two', query: 'Dune: Part Two' },
  { label: 'Breaking Bad', query: 'Breaking Bad' },
  { label: 'Big Buck Bunny (FOSS)', query: 'Blender' },
  { label: 'پایتخت', query: 'پایتخت', rtl: true },
  { label: 'جدایی نادر از سیمین', query: 'جدایی نادر از سیمین', rtl: true },
  { label: 'Linux ISOs', query: 'Linux' },
];

const DISCOVER_TABS: Array<{
  id: DiscoverCategory;
  label: string;
  persianTag?: string;
  accent?: 'emerald' | 'cyan' | 'blue';
}> = [
  { id: 'trending', label: 'Trending & Famous', accent: 'blue' },
  { id: 'movies', label: 'Movies', accent: 'blue' },
  { id: 'series', label: 'TV Series', accent: 'blue' },
  { id: 'iranian', label: 'Iranian Cinema', persianTag: 'ایرانی', accent: 'emerald' },
  { id: 'international', label: 'World & Anime', accent: 'blue' },
  { id: 'opensource', label: 'Open Source & FOSS', accent: 'cyan' },
];

function containsRtlScript(text?: string): boolean {
  if (!text) return false;
  return /[\u0600-\u06FF\u0750-\u077F]/.test(text);
}

export const SearchDiscoveryView: React.FC<SearchDiscoveryViewProps> = ({
  settings,
  repoSummary,
  repoVersion,
  searchInputRef,
  externalSearchRequest,
  onStartDownload,
  onOpenQueue,
  onOpenRepoModal,
  onRepositoryChanged,
  onPreviewSubtitles,
  onPreviewMedia,
}) => {
  const { t } = useI18n();
  const localInputRef = useRef<HTMLInputElement>(null);
  const inputRef = searchInputRef || localInputRef;
  const [importingDefault, setImportingDefault] = useState(false);

  const [query, setQuery] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [items, setItems] = useState<MediaSearchItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [loadingReleasesIds, setLoadingReleasesIds] = useState<Record<string, boolean>>({});
  const [autoSubState, setAutoSubState] = useState<Record<string, boolean>>({});
  const [sortBy, setSortBy] = useState<'quality' | 'seeds' | 'size'>('quality');
  const [titleSort, setTitleSort] = useState<
    'default' | 'rating' | 'year_desc' | 'year_asc' | 'title_asc' | 'seeds'
  >('default');
  const [categoryTab, setCategoryTab] = useState<DiscoverCategory>('trending');
  const [qualityFilter, setQualityFilter] = useState<'all' | ReleaseQuality>('all');
  const [spotlightIndex, setSpotlightIndex] = useState(0);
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

  // Infinite Scroll pagination state
  const [page, setPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const canPaginate =
    !activeQuery &&
    categoryTab !== 'iranian' &&
    categoryTab !== 'international' &&
    categoryTab !== 'opensource';

  const loadDiscoverCategory = async (cat: DiscoverCategory, forceRefresh = false) => {
    if (forceRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setActiveQuery('');
    setPage(1);
    setHasMore(
      cat !== 'iranian' && cat !== 'international' && cat !== 'opensource'
    );
    try {
      const results = await window.kinetix.discoverMedia(cat, forceRefresh, 1);
      setItems(results);
      setSpotlightIndex(0);
      const initialExpand: Record<string, boolean> = {};
      results
        .filter((it) => it.releases.length > 0)
        .slice(0, 2)
        .forEach((it) => {
          initialExpand[it.id] = true;
        });
      setExpandedIds(initialExpand);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const loadMoreDiscover = async () => {
    if (!canPaginate || loading || loadingMore || !hasMore) return;
    const nextPage = page + 1;
    setLoadingMore(true);
    try {
      const more = await window.kinetix.discoverMedia(categoryTab, false, nextPage);
      if (more.length === 0) {
        setHasMore(false);
        return;
      }
      setItems((prev) => {
        const seen = new Set(prev.map((it) => it.imdbId || it.id));
        const fresh = more.filter((it) => {
          const key = it.imdbId || it.id;
          if (seen.has(key)) return false;
          seen.add(key);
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
    if (!el || !canPaginate || !hasMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void loadMoreDiscover();
        }
      },
      { rootMargin: '320px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [canPaginate, hasMore, page, loading, loadingMore, categoryTab]);

  const performSearch = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) {
      await loadDiscoverCategory(categoryTab, false);
      return;
    }

    setLoading(true);
    setActiveQuery(trimmed);
    saveRecentQuery(trimmed);
    try {
      const results = await window.kinetix.searchMedia(trimmed);
      setItems(results);
      const initialExpand: Record<string, boolean> = {};
      results.slice(0, 4).forEach((it) => {
        initialExpand[it.id] = true;
      });
      setExpandedIds(initialExpand);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDiscoverCategory(categoryTab, repoVersion > 0);
  }, [repoVersion]);

  useEffect(() => {
    if (!externalSearchRequest?.query) return;
    setQuery(externalSearchRequest.query);
    void performSearch(externalSearchRequest.query);
  }, [externalSearchRequest?.nonce]);

  const handleQuickImportFile = async () => {
    setImportingDefault(true);
    try {
      const res = await window.kinetix.importRepositoryFromFile('merge');
      if (res) onRepositoryChanged();
    } finally {
      setImportingDefault(false);
    }
  };

  const handleQuickImportGithubDefault = async () => {
    setImportingDefault(true);
    try {
      await window.kinetix.importRepositoryFromUrl(DEFAULT_GITHUB_REPO_URL, 'merge');
      onRepositoryChanged();
    } finally {
      setImportingDefault(false);
    }
  };

  const handleCategoryChange = (cat: DiscoverCategory) => {
    setCategoryTab(cat);
    if (!activeQuery) {
      void loadDiscoverCategory(cat, false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void performSearch(query);
  };

  const handleQuickTag = (term: string) => {
    setQuery(term);
    void performSearch(term);
  };

  const fetchOnDemandReleases = async (item: MediaSearchItem) => {
    if (loadingReleasesIds[item.id]) return;
    setLoadingReleasesIds((prev) => ({ ...prev, [item.id]: true }));
    try {
      const fetched = await window.kinetix.fetchMediaReleases(
        item.imdbId,
        item.type,
        item.title
      );
      setItems((prev) =>
        prev.map((it) =>
          it.id === item.id
            ? {
                ...it,
                releases: fetched.length > 0 ? fetched : it.releases,
                needsReleaseFetch: false,
              }
            : it
        )
      );
    } finally {
      setLoadingReleasesIds((prev) => ({ ...prev, [item.id]: false }));
    }
  };

  const toggleExpand = (item: MediaSearchItem) => {
    const willExpand = !expandedIds[item.id];
    setExpandedIds((prev) => ({ ...prev, [item.id]: willExpand }));
    if (willExpand && item.releases.length === 0 && item.needsReleaseFetch) {
      void fetchOnDemandReleases(item);
    }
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
    setExpandedIds((prev) => ({ ...prev, [item.id]: true }));
    try {
      const epReleases = await window.kinetix.fetchEpisodeReleases(
        item.imdbId,
        season,
        episode
      );
      if (epReleases.length > 0) {
        setItems((prev) =>
          prev.map((it) =>
            it.id === item.id
              ? { ...it, releases: epReleases, needsReleaseFetch: false }
              : it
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

  const filteredItems = items.filter((item) => {
    if (activeQuery) {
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
      } else if (categoryTab === 'opensource') {
        if (item.region !== 'opensource') return false;
      } else if (categoryTab === 'movies' && item.type !== 'movie') {
        return false;
      } else if (categoryTab === 'series' && item.type !== 'series') {
        return false;
      }
    }

    if (qualityFilter !== 'all' && item.releases.length > 0) {
      return item.releases.some((r) => r.quality === qualityFilter);
    }
    return true;
  });

  const maxSeeds = (it: MediaSearchItem) =>
    it.releases.reduce((best, r) => Math.max(best, r.seeds || 0), 0);

  const visibleItems =
    titleSort === 'default'
      ? filteredItems
      : [...filteredItems].sort((a, b) => {
          if (titleSort === 'rating') return (b.rating || 0) - (a.rating || 0);
          if (titleSort === 'year_desc') return (b.year || 0) - (a.year || 0);
          if (titleSort === 'year_asc') return (a.year || 9999) - (b.year || 9999);
          if (titleSort === 'title_asc') return a.title.localeCompare(b.title);
          if (titleSort === 'seeds') return maxSeeds(b) - maxSeeds(a);
          return 0;
        });

  // Spotlight candidates for the Discover Home Hero
  const spotlightPool = !activeQuery
    ? visibleItems
        .filter((it) => it.featured || it.rating >= 7.8)
        .slice(0, 5)
    : [];
  const spotlightItem =
    spotlightPool[spotlightIndex % Math.max(1, spotlightPool.length)] || null;

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-[#090c12]">
      {/* Top Search & Live Discover Control Panel */}
      <div className="px-4 py-3 bg-[#101520] border-b border-[#1f293d] flex flex-col gap-2.5 shrink-0">
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={inputRef}
              type="text"
              dir="auto"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search famous Movies, TV Series, Open Source (Blender, Linux, Archive.org), Persian (پایتخت، جدایی نادر از سیمین) or paste HTTP/Magnet... (Ctrl+K)"
              className="w-full pl-10 pr-20 py-2.5 bg-[#090c12] border border-[#1f293d] focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 rounded-xl text-xs sm:text-sm text-slate-100 placeholder-slate-500 outline-none transition"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  void loadDiscoverCategory(categoryTab, false);
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-white hover:bg-[#161e2e]"
                title="Clear search & return to live Discover feed"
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

          {!activeQuery && (
            <button
              type="button"
              disabled={refreshing || loading}
              onClick={() => void loadDiscoverCategory(categoryTab, true)}
              className="hidden md:flex px-3 py-2.5 bg-[#141a28] hover:bg-[#1c2538] disabled:opacity-50 text-slate-200 border border-[#1f293d] rounded-xl text-xs font-medium items-center gap-1.5 shrink-0 transition"
              title="Refresh live Discover feed from Cinemeta, YTS, Torrentio, EZTV & Archive.org"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-blue-400 ${refreshing ? 'animate-spin' : ''}`}
              />
              <span className="hidden lg:inline">Refresh Feed</span>
            </button>
          )}
        </form>

        {/* Responsive Filter Bar: Horizontal swipe carousel on mobile, wrapped on desktop */}
        <div className="flex flex-col md:flex-row md:flex-wrap md:items-center md:justify-between gap-2 text-xs">
          <div className="flex flex-nowrap md:flex-wrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 md:pb-0">
            {/* Discover Category Tabs */}
            <div className="flex items-center bg-[#090c12] p-0.5 rounded-lg border border-[#1f293d] flex-nowrap shrink-0">
              {DISCOVER_TABS.map((tab) => {
                const isActive = categoryTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleCategoryChange(tab.id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition ${
                      isActive
                        ? tab.accent === 'emerald'
                          ? 'bg-emerald-600/25 text-emerald-300 border border-emerald-500/40'
                          : tab.accent === 'cyan'
                          ? 'bg-cyan-600/25 text-cyan-300 border border-cyan-500/40'
                          : 'bg-blue-600/25 text-blue-300 border border-blue-500/40'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    {tab.id === 'trending' && <Flame className="w-3.5 h-3.5 text-amber-400" />}
                    {tab.id === 'opensource' && <Code2 className="w-3.5 h-3.5 text-cyan-400" />}
                    <span>{tab.label}</span>
                    {tab.persianTag && (
                      <span className="font-persian text-[11px] opacity-90" dir="rtl">
                        ({tab.persianTag})
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Quality Filter Pills */}
            <div className="flex items-center bg-[#090c12] p-0.5 rounded-lg border border-[#1f293d] shrink-0">
              {(['all', '2160p', '1080p', '720p'] as const).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setQualityFilter(q)}
                  className={`px-2 py-1 rounded-md text-[11px] font-mono font-medium whitespace-nowrap transition ${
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
                ? recentQueries.map((rq) => ({
                    label: rq,
                    query: rq,
                    rtl: containsRtlScript(rq),
                  }))
                : QUICK_SUGGESTIONS
              ).map((s) => (
                <button
                  key={s.label}
                  type="button"
                  dir={s.rtl ? 'rtl' : 'auto'}
                  onClick={() => handleQuickTag(s.query)}
                  className={`px-2 py-0.5 rounded-md text-[11px] bg-[#141a28] hover:bg-[#1c2538] text-slate-300 border border-[#1f293d] transition ${
                    s.rtl ? 'font-persian' : ''
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* Sort Controls */}
          <div className="flex flex-wrap items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
            <span className="text-slate-500 hidden sm:inline">Order:</span>
            <select
              value={titleSort}
              onChange={(e) => setTitleSort(e.target.value as typeof titleSort)}
              aria-label="Sort titles"
              className="px-2 py-1 rounded-md text-[11px] font-medium bg-[#141a28] text-slate-200 border border-[#1f293d] outline-none focus:border-blue-500 transition"
            >
              <option value="default">Default</option>
              <option value="rating">Ranking / Rating</option>
              <option value="year_desc">Newest First</option>
              <option value="year_asc">Oldest First</option>
              <option value="title_asc">Title A–Z</option>
              <option value="seeds">Most Seeders</option>
            </select>
            <span className="text-slate-600 mx-0.5 hidden sm:inline">|</span>
            <span className="text-slate-500 hidden sm:inline">Files:</span>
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

      {/* Scrollable Discover Feed & Expandable Release Tables */}
      <PullToRefresh
        onRefresh={() => loadDiscoverCategory(categoryTab, true)}
        refreshing={refreshing}
        disabled={Boolean(activeQuery) || loading}
        accent="blue"
        className="flex-1 overflow-y-auto p-3 pb-6 lg:p-4 space-y-4"
      >
        {/* Featured Spotlight Banner on Discover Home */}
        {!loading && spotlightItem && (
          <div className="kinetix-spotlight relative rounded-2xl overflow-hidden border border-[#24314a] bg-[#0e1422] shadow-lg">
            {spotlightItem.backdropUrl && (
              <img
                src={spotlightItem.backdropUrl}
                alt=""
                className="absolute inset-0 w-full h-full object-cover opacity-25 pointer-events-none"
                onError={(e) => {
                  (e.target as HTMLImageElement).style.display = 'none';
                }}
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-r from-[#090d17] via-[#090d17]/90 to-[#090d17]/40 pointer-events-none" />

            <div className="relative z-10 p-4 sm:p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div className="flex items-start gap-4 min-w-0 flex-1">
                {spotlightItem.posterUrl && (
                  <img
                    src={spotlightItem.posterUrl}
                    alt={spotlightItem.title}
                    className="w-16 h-24 sm:w-20 sm:h-28 rounded-xl object-cover border border-white/15 shadow-xl shrink-0"
                  />
                )}
                <div className="min-w-0 space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase tracking-wider bg-blue-500/20 text-blue-300 border border-blue-500/40">
                      <Sparkles className="w-3 h-3" />
                      Featured Spotlight
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/35 tabular-nums">
                      <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                      {spotlightItem.rating.toFixed(1)}
                    </span>
                    <span className="text-xs font-mono text-slate-300">
                      {spotlightItem.year}
                    </span>
                    {spotlightItem.runtime && (
                      <span className="text-xs text-slate-400 inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {spotlightItem.runtime}
                      </span>
                    )}
                    {spotlightItem.license && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] bg-cyan-500/15 text-cyan-300 border border-cyan-500/35">
                        <Scale className="w-3 h-3" />
                        Open Licensed
                      </span>
                    )}
                  </div>

                  <h2 className="font-display text-lg sm:text-xl font-extrabold text-white tracking-tight truncate">
                    {spotlightItem.title}
                  </h2>

                  <p className="text-xs sm:text-[13px] text-slate-300 line-clamp-2 max-w-2xl leading-relaxed">
                    {spotlightItem.synopsis}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-1.5">
                    <button
                      type="button"
                      onClick={() => onPreviewMedia(spotlightItem)}
                      className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-md shadow-blue-900/30 transition"
                    >
                      <PlayCircle className="w-4 h-4" />
                      <span>
                        {spotlightItem.previewVideoUrl
                          ? 'Watch Direct Trial'
                          : 'Watch Official Trailer'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleExpand(spotlightItem)}
                      className="px-3.5 py-2 rounded-xl bg-[#161e2e]/90 hover:bg-[#1f293d] text-slate-100 border border-[#2a3954] text-xs font-semibold inline-flex items-center gap-1.5 transition"
                    >
                      <Download className="w-3.5 h-3.5 text-emerald-400" />
                      <span>
                        {spotlightItem.releases.length > 0
                          ? `Inspect ${spotlightItem.releases.length} Releases`
                          : 'Fetch Live Releases'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Spotlight Switcher Pills */}
              {spotlightPool.length > 1 && (
                <div className="flex md:flex-col items-center gap-1.5 shrink-0 self-end md:self-center">
                  {spotlightPool.map((sp, idx) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => setSpotlightIndex(idx)}
                      title={sp.title}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition max-w-[150px] truncate text-left ${
                        idx === spotlightIndex % spotlightPool.length
                          ? 'bg-blue-600/30 text-white border-blue-400/60'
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

        {/* Feed Section Status Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <span className="font-display font-semibold text-slate-200">
              {activeQuery
                ? `Search Results for “${activeQuery}”`
                : DISCOVER_TABS.find((t) => t.id === categoryTab)?.label || 'Discover'}
            </span>
            <span className="px-2 py-0.5 rounded-md text-[11px] font-mono bg-[#101520] border border-[#1f293d] text-slate-300 tabular-nums">
              {visibleItems.length} titles
            </span>
          </div>
          <span className="text-[11px] text-slate-500">
            Sources: Cinemeta • YTS • Torrentio • EZTV • Blender Open Studio • Internet Archive
          </span>
        </div>

        {loading ? (
          <div className="h-64 flex flex-col items-center justify-center text-center p-6 bg-[#101520]/60 border border-[#1f293d] rounded-2xl gap-3">
            <Loader2 className="w-7 h-7 animate-spin text-blue-400" />
            <div>
              <div className="font-display text-sm font-semibold text-slate-200">
                Fetching Live Famous Catalog & Open-Source Repositories...
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Querying Cinemeta, YTS, Torrentio, EZTV & Internet Archive in parallel
              </p>
            </div>
          </div>
        ) : visibleItems.length === 0 ? (
          repoSummary?.isEmpty && !activeQuery ? (
            <div className="max-w-2xl mx-auto my-6 p-7 bg-[#101520] border border-[#24314a] rounded-2xl text-center space-y-4 shadow-xl">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-blue-600/15 border border-blue-500/40 flex items-center justify-center">
                <Database className="w-7 h-7 text-cyan-400" />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-display text-lg font-extrabold text-white">
                  {t('discover.emptyRepoTitle')}
                </h3>
                <p className="text-xs sm:text-sm text-slate-400 leading-relaxed max-w-xl mx-auto">
                  {t('discover.emptyRepoDesc')}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={importingDefault}
                  onClick={() => void handleQuickImportFile()}
                  className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-2 shadow-sm transition"
                >
                  {importingDefault ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  <span>{t('discover.importRepoFile')}</span>
                </button>
                <button
                  type="button"
                  disabled={importingDefault}
                  onClick={() => void handleQuickImportGithubDefault()}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-2 shadow-sm transition"
                >
                  <Globe className="w-4 h-4" />
                  <span>{t('discover.importDefaultOnline')}</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenRepoModal}
                  className="px-4 py-2.5 rounded-xl bg-[#161e2e] hover:bg-[#1f293d] text-slate-200 border border-[#25324a] text-xs font-semibold inline-flex items-center gap-2 transition"
                >
                  <Database className="w-4 h-4 text-cyan-400" />
                  <span>{t('discover.openRepoManager')}</span>
                </button>
              </div>
              <p className="text-[11px] text-slate-500 pt-1">
                {t('discover.directLinkTip')}
              </p>
            </div>
          ) : (
            <div className="h-64 flex flex-col items-center justify-center text-center p-6 bg-[#101520]/60 border border-[#1f293d] rounded-2xl">
              <Globe2 className="w-8 h-8 text-slate-600 mb-2" />
              <div className="font-display text-sm font-semibold text-slate-300">
                No releases match the active filter
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Try switching to “Trending & Famous” or “Any Res”, or import more sources in
                Repository Manager.
              </p>
            </div>
          )
        ) : (
          visibleItems.map((item) => {
            const isExpanded = Boolean(expandedIds[item.id]);
            const isLoadingRels = Boolean(loadingReleasesIds[item.id]);
            const sortedReleases = filterAndSortReleases(item.releases);
            const topSeeds = Math.max(...item.releases.map((r) => r.seeds), 0);
            const epState = getSeriesEpState(item.id);
            const maxSeasons = item.totalSeasons || 5;
            const isNativeRtl = containsRtlScript(item.nativeTitle);
            const isOpenSource = item.region === 'opensource';

            return (
              <div
                key={item.id}
                className="bg-[#101520] border border-[#1f293d] hover:border-[#2c3a57] rounded-2xl overflow-hidden shadow-sm transition"
              >
                {/* Card Header */}
                <div
                  onClick={() => toggleExpand(item)}
                  className="p-3.5 lg:p-4 flex items-start gap-3.5 lg:gap-4 cursor-pointer select-none"
                >
                  {/* Poster Thumbnail */}
                  <div className="w-16 h-24 sm:w-20 sm:h-28 rounded-xl bg-gradient-to-br from-[#161e2e] to-[#0d121c] border border-[#232f46] overflow-hidden shrink-0 flex items-center justify-center shadow-inner relative group/poster">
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
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPreviewMedia(item);
                      }}
                      className="absolute inset-0 bg-black/55 opacity-0 group-hover/poster:opacity-100 flex items-center justify-center transition"
                      title="Watch Trailer / Trial Preview"
                    >
                      <PlayCircle className="w-8 h-8 text-white drop-shadow" />
                    </button>
                  </div>

                  {/* Title, Native Title, Metadata & Synopsis */}
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-display text-sm sm:text-base font-bold text-white tracking-tight">
                          {item.title}
                        </h3>
                        {item.nativeTitle && (
                          <span
                            dir={isNativeRtl ? 'rtl' : 'auto'}
                            className={`px-2 py-0.5 rounded-md text-xs font-medium border ${
                              isOpenSource
                                ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                                : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            } ${isNativeRtl ? 'font-persian' : ''}`}
                          >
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
                            <span>{item.language}</span>
                          </span>
                        )}
                        {item.license && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                            <Scale className="w-3 h-3" />
                            <span>FOSS / Open</span>
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-mono uppercase bg-slate-800/90 text-slate-300">
                          {item.type}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {topSeeds > 0 && (
                          <span className="hidden md:inline-flex items-center gap-1 text-[11px] font-mono text-emerald-400 bg-emerald-500/10 px-2 py-1 rounded-lg border border-emerald-500/25 tabular-nums">
                            <Users className="w-3 h-3" />
                            Up to {topSeeds} seeds
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onPreviewMedia(item);
                          }}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600/20 hover:bg-blue-600/35 text-xs font-semibold text-blue-300 border border-blue-500/40 transition"
                          title="Watch Official Trailer or Direct Video Trial"
                        >
                          <PlayCircle className="w-3.5 h-3.5" />
                          <span>{item.previewVideoUrl ? 'Trial' : 'Trailer'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleExpand(item);
                          }}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#161e2e] hover:bg-[#1e293f] text-xs font-semibold text-slate-200 border border-[#25324a] transition"
                        >
                          <span>
                            {item.releases.length > 0
                              ? `${sortedReleases.length} Releases`
                              : 'Find Releases'}
                          </span>
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <p className="text-xs sm:text-[13px] text-slate-400 mt-1.5 line-clamp-2 leading-relaxed">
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
                        {item.imdbId.startsWith('tt') && (
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-mono bg-blue-500/10 text-blue-400 border border-blue-500/25">
                            {item.imdbId}
                          </span>
                        )}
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
                    {isLoadingRels ? (
                      <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-400">
                        <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
                        <span>
                          Fetching highest-seed releases for {item.title} across Torrentio,
                          YTS & EZTV...
                        </span>
                      </div>
                    ) : sortedReleases.length === 0 ? (
                      <div className="py-5 px-4 flex items-center justify-between gap-3 text-xs text-slate-400">
                        <span>
                          No releases matched the current resolution filter for this title.
                        </span>
                        <button
                          type="button"
                          onClick={() => void fetchOnDemandReleases(item)}
                          className="px-3 py-1 rounded-lg bg-[#161e2e] hover:bg-[#1f293d] text-blue-300 border border-[#25324a] text-xs font-medium inline-flex items-center gap-1.5"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Retry Live Providers</span>
                        </button>
                      </div>
                    ) : (
                      <table className="w-full min-w-[760px] text-left border-collapse">
                        <thead>
                          <tr className="border-b border-[#1f293d] text-[11px] font-semibold uppercase tracking-wider text-slate-400 bg-[#101520]/80">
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
                                    <span className="px-1.5 py-0.5 rounded text-[11px] bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                                      {rel.releaseGroup}
                                    </span>
                                    <span className="px-1.5 py-0.5 rounded text-[11px] bg-slate-800/90 text-slate-400">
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

                                    {(rel.directUrl || rel.magnetUri || rel.torrentUrl) && (
                                      <button
                                        type="button"
                                        onClick={() => onPreviewMedia(item, rel)}
                                        className="px-2.5 py-1 rounded-lg bg-fuchsia-600/25 hover:bg-fuchsia-600/40 text-fuchsia-200 border border-fuchsia-500/40 text-[11px] font-semibold inline-flex items-center gap-1 transition"
                                        title={
                                          rel.directUrl
                                            ? 'Stream online in Kinetix player or mpv/VLC'
                                            : settings.realDebridApiKey
                                            ? 'Resolve via Real-Debrid & stream online'
                                            : 'Stream via local P2P buffer in Kinetix, mpv, or VLC'
                                        }
                                      >
                                        <PlayCircle className="w-3.5 h-3.5" />
                                        <span>Stream</span>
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
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
        {canPaginate && visibleItems.length > 0 && (
          <div ref={loadMoreRef} className="py-5 flex flex-col items-center justify-center gap-2">
            {loadingMore ? (
              <div className="inline-flex items-center gap-2 text-xs text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
                <span>Loading more titles...</span>
              </div>
            ) : hasMore ? (
              <button
                type="button"
                onClick={() => void loadMoreDiscover()}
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
    </div>
  );
};
