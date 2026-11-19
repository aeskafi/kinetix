import React, { useState, useEffect } from 'react';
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
  CheckCircle2,
} from 'lucide-react';
import type { AppSettings, MediaRelease, MediaSearchItem } from '../types/ipc';

interface SearchDiscoveryViewProps {
  settings: AppSettings;
  onStartDownload: (item: MediaSearchItem, release: MediaRelease, autoSubs: boolean, useDebrid?: boolean) => Promise<void>;
  onPreviewSubtitles: (imdbId: string, releaseTitle: string) => void;
}

export const SearchDiscoveryView: React.FC<SearchDiscoveryViewProps> = ({
  settings,
  onStartDownload,
  onPreviewSubtitles,
}) => {
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<MediaSearchItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [autoSubState, setAutoSubState] = useState<Record<string, boolean>>({});
  const [sortBy, setSortBy] = useState<'quality' | 'seeds' | 'size'>('quality');
  const [busyReleaseId, setBusyReleaseId] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const performSearch = async (q: string) => {
    setLoading(true);
    try {
      const results = await window.kinetix.searchMedia(q);
      setItems(results);
      if (results.length > 0) {
        const initialExpand: Record<string, boolean> = {};
        results.slice(0, 3).forEach((it) => {
          initialExpand[it.id] = true;
        });
        setExpandedIds(initialExpand);
      }
    } catch (err: any) {
      setStatusBanner(`Search notice: ${err?.message || 'Could not reach indexer'}`);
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

  const sortReleases = (releases: MediaRelease[]): MediaRelease[] => {
    const qualityWeight: Record<string, number> = {
      '2160p': 4,
      '1080p': 3,
      '720p': 2,
      '480p': 1,
      Unknown: 0,
    };

    return [...releases].sort((a, b) => {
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
      setStatusBanner(
        `Queued "${release.title}" to aria2c${
          getAutoSubForRelease(release.id)
            ? ` + Auto-Subtitles (${settings.preferredSubtitleLanguages.map((l) => l.toUpperCase()).join('+')})`
            : ''
        }`
      );
      setTimeout(() => setStatusBanner(null), 4000);
    } catch (err: any) {
      setStatusBanner(`Error: ${err?.message || 'Failed to add download'}`);
    } finally {
      setBusyReleaseId(null);
    }
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-[#0b0e14]">
      {/* Top Search Bar & Provider Info */}
      <div className="p-4 bg-[#111621] border-b border-[#222b3d] flex flex-col gap-3">
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search Movies, TV Series, IMDb ID (e.g. Dune, Oppenheimer, tt15239678) or paste direct HTTP / Magnet link..."
              className="w-full pl-10 pr-4 py-2.5 bg-[#0b0e14] border border-[#222b3d] focus:border-blue-500 rounded-lg text-sm text-slate-100 placeholder-slate-500 outline-none transition"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold rounded-lg flex items-center gap-2 shadow-sm transition"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            Search & Probe
          </button>
        </form>

        {/* Active Zero-Config & Pro Providers + Sort Controls */}
        <div className="flex items-center justify-between text-xs text-slate-400">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">
              Active Engines:
            </span>
            <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 font-mono text-[11px]">
              YTS.mx API v2
            </span>
            <span className="px-2 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/30 font-mono text-[11px]">
              Cinemeta + Torrentio
            </span>
            <span className="px-2 py-0.5 rounded bg-purple-500/10 text-purple-300 border border-purple-500/30 font-mono text-[11px]">
              Direct HTTP HEAD Probe
            </span>
            <span className="px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-300 border border-indigo-500/30 font-mono text-[11px]">
              OpenSubtitles v3 + Release-Sync
            </span>
            {settings.realDebridApiKey && (
              <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/40 font-mono text-[11px]">
                Real-Debrid Pro Active
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-slate-500">Sort Releases:</span>
            {(['quality', 'seeds', 'size'] as const).map((key) => (
              <button
                key={key}
                onClick={() => setSortBy(key)}
                className={`px-2 py-0.5 rounded text-xs capitalize transition ${
                  sortBy === key
                    ? 'bg-blue-600/20 text-blue-400 border border-blue-500/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {key === 'quality' ? 'Resolution (4K->720p)' : key === 'seeds' ? 'Seeders' : 'File Size'}
              </button>
            ))}
          </div>
        </div>

        {statusBanner && (
          <div className="px-3 py-2 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusBanner}</span>
          </div>
        )}
      </div>

      {/* Media Cards & Expandable Release Tables */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {items.map((item) => {
          const isExpanded = Boolean(expandedIds[item.id]);
          const sortedReleases = sortReleases(item.releases);

          return (
            <div
              key={item.id}
              className="bg-[#111621] border border-[#222b3d] rounded-xl overflow-hidden shadow-sm hover:border-slate-700 transition"
            >
              {/* Card Header */}
              <div className="p-4 flex items-start gap-4">
                {/* Poster Thumbnail */}
                <div className="w-20 h-28 rounded-lg bg-[#161c2a] border border-[#222b3d] overflow-hidden shrink-0 flex items-center justify-center">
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
                    <Tv className="w-8 h-8 text-slate-600" />
                  ) : item.type === 'direct' ? (
                    <Link2 className="w-8 h-8 text-blue-400" />
                  ) : (
                    <Film className="w-8 h-8 text-slate-600" />
                  )}
                </div>

                {/* Title, Metadata & Synopsis */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h3 className="text-base font-bold text-white truncate">{item.title}</h3>
                      <span className="px-2 py-0.5 rounded text-xs font-mono bg-[#161c2a] text-slate-300 border border-[#222b3d]">
                        {item.year}
                      </span>
                      <span className="flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                        {item.rating.toFixed(1)}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[11px] font-mono bg-blue-500/10 text-blue-400 border border-blue-500/20">
                        {item.imdbId}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-slate-800 text-slate-300">
                        {item.type}
                      </span>
                    </div>

                    <button
                      onClick={() => toggleExpand(item.id)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#161c2a] hover:bg-[#1f293d] text-xs font-medium text-slate-200 border border-[#222b3d] transition"
                    >
                      <span>{sortedReleases.length} Releases</span>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>
                  </div>

                  <p className="text-xs text-slate-400 mt-1.5 line-clamp-2">{item.synopsis}</p>

                  <div className="flex items-center gap-2 mt-2.5">
                    {item.genres.map((g) => (
                      <span
                        key={g}
                        className="px-2 py-0.5 rounded text-[11px] bg-[#0b0e14] text-slate-400 border border-[#222b3d]"
                      >
                        {g}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Expandable Release Table */}
              {isExpanded && (
                <div className="border-t border-[#222b3d] bg-[#0d111a]">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#222b3d] text-[11px] font-semibold uppercase tracking-wider text-slate-400 bg-[#111621]/60">
                        <th className="py-2.5 px-4">Release Name & Group</th>
                        <th className="py-2.5 px-3">Resolution</th>
                        <th className="py-2.5 px-3">Source</th>
                        <th className="py-2.5 px-3">Size</th>
                        <th className="py-2.5 px-3">Health / Seeders</th>
                        <th className="py-2.5 px-3">Auto-Subtitles</th>
                        <th className="py-2.5 px-4 text-right">Download Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1a2232] text-xs">
                      {sortedReleases.map((rel) => {
                        const autoSub = getAutoSubForRelease(rel.id);
                        const is4K = rel.quality === '2160p';
                        const is1080 = rel.quality === '1080p';

                        return (
                          <tr
                            key={rel.id}
                            className="hover:bg-[#161c2a]/70 transition group"
                          >
                            <td className="py-2.5 px-4 font-mono text-xs text-slate-200">
                              <div className="flex items-center gap-2">
                                <span className="truncate max-w-md" title={rel.title}>
                                  {rel.title}
                                </span>
                                <span className="px-1.5 py-0.5 rounded text-[10px] bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                                  {rel.releaseGroup}
                                </span>
                                <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-800 text-slate-400">
                                  {rel.provider}
                                </span>
                              </div>
                            </td>

                            <td className="py-2.5 px-3">
                              <span
                                className={`px-2 py-0.5 rounded font-mono text-[11px] font-bold ${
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

                            <td className="py-2.5 px-3">
                              <span className="px-2 py-0.5 rounded text-[11px] bg-[#161c2a] text-slate-300 border border-[#222b3d]">
                                {rel.source}
                              </span>
                            </td>

                            <td className="py-2.5 px-3 font-mono text-slate-300">
                              <span className="flex items-center gap-1">
                                <HardDrive className="w-3.5 h-3.5 text-slate-500" />
                                {rel.sizeFormatted}
                              </span>
                            </td>

                            <td className="py-2.5 px-3 font-mono">
                              <div className="flex items-center gap-1.5">
                                <Users className="w-3.5 h-3.5 text-emerald-400" />
                                <span className="text-emerald-400 font-semibold">{rel.seeds}</span>
                                <span className="text-slate-500">/ {rel.peers}</span>
                              </div>
                            </td>

                            <td className="py-2.5 px-3">
                              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={autoSub}
                                  onChange={() => toggleAutoSubForRelease(rel.id)}
                                  className="rounded border-slate-600 bg-[#0b0e14] text-purple-600 focus:ring-0"
                                />
                                <span className="text-[11px] text-purple-300 font-medium">
                                  Auto-Sub ({settings.preferredSubtitleLanguages.map((l) => l.toUpperCase()).join('/')})
                                </span>
                              </label>
                            </td>

                            <td className="py-2.5 px-4 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  onClick={() => onPreviewSubtitles(item.imdbId, rel.title)}
                                  className="px-2 py-1 rounded bg-[#161c2a] hover:bg-purple-950/60 text-purple-300 border border-purple-500/30 text-[11px] flex items-center gap-1 transition"
                                  title="Inspect & Score Synced Subtitles for this Release"
                                >
                                  <Subtitles className="w-3.5 h-3.5" />
                                  Subs
                                </button>

                                {rel.magnetUri && (
                                  <button
                                    onClick={() => handleTriggerDownload(item, rel, false)}
                                    disabled={busyReleaseId === `${rel.id}-torrent`}
                                    className="px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold flex items-center gap-1 shadow-sm transition"
                                    title="Download Torrent via Embedded Aria2c Engine"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                    Torrent
                                  </button>
                                )}

                                <button
                                  onClick={() => handleTriggerDownload(item, rel, Boolean(settings.realDebridApiKey))}
                                  disabled={busyReleaseId === `${rel.id}-debrid`}
                                  className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold flex items-center gap-1 shadow-sm transition"
                                  title={
                                    settings.realDebridApiKey
                                      ? 'Unrestrict via Real-Debrid REST API into High-Speed Direct HTTPS'
                                      : 'Direct Multi-Segment HTTP Download via Aria2c'
                                  }
                                >
                                  <Zap className="w-3.5 h-3.5" />
                                  {settings.realDebridApiKey ? 'Direct (Debrid)' : 'Direct HTTP'}
                                </button>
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
        })}
      </div>
    </div>
  );
};
