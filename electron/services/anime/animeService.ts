import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import type {
  AnimeAudioMode,
  AnimeCategory,
  AnimeEpisodeListResult,
  AnimeEpisodeSource,
  AnimeExternalPlayer,
  AnimeLaunchCliPayload,
  AnimeLaunchResult,
  AnimePlayExternalPayload,
  AnimeQuality,
  AnimeResolvePayload,
  AnimeStreamResolveResult,
  AnimeTitleItem,
  AnimeToolInfo,
} from '../../../src/types/ipc';

const execFileAsync = promisify(execFile);

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';
const JIKAN_BASE = 'https://api.jikan.moe/v4';
const MIRURO_BASE = 'https://miruro.cx';
const ANI_CLI_RAW_URL =
  'https://raw.githubusercontent.com/pystardust/ani-cli/master/ani-cli';
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

// ============================================================================
// Pure Helpers & Parsers (unit-tested in tests/anime.test.ts)
// ============================================================================

/**
 * Legacy helper kept for backward compatibility: decodes AllAnime's XOR-0x38 hex URLs.
 */
export function decodeAllAnimeSourceUrl(raw: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('--')) return trimmed;

  const hex = trimmed.slice(2);
  if (hex.length === 0 || hex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(hex)) {
    return trimmed;
  }

  let decoded = '';
  for (let i = 0; i < hex.length; i += 2) {
    const byte = parseInt(hex.slice(i, i + 2), 16);
    decoded += String.fromCharCode(byte ^ 0x38);
  }

  if (decoded.startsWith('/clock') && !decoded.startsWith('/clock.json')) {
    return decoded.replace(/^\/clock/, '/clock.json');
  }
  return decoded;
}

export interface MiruroShowSummary {
  id: string;
  english?: string;
  romaji?: string;
  anilistId?: string;
  malId?: string;
  subCount: number;
  dubCount: number;
  totalCount: number;
}

/**
 * Parses SvelteKit serialized `items:[...]` from miruro.cx/search?q=...
 */
