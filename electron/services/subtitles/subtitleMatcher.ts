export interface ReleaseTokens {
  releaseGroup: string | null;
  source: string | null;
  resolution: string | null;
  rawTokens: string[];
}

export interface SubtitleMatchEvaluation {
  score: number; // 0 to 100
  isSyncedMatch: boolean;
  matchedTokens: string[];
}

const RELEASE_GROUPS = [
  'YIFY',
  'YTS',
  'RARBG',
  'PSA',
  'GalaxyRG',
  'EVO',
  'NTb',
  'FLUX',
  'CMRG',
  'AMZN',
  'NF',
  'SPARKS',
  'MeGusta',
  'FGT',
  'ettv',
  'TGx',
];

const SOURCES: Array<{ canonical: string; pattern: RegExp }> = [
  { canonical: 'BluRay', pattern: /\b(bluray|blu-ray|bdrip|brrip|remux)\b/i },
  { canonical: 'WEB-DL', pattern: /\b(web-dl|webdl)\b/i },
  { canonical: 'WEBRip', pattern: /\b(webrip|web-rip)\b/i },
  { canonical: 'HDRip', pattern: /\b(hdrip|hd-rip|hdtv)\b/i },
];

const RESOLUTIONS = ['2160p', '1080p', '720p', '480p'];

export function extractReleaseTokens(filenameOrTitle: string): ReleaseTokens {
  const normalized = filenameOrTitle.replace(/[._[\]()]/g, ' ');
  const rawTokens = normalized
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);

  let releaseGroup: string | null = null;
  for (const group of RELEASE_GROUPS) {
    const regex = new RegExp(`\\b${group}\\b`, 'i');
    if (regex.test(normalized) || filenameOrTitle.toUpperCase().endsWith(`-${group.toUpperCase()}`)) {
      releaseGroup = group.toUpperCase() === 'YTS' ? 'YIFY' : group;
      break;
    }
  }

  if (!releaseGroup) {
    const suffixMatch = filenameOrTitle.match(/-([A-Za-z0-9]{2,12})(?:\.(?:mkv|mp4|avi|srt|zip))?$/i);
    if (suffixMatch) {
      releaseGroup = suffixMatch[1];
    }
  }

  let source: string | null = null;
  for (const s of SOURCES) {
    if (s.pattern.test(normalized)) {
      source = s.canonical;
      break;
    }
  }

  let resolution: string | null = null;
  for (const res of RESOLUTIONS) {
    if (new RegExp(`\\b${res}\\b`, 'i').test(normalized)) {
      resolution = res;
      break;
    }
  }
  if (!resolution && /\b(4k|uhd)\b/i.test(normalized)) {
    resolution = '2160p';
  }

  return {
    releaseGroup,
    source,
    resolution,
    rawTokens,
  };
}

/**
 * Release-Sync Scoring Algorithm:
 * - Release Group match: +45 points
 * - Source (BluRay / WEB-DL / WEBRip / HDRip) match: +35 points
 * - Resolution (2160p / 1080p / 720p) match: +20 points
 * Exact Release Group + Source match (>= 80 pts) earns the "Synced Match" badge.
 */
export function scoreSubtitleCandidate(
  videoReleaseTitle: string,
  candidateReleaseName: string
): SubtitleMatchEvaluation {
  const video = extractReleaseTokens(videoReleaseTitle);
  const candidate = extractReleaseTokens(candidateReleaseName);

  let score = 0;
  const matchedTokens: string[] = [];

  const groupMatched =
    Boolean(video.releaseGroup) &&
    Boolean(candidate.releaseGroup) &&
    video.releaseGroup!.toLowerCase() === candidate.releaseGroup!.toLowerCase();

  if (groupMatched && video.releaseGroup) {
    score += 45;
    matchedTokens.push(video.releaseGroup);
  }

  const sourceMatched =
    Boolean(video.source) &&
    Boolean(candidate.source) &&
    video.source!.toLowerCase() === candidate.source!.toLowerCase();

  if (sourceMatched && video.source) {
    score += 35;
    matchedTokens.push(video.source);
  }

  const resolutionMatched =
    Boolean(video.resolution) &&
    Boolean(candidate.resolution) &&
    video.resolution!.toLowerCase() === candidate.resolution!.toLowerCase();

  if (resolutionMatched && video.resolution) {
    score += 20;
    matchedTokens.push(video.resolution);
  }

  // Bonus partial token overlap if metadata is sparse
  if (score === 0) {
    const vSet = new Set(video.rawTokens.map((t) => t.toLowerCase()));
    let overlap = 0;
    for (const tok of candidate.rawTokens) {
      if (tok.length > 3 && vSet.has(tok.toLowerCase())) {
        overlap++;
      }
    }
    score = Math.min(35, overlap * 10);
  }

  const isSyncedMatch = (groupMatched && sourceMatched) || score >= 80;

  return {
    score: Math.min(100, score),
    isSyncedMatch,
    matchedTokens,
  };
}
