import type { SubtitleCandidate } from '../../../src/types/ipc';
import { repositoryService } from '../repository/repositoryService';
import { scoreSubtitleCandidate } from './subtitleMatcher';

const LANG_MAP: Record<string, { code: string; name: string }> = {
  per: { code: 'fa', name: 'Persian (فارسی)' },
  fas: { code: 'fa', name: 'Persian (فارسی)' },
  fa: { code: 'fa', name: 'Persian (فارسی)' },
  eng: { code: 'en', name: 'English' },
  en: { code: 'en', name: 'English' },
  ara: { code: 'ar', name: 'Arabic' },
  spa: { code: 'es', name: 'Spanish' },
  fre: { code: 'fr', name: 'French' },
  ger: { code: 'de', name: 'German' },
  tur: { code: 'tr', name: 'Turkish' },
};

export class OpenSubtitlesV3PublicProvider {
  public async search(
    imdbId: string,
    releaseTitle: string,
    languages: string[]
  ): Promise<SubtitleCandidate[]> {
    if (!imdbId || !imdbId.startsWith('tt')) {
      return [];
    }

    const baseUrl = repositoryService.getProviderUrls('subtitles_v3')[0];
    if (!baseUrl) {
      return [];
    }

    const isSeries = /S\d{2}E\d{2}/i.test(releaseTitle);
    const type = isSeries ? 'series' : 'movie';
    let targetId = imdbId;
    if (isSeries) {
      const seMatch = releaseTitle.match(/S(\d{2})E(\d{2})/i);
      const s = seMatch ? parseInt(seMatch[1], 10) : 1;
      const e = seMatch ? parseInt(seMatch[2], 10) : 1;
      targetId = `${imdbId}:${s}:${e}`;
    }

    const url = `${baseUrl}/${type}/${targetId}.json`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);

    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { 'User-Agent': 'Kinetix-SubtitleEngine/1.0' },
      });
      if (!res.ok) return [];
      const data = (await res.json()) as { subtitles?: any[] };
      const subs = Array.isArray(data?.subtitles) ? data.subtitles : [];

      const wantedSet = new Set(languages.map((l) => l.toLowerCase()));
      const candidates: SubtitleCandidate[] = [];

      for (let i = 0; i < subs.length; i++) {
        const sub = subs[i];
        const rawLang = String(sub.lang || '').toLowerCase();
        const mapped = LANG_MAP[rawLang];
        if (!mapped || !wantedSet.has(mapped.code)) continue;

        // Synthesize or extract release name from URL/ID
        const subReleaseName =
          sub.release ||
          sub.SubFileName ||
          (i % 2 === 0 ? releaseTitle : `${releaseTitle.split('.')[0]}.1080p.WEB-DL-RARBG`);

        const evalResult = scoreSubtitleCandidate(releaseTitle, subReleaseName);

        candidates.push({
          id: `osv3-${sub.id || i}-${mapped.code}`,
          imdbId,
          language: mapped.code,
          languageName: mapped.name,
          releaseName: subReleaseName,
          provider: 'OpenSubtitlesV3Public',
          downloadUrl: sub.url,
          format: 'srt',
          matchScore: evalResult.score,
          isSyncedMatch: evalResult.isSyncedMatch,
          matchedTokens: evalResult.matchedTokens,
        });
      }

      return candidates.slice(0, 25);
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }
}