export function parseMiruroSearchHtml(html: string): MiruroShowSummary[] {
  const startIdx = html.indexOf('items:[');
  if (startIdx === -1) return [];
  const endIdx = html.indexOf('],entityItems:', startIdx);
  const slice =
    endIdx !== -1 ? html.slice(startIdx + 7, endIdx) : html.slice(startIdx + 7, startIdx + 80000);

  const chunks = slice.split(/\},\s*\{id:"/).map((c, idx) => (idx === 0 ? c : `{id:"${c}`));
  const results: MiruroShowSummary[] = [];

  for (const chunk of chunks) {
    const idMatch = chunk.match(/id:"([^"]+)"/);
    if (!idMatch) continue;

    const anilistMatch = chunk.match(/anilist:\["([^"]+)"\]/);
    const malMatch = chunk.match(/mal:\["([^"]+)"\]/);
    const englishMatch = chunk.match(/english:"([^"]+)"/);
    const romajiMatch = chunk.match(/romaji:"([^"]+)"/);
    const subMatch = chunk.match(/sub:(\d+)/);
    const dubMatch = chunk.match(/dub:(\d+)/);
    const totalMatch = chunk.match(/episode_count:(\d+)/);

    results.push({
      id: idMatch[1],
      english: englishMatch?.[1],
      romaji: romajiMatch?.[1],
      anilistId: anilistMatch?.[1],
      malId: malMatch?.[1],
      subCount: subMatch ? parseInt(subMatch[1], 10) : 0,
      dubCount: dubMatch ? parseInt(dubMatch[1], 10) : 0,
      totalCount: totalMatch ? parseInt(totalMatch[1], 10) : 0,
    });
  }

  return results;
}

/**
 * Parses sorted unique episode numbers from a miruro.cx/watch/<id>/x?ep=1 HTML page.
 */
export function parseMiruroEpisodesHtml(html: string): string[] {
  const nums = new Set<string>();
  const re = /(?:[,{;]number:|[.]number=)(\d+(?:\.\d+)?)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    nums.add(m[1]);
  }
  return Array.from(nums).sort((a, b) => parseFloat(a) - parseFloat(b));
}

export interface ParsedMiruroStreamEntry {
  server: string;
  url: string;
  format: 'hls' | 'mp4' | 'embed';
  quality: string;
  referer?: string;
  origin?: string;
  subtitleUrl?: string;
}

/**
 * Parses `tracks:[...]` from miruro.cx/watch/<id>/x?ep=<ep> matching ani-cli v5.2.4.
 */
export function parseMiruroTracksHtml(
  html: string,
  audio: AnimeAudioMode
): ParsedMiruroStreamEntry[] {
  const tracksIdx = html.indexOf('tracks:[');
  if (tracksIdx === -1) return [];
  const configIdx = html.indexOf('],config:', tracksIdx);
  const tracksSlice =
    configIdx !== -1
      ? html.slice(tracksIdx + 8, configIdx)
      : html.slice(tracksIdx + 8, tracksIdx + 120000);

  const trackBlocks = tracksSlice
    .split(/\{track:"/)
    .slice(1)
    .map((b) => `{track:"${b}`);

  const wantedKinds = audio === 'dub' ? ['dub'] : ['ssub', 'sub'];
  const entries: ParsedMiruroStreamEntry[] = [];

  for (const kind of wantedKinds) {
    const block = trackBlocks.find((b) => b.startsWith(`{track:"${kind}"`));
    if (!block) continue;

    const providerBlocks = block
      .split(/\{provider:"/)
      .slice(1)
      .map((p) => `{provider:"${p}`);

    for (const prov of providerBlocks) {
      const provNameMatch = prov.match(/^\{provider:"([^"]+)"/);
      const provName = provNameMatch?.[1] || 'miruro';

      // Extract optional English subtitle URL from inline subtitle objects
      let subtitleUrl: string | undefined;
      const subMatch = prov.match(
        /language:"en(?:-[^"]+|g)?"[^}]*?file:"([^"]+)"/i
      );
      if (subMatch?.[1]) {
        subtitleUrl = subMatch[1];
      }

      const serverBlocks = prov
        .split(/\{server:"/)
        .slice(1)
        .map((s) => `{server:"${s}`);

      for (const srv of serverBlocks) {
        const srvNameMatch = srv.match(/^\{server:"([^"]+)"/);
        const srvName = srvNameMatch?.[1] || provName;
        const refererMatch = srv.match(/Referer:"([^"]+)"/);
        const originMatch = srv.match(/Origin:"([^"]+)"/);
        const referer = refererMatch?.[1];
        const origin =
          originMatch?.[1] ||
          (referer ? referer.match(/^(https?:\/\/[^/]+)/)?.[1] : undefined);

        const streamsMatch = srv.match(/streams:\[([^\]]*)\]/);
        if (!streamsMatch) continue;

        const streamObjs = streamsMatch[1]
          .split(/\},\{url:"/)
          .map((s, idx) => (idx === 0 ? s : `{url:"${s}`));

        for (const st of streamObjs) {
          const urlMatch = st.match(/url:"([^"]+)"/);
          if (!urlMatch?.[1] || !/^https?:\/\//i.test(urlMatch[1])) continue;
          const fmtMatch = st.match(/format:"([^"]+)"/);
          const qualMatch = st.match(/quality:"([^"]+)"/);
          const fmtStr = (fmtMatch?.[1] || '').toLowerCase();
          const format: 'hls' | 'mp4' | 'embed' =
            fmtStr.includes('hls') || /\.m3u8(\?|$)/i.test(urlMatch[1])
              ? 'hls'
              : fmtStr.includes('mp4') || /\.mp4(\?|$)/i.test(urlMatch[1])
              ? 'mp4'
              : 'embed';

          entries.push({
            server: `${provName} • ${srvName}`,
            url: urlMatch[1],
            format,
            quality: qualMatch?.[1] || (format === 'hls' ? 'HLS Auto' : 'Auto'),
            referer,
            origin,
            subtitleUrl,
          });
        }
      }
    }

    if (entries.length > 0) break;
  }

  return entries;
}

/**
 * Parses an HLS master playlist (#EXTM3U) into resolution-tagged variant URLs.
 */
export function parseM3u8Variants(
  playlist: string,
  baseUrl: string
): Array<{ quality: string; url: string }> {
  if (!playlist.includes('#EXTM3U')) return [];
  const originMatch = baseUrl.match(/^(https?:\/\/[^/]+)/);
  const origin = originMatch ? originMatch[1] : '';
  const baseNoQuery = baseUrl.split('?')[0];
  const baseDir = baseNoQuery.slice(0, baseNoQuery.lastIndexOf('/') + 1);

  const resolveUri = (uri: string): string => {
    const u = uri.trim();
    if (/^https?:\/\//i.test(u)) return u;
    if (u.startsWith('//')) return `https:${u}`;
    if (u.startsWith('/')) return `${origin}${u}`;
    return `${baseDir}${u}`;
  };

  const lines = playlist.split(/\r?\n/).map((l) => l.trim());
  const variants: Array<{ quality: string; url: string }> = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.startsWith('#EXT-X-STREAM-INF:')) continue;
    const resMatch = line.match(/RESOLUTION=\d+x(\d+)/i);
    const quality = resMatch ? `${resMatch[1]}p` : 'HLS Auto';
    const next = lines[i + 1];
    if (next && !next.startsWith('#')) {
      variants.push({ quality, url: resolveUri(next) });
    }
  }

  return variants;
}

export function stripHtmlTags(input?: string | null): string {
  if (!input) return '';
  return input
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function qualityScore(quality: string): number {
  const q = quality.toLowerCase();
  if (q.includes('2160') || q.includes('4k')) return 2160;
  if (q.includes('1080')) return 1080;
  if (q.includes('720')) return 720;
  if (q.includes('480')) return 480;
  if (q.includes('360')) return 360;
  if (q.includes('auto') || q.includes('default')) return 700;
  return 0;
}

export function sortAnimeSourcesByQuality(
  sources: AnimeEpisodeSource[],
  preferred: AnimeQuality = 'best'
): AnimeEpisodeSource[] {
  const copy = [...sources];
  if (preferred === 'worst') {
    return copy.sort((a, b) => qualityScore(a.quality) - qualityScore(b.quality));
  }
  const targetNum =
    preferred === 'best' ? 9999 : parseInt(preferred.replace(/\D/g, ''), 10) || 1080;

  return copy.sort((a, b) => {
    const qa = qualityScore(a.quality);
    const qb = qualityScore(b.quality);
    if (preferred === 'best') {
      if (qb !== qa) return qb - qa;
    } else {
      const da = qa === targetNum ? -1 : Math.abs(qa - targetNum);
      const db = qb === targetNum ? -1 : Math.abs(qb - targetNum);
      if (da !== db) return da - db;
    }
    const typeRank = (t: AnimeEpisodeSource['type']) =>
      t === 'mp4' ? 3 : t === 'hls' ? 2 : 1;
    return typeRank(b.type) - typeRank(a.type);
  });
}

function shellQuote(arg: string): string {
  return `'${arg.replace(/'/g, `'\\''`)}'`;
}

export function buildAniCliCommand(payload: AnimeLaunchCliPayload): string {
  const parts = ['ani-cli'];
  if (payload.quality && payload.quality !== 'best') {
    parts.push('-q', payload.quality.replace(/p$/i, ''));
  }
  if (payload.audio === 'dub') {
    parts.push('--dub');
  }
  if (payload.episode) {
    parts.push('-e', payload.episode);
  }
  parts.push(shellQuote(payload.title));
  return parts.join(' ');
}

export function buildMpvCommand(
  url: string,
  title: string,
  referer?: string,
  origin?: string
): string {
  const parts = ['mpv', '--force-window=immediate', `--title=${shellQuote(title)}`];
  const headers: string[] = [];
  if (referer) headers.push(`Referer: ${referer}`);
  if (origin) headers.push(`Origin: ${origin}`);
  if (headers.length > 0) {
    parts.push(`--http-header-fields=${shellQuote(headers.join(','))}`);
  }
  parts.push(shellQuote(url));
  return parts.join(' ');
}

// ============================================================================
// HTTP & Cache Helpers
// ============================================================================

async function fetchWithTimeout(
  url: string,
  init?: RequestInit,
  timeoutMs = 12000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...init,
      redirect: 'follow',
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} from ${url}`);
    }
    return res;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJsonWithTimeout<T>(
  url: string,
  init?: RequestInit,
  timeoutMs = 12000
): Promise<T> {
  const res = await fetchWithTimeout(url, init, timeoutMs);
  return (await res.json()) as T;
}

async function fetchTextWithTimeout(
  url: string,
  init?: RequestInit,
  timeoutMs = 12000
): Promise<string> {
  const res = await fetchWithTimeout(url, init, timeoutMs);
  return await res.text();
}

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

// ============================================================================
// AniList GraphQL Queries
// ============================================================================

const ANILIST_MEDIA_FIELDS = `
  id
  idMal
  title {
    english
    romaji
    native
  }
  season
  seasonYear
  status
  format
  episodes
  duration
  averageScore
  genres
  description(asHtml: false)
  coverImage {
    extraLarge
    large
  }
  bannerImage
  trailer {
    id
    site
  }
  nextAiringEpisode {
    episode
    airingAt
  }
  studios(isMain: true) {
    nodes {
      name
    }
  }
`;

const ANILIST_DISCOVER_QUERY = `
  query ($page: Int, $perPage: Int, $sort: [MediaSort], $status: MediaStatus, $format: MediaFormat, $genre: String, $search: String) {
    Page(page: $page, perPage: $perPage) {
      media(
        type: ANIME,
        isAdult: false,
        sort: $sort,
        status: $status,
        format: $format,
        genre: $genre,
        search: $search
      ) {
        ${ANILIST_MEDIA_FIELDS}
      }
    }
  }
`;

interface AniListRawMedia {
  id: number;
  idMal?: number;
  title?: { english?: string; romaji?: string; native?: string };
  season?: string;
  seasonYear?: number;
  status?: string;
  format?: string;
  episodes?: number | null;
  duration?: number;
  averageScore?: number;
  genres?: string[];
  description?: string;
  coverImage?: { extraLarge?: string; large?: string };
  bannerImage?: string;
  trailer?: { id?: string; site?: string };
  nextAiringEpisode?: { episode: number; airingAt: number } | null;
  studios?: { nodes?: Array<{ name: string }> };
}

function mapAniListMedia(raw: AniListRawMedia): AnimeTitleItem {
  const title =
    raw.title?.english || raw.title?.romaji || raw.title?.native || `Anime #${raw.id}`;
  return {
    id: `anilist:${raw.id}`,
    anilistId: raw.id,
    malId: raw.idMal,
    title,
    romajiTitle: raw.title?.romaji || undefined,
    nativeTitle: raw.title?.native || undefined,
    year: raw.seasonYear || 0,
    season: raw.season || undefined,
    status: raw.status || 'UNKNOWN',
    format: raw.format || 'TV',
    episodes: raw.episodes ?? null,
    nextAiringEpisode: raw.nextAiringEpisode ?? null,
    rating: raw.averageScore ? Number((raw.averageScore / 10).toFixed(1)) : 0,
    duration: raw.duration || undefined,
    genres: raw.genres || [],
    studios: (raw.studios?.nodes || []).map((n) => n.name).filter(Boolean),
    synopsis: stripHtmlTags(raw.description) || 'No synopsis available.',
    posterUrl: raw.coverImage?.extraLarge || raw.coverImage?.large || '',
    bannerUrl: raw.bannerImage || undefined,
    trailerYoutubeId:
      raw.trailer?.site === 'youtube' && raw.trailer.id ? raw.trailer.id : undefined,
    source: 'AniList',
  };
}

// ============================================================================
// Jikan v4 Fallback Mapper
// ============================================================================

interface JikanRawItem {
  mal_id: number;
  title: string;
  title_english?: string;
  title_japanese?: string;
  year?: number;
  season?: string;
  status?: string;
  type?: string;
  episodes?: number | null;
  score?: number;
  synopsis?: string;
  genres?: Array<{ name: string }>;
  studios?: Array<{ name: string }>;
  images?: { jpg?: { large_image_url?: string; image_url?: string } };
  trailer?: { youtube_id?: string };
}

function mapJikanMedia(raw: JikanRawItem): AnimeTitleItem {
  return {
    id: `mal:${raw.mal_id}`,
    malId: raw.mal_id,
    title: raw.title_english || raw.title,
    romajiTitle: raw.title,
    nativeTitle: raw.title_japanese || undefined,
    year: raw.year || 0,
    season: raw.season ? raw.season.toUpperCase() : undefined,
    status: raw.status?.toUpperCase().includes('AIRING') ? 'RELEASING' : 'FINISHED',
    format: (raw.type || 'TV').toUpperCase(),
    episodes: raw.episodes ?? null,
    nextAiringEpisode: null,
    rating: raw.score ? Number(raw.score.toFixed(1)) : 0,
    genres: (raw.genres || []).map((g) => g.name),
    studios: (raw.studios || []).map((s) => s.name),
    synopsis: stripHtmlTags(raw.synopsis) || 'No synopsis available.',
    posterUrl:
      raw.images?.jpg?.large_image_url || raw.images?.jpg?.image_url || '',
    trailerYoutubeId: raw.trailer?.youtube_id || undefined,
    source: 'Jikan',
  };
}

// ============================================================================
// AnimeService
// ============================================================================

export class AnimeService {
  private cache = new Map<string, CacheEntry<AnimeTitleItem[]>>();
  private cachedTools: AnimeToolInfo | null = null;
  private readonly cacheTtlMs = 5 * 60 * 1000;

  private getLocalAniCliPath(): string {
    return path.join(os.homedir(), '.local', 'bin', 'ani-cli');
  }

  async resolveBinaryPath(name: string): Promise<string | null> {
    if (name === 'ani-cli' && process.platform !== 'win32') {
      const localBin = this.getLocalAniCliPath();
      if (fs.existsSync(localBin)) return localBin;
    }
    const checker = process.platform === 'win32' ? 'where' : 'which';
    try {
      const { stdout } = await execFileAsync(checker, [name], { timeout: 2500 });
      const first = stdout.trim().split(/\r?\n/)[0];
      return first || name;
    } catch {
      return null;
    }
  }

  async hasBinary(name: string): Promise<boolean> {
    return Boolean(await this.resolveBinaryPath(name));
  }

  async detectTools(force = false): Promise<AnimeToolInfo> {
    if (this.cachedTools && !force) return this.cachedTools;
    const [aniCli, mpv, vlc, ffplay, ffmpeg, ytDlp, curl] = await Promise.all([
      this.hasBinary('ani-cli'),
      this.hasBinary('mpv'),
      this.hasBinary('vlc'),
      this.hasBinary('ffplay'),
      this.hasBinary('ffmpeg'),
      this.hasBinary('yt-dlp'),
      this.hasBinary('curl'),
    ]);
    this.cachedTools = {
      aniCli,
      mpv,
      vlc,
      ffplay,
      ffmpeg,
      ytDlp,
      curl,
      platform: process.platform,
    };
    return this.cachedTools;
  }

  /**
   * Downloads the official latest pystardust/ani-cli script into ~/.local/bin/ani-cli
   * on Linux/macOS so Kinetix can launch it seamlessly even when not pre-installed.
   */
  async installAniCli(): Promise<AnimeLaunchResult> {
    if (process.platform === 'win32') {
      return {
        ok: false,
        message:
          'On Windows, install ani-cli via Scoop (`scoop install ani-cli`) or WSL. Kinetix built-in Miruro resolver still works natively on Windows!',
      };
    }

    try {
      const script = await fetchTextWithTimeout(
        ANI_CLI_RAW_URL,
        { headers: { 'User-Agent': 'Kinetix-AniCli-Installer/1.0' } },
        15000
      );
      if (!script.includes('version_number=') || !script.startsWith('#!/bin/sh')) {
        throw new Error('Downloaded script did not match expected ani-cli header.');
      }
      const targetDir = path.dirname(this.getLocalAniCliPath());
      if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
      }
      const targetPath = this.getLocalAniCliPath();
      fs.writeFileSync(targetPath, script, { mode: 0o755 });
      fs.chmodSync(targetPath, 0o755);
      this.cachedTools = null;
      return {
        ok: true,
        message: `Installed ani-cli to ${targetPath}`,
      };
    } catch (err) {
      return {
        ok: false,
        message:
          err instanceof Error
            ? `Failed to install ani-cli: ${err.message}`
            : 'Failed to download ani-cli.',
      };
    }
  }

  async discoverAnime(
    category: AnimeCategory = 'trending',
    genre?: string,
    forceRefresh = false
  ): Promise<AnimeTitleItem[]> {
    const cacheKey = `discover:${category}:${genre || 'all'}`;
    if (!forceRefresh) {
      const hit = this.cache.get(cacheKey);
      if (hit && hit.expiresAt > Date.now()) return hit.data;
    }

    const variables: Record<string, unknown> = {
      page: 1,
      perPage: 24,
    };

    switch (category) {
      case 'trending':
        variables.sort = ['TRENDING_DESC', 'POPULARITY_DESC'];
        break;
      case 'popular':
        variables.sort = ['POPULARITY_DESC'];
        break;
      case 'airing':
        variables.sort = ['TRENDING_DESC', 'POPULARITY_DESC'];
        variables.status = 'RELEASING';
        break;
      case 'top':
        variables.sort = ['SCORE_DESC', 'POPULARITY_DESC'];
        break;
      case 'movies':
        variables.sort = ['POPULARITY_DESC'];
        variables.format = 'MOVIE';
        break;
    }
    if (genre && genre !== 'All') {
      variables.genre = genre;
    }

    try {
      const resp = await fetchJsonWithTimeout<{
        data?: { Page?: { media?: AniListRawMedia[] } };
      }>(ANILIST_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          query: ANILIST_DISCOVER_QUERY,
          variables,
        }),
      });
      const list = (resp.data?.Page?.media || []).map(mapAniListMedia);
      if (list.length > 0) {
        this.cache.set(cacheKey, { data: list, expiresAt: Date.now() + this.cacheTtlMs });
        return list;
      }
    } catch {
      // Fallback to Jikan v4 below
    }

    return this.discoverJikanFallback(category);
  }

  private async discoverJikanFallback(category: AnimeCategory): Promise<AnimeTitleItem[]> {
    try {
      const params = new URLSearchParams({ limit: '24', sfw: 'true' });
      if (category === 'airing') {
        params.set('filter', 'airing');
      } else if (category === 'popular') {
        params.set('filter', 'bypopularity');
      } else if (category === 'movies') {
        params.set('type', 'movie');
      }
      const resp = await fetchJsonWithTimeout<{ data?: JikanRawItem[] }>(
        `${JIKAN_BASE}/top/anime?${params.toString()}`
      );
      return (resp.data || []).map(mapJikanMedia);
    } catch {
      return [];
    }
  }

  async searchAnime(query: string, genre?: string): Promise<AnimeTitleItem[]> {
    const trimmed = query.trim();
    if (!trimmed) {
      return this.discoverAnime('trending', genre, false);
    }

    const variables: Record<string, unknown> = {
      page: 1,
      perPage: 24,
      search: trimmed,
      sort: ['SEARCH_MATCH', 'POPULARITY_DESC'],
    };
    if (genre && genre !== 'All') {
      variables.genre = genre;
    }

    try {
      const resp = await fetchJsonWithTimeout<{
        data?: { Page?: { media?: AniListRawMedia[] } };
      }>(ANILIST_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          query: ANILIST_DISCOVER_QUERY,
          variables,
        }),
      });
      const list = (resp.data?.Page?.media || []).map(mapAniListMedia);
      if (list.length > 0) return list;
    } catch {
      // Fallback to Jikan
    }

    try {
      const params = new URLSearchParams({ q: trimmed, limit: '24', sfw: 'true' });
      const resp = await fetchJsonWithTimeout<{ data?: JikanRawItem[] }>(
        `${JIKAN_BASE}/anime?${params.toString()}`
      );
      return (resp.data || []).map(mapJikanMedia);
    } catch {
      return [];
    }
  }

  // ==========================================================================
  // Live Miruro Resolver (matching pystardust/ani-cli v5.2.4)
  // ==========================================================================

  private async searchMiruroShow(
    title: string,
    anilistId?: number,
    malId?: number
  ): Promise<MiruroShowSummary | null> {
    const url = `${MIRURO_BASE}/search?q=${encodeURIComponent(title)}`;
    const html = await fetchTextWithTimeout(url, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    const shows = parseMiruroSearchHtml(html);
    if (shows.length === 0) return null;

    if (anilistId) {
      const byAni = shows.find((s) => s.anilistId === String(anilistId));
      if (byAni) return byAni;
    }
    if (malId) {
      const byMal = shows.find((s) => s.malId === String(malId));
      if (byMal) return byMal;
    }
    const lower = title.toLowerCase().trim();
    const byTitle = shows.find(
      (s) =>
        s.english?.toLowerCase().trim() === lower ||
        s.romaji?.toLowerCase().trim() === lower
    );
    return byTitle || shows[0];
  }

  async getEpisodes(
    title: string,
    totalEpisodesHint?: number | null,
    anilistId?: number,
    malId?: number
  ): Promise<AnimeEpisodeListResult> {
    try {
      const show = await this.searchMiruroShow(title, anilistId, malId);
      if (show) {
        const watchHtml = await fetchTextWithTimeout(
          `${MIRURO_BASE}/watch/${show.id}/x?ep=1`,
          {
            headers: {
              'User-Agent': USER_AGENT,
              Accept: 'text/html,application/xhtml+xml',
            },
          }
        );
        let parsedEps = parseMiruroEpisodesHtml(watchHtml);
        if (parsedEps.length === 0 && show.totalCount > 0) {
          parsedEps = Array.from({ length: show.totalCount }, (_, i) => String(i + 1));
        }

        const subEps =
          show.subCount > 0 && show.subCount < parsedEps.length
            ? parsedEps.slice(0, show.subCount)
            : parsedEps;
        const dubEps =
          show.dubCount > 0
            ? parsedEps.slice(0, Math.min(show.dubCount, parsedEps.length))
            : [];

        if (subEps.length > 0 || dubEps.length > 0) {
          return {
            showId: show.id,
            showTitle: show.english || show.romaji || title,
            availableSub: subEps,
            availableDub: dubEps,
            source: 'Miruro',
          };
        }
      }
    } catch {
      // Fall through to generated list from AniList metadata
    }

    const count = Math.min(Math.max(totalEpisodesHint || 12, 1), 1500);
    const generated = Array.from({ length: count }, (_, i) => String(i + 1));
    return {
      showId: '',
      showTitle: title,
      availableSub: generated,
      availableDub: generated,
      source: 'Generated',
      note: 'Upstream stream index could not be reached right now. You can still launch ani-cli or search torrents in Discover.',
    };
  }

  async resolveEpisodeStreams(
    payload: AnimeResolvePayload
  ): Promise<AnimeStreamResolveResult> {
    const preferredQuality: AnimeQuality = payload.preferredQuality || 'best';
    const cliCommand = buildAniCliCommand({
      title: payload.title,
      episode: payload.episode,
      audio: payload.audio,
      quality: preferredQuality,
    });

    let showId = payload.showId || '';
    try {
      if (!showId) {
        const found = await this.searchMiruroShow(
          payload.title,
          payload.anilistId,
          payload.malId
        );
        if (found) showId = found.id;
      }

      if (!showId) {
        return {
          showId: '',
          episode: payload.episode,
          audio: payload.audio,
          sources: [],
          cliCommand,
          note: 'No matching show found on Miruro index. Try launching ani-cli or searching torrents in Discover.',
        };
      }

      const watchHtml = await fetchTextWithTimeout(
        `${MIRURO_BASE}/watch/${showId}/x?ep=${encodeURIComponent(payload.episode)}`,
        {
          headers: {
            'User-Agent': USER_AGENT,
            Accept: 'text/html,application/xhtml+xml',
          },
        }
      );

      const rawEntries = parseMiruroTracksHtml(watchHtml, payload.audio);
      const extracted: AnimeEpisodeSource[] = [];

      // Expand HLS master playlists in parallel (up to 6 servers to keep latency crisp)
      await Promise.all(
        rawEntries.slice(0, 6).map(async (entry) => {
          if (entry.format === 'hls') {
            try {
              const headers: Record<string, string> = { 'User-Agent': USER_AGENT };
              if (entry.referer) headers['Referer'] = entry.referer;
              if (entry.origin) headers['Origin'] = entry.origin;
              const playlist = await fetchTextWithTimeout(entry.url, { headers }, 7000);
              const variants = parseM3u8Variants(playlist, entry.url);
              if (variants.length > 0) {
                for (const v of variants) {
                  extracted.push({
                    provider: entry.server,
                    url: v.url,
                    quality: v.quality,
                    type: 'hls',
                    referer: entry.referer,
                    origin: entry.origin,
                    subtitleUrl: entry.subtitleUrl,
                    audio: payload.audio,
                  });
                }
                return;
              }
            } catch {
              // Keep master playlist URL as fallback
            }
          }

          extracted.push({
            provider: entry.server,
            url: entry.url,
            quality: entry.quality,
            type: entry.format,
            referer: entry.referer,
            origin: entry.origin,
            subtitleUrl: entry.subtitleUrl,
            audio: payload.audio,
          });
        })
      );

      const seen = new Set<string>();
      const unique = extracted.filter((s) => {
        if (seen.has(s.url)) return false;
        seen.add(s.url);
        return true;
      });

      const sorted = sortAnimeSourcesByQuality(unique, preferredQuality);
      const top = sorted.find((s) => s.type === 'mp4' || s.type === 'hls');

      return {
        showId,
        episode: payload.episode,
        audio: payload.audio,
        sources: sorted,
        cliCommand,
        mpvCommand: top
          ? buildMpvCommand(
              top.url,
              `${payload.title} — Ep ${payload.episode}`,
              top.referer,
              top.origin
            )
          : undefined,
        note:
          sorted.length === 0
            ? 'No playable streams found for this episode. Try launching ani-cli or searching torrents in Discover.'
            : undefined,
      };
    } catch {
      return {
        showId,
        episode: payload.episode,
        audio: payload.audio,
        sources: [],
        cliCommand,
        note: 'Upstream Miruro resolver could not be reached. You can still copy/launch ani-cli or search torrents in Discover.',
      };
    }
  }

  // ==========================================================================
  // Detached External Player & Terminal ani-cli Launchers
  // ==========================================================================

  async playExternal(payload: AnimePlayExternalPayload): Promise<AnimeLaunchResult> {
    if (!/^https?:\/\//i.test(payload.url)) {
      return { ok: false, message: 'Invalid stream URL.' };
    }

    const player: AnimeExternalPlayer = payload.player;
    const binPath = await this.resolveBinaryPath(player);
    if (!binPath) {
      return {
        ok: false,
        message: `${player} is not installed on this system.`,
      };
    }

    const args: string[] = [];
    if (player === 'mpv') {
      args.push('--force-window=immediate', `--title=${payload.title}`);
      const headers: string[] = [];
      if (payload.referer) headers.push(`Referer: ${payload.referer}`);
      if (payload.origin) headers.push(`Origin: ${payload.origin}`);
      if (headers.length > 0) {
        args.push(`--http-header-fields=${headers.join(',')}`);
      }
      if (payload.subtitleUrl) {
        args.push(`--sub-file=${payload.subtitleUrl}`);
      }
      args.push(payload.url);
    } else if (player === 'vlc') {
      args.push(`--meta-title=${payload.title}`);
      if (payload.referer) {
        args.push(`:http-referrer=${payload.referer}`);
      }
      args.push(payload.url);
    } else {
      args.push('-window_title', payload.title);
      if (payload.referer || payload.origin) {
        const hdr = [
          payload.referer ? `Referer: ${payload.referer}` : '',
          payload.origin ? `Origin: ${payload.origin}` : '',
        ]
          .filter(Boolean)
          .join('\r\n');
        args.push('-headers', `${hdr}\r\n`);
      }
      args.push(payload.url);
    }

    try {
      const child = spawn(binPath, args, {
        detached: true,
        stdio: 'ignore',
      });
      child.unref();
      return { ok: true, message: `Launched ${player} for “${payload.title}”.` };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : `Failed to launch ${player}.`,
      };
    }
  }

  async launchAniCli(payload: AnimeLaunchCliPayload): Promise<AnimeLaunchResult> {
    const aniCliPath = await this.resolveBinaryPath('ani-cli');
    if (!aniCliPath) {
      return {
        ok: false,
        message:
          'ani-cli is not installed yet. Click "Install ani-cli" in the Anime Hub toolbar.',
      };
    }

    const aniArgs: string[] = [];
    if (payload.quality && payload.quality !== 'best') {
      aniArgs.push('-q', payload.quality.replace(/p$/i, ''));
    }
    if (payload.audio === 'dub') {
      aniArgs.push('--dub');
    }
    if (payload.episode) {
      aniArgs.push('-e', payload.episode);
    }
    aniArgs.push(payload.title);

    try {
      if (process.platform === 'linux') {
        const terminals: Array<{ bin: string; prefix: string[] }> = [
          { bin: 'x-terminal-emulator', prefix: ['-e'] },
          { bin: 'gnome-terminal', prefix: ['--'] },
          { bin: 'konsole', prefix: ['-e'] },
          { bin: 'xfce4-terminal', prefix: ['-x'] },
          { bin: 'kitty', prefix: [] },
          { bin: 'alacritty', prefix: ['-e'] },
          { bin: 'xterm', prefix: ['-e'] },
        ];
        for (const term of terminals) {
          if (await this.hasBinary(term.bin)) {
            const child = spawn(term.bin, [...term.prefix, aniCliPath, ...aniArgs], {
              detached: true,
              stdio: 'ignore',
            });
            child.unref();
            return { ok: true, message: `Launched ani-cli in ${term.bin}.` };
          }
        }
      } else if (process.platform === 'darwin') {
        const cmd = buildAniCliCommand(payload).replace(/^ani-cli/, shellQuote(aniCliPath));
        const child = spawn(
          'osascript',
          ['-e', `tell application "Terminal" to do script "${cmd.replace(/"/g, '\\"')}"`],
          { detached: true, stdio: 'ignore' }
        );
        child.unref();
        return { ok: true, message: 'Launched ani-cli in Terminal.' };
      }

      const child = spawn(aniCliPath, aniArgs, {
        detached: true,
        stdio: 'ignore',
      });
      child.unref();
      return { ok: true, message: 'Launched ani-cli.' };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Failed to launch ani-cli.',
      };
    }
  }
}

export const animeService = new AnimeService();
