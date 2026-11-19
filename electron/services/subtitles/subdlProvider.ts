import type { SubtitleCandidate } from '../../../src/types/ipc';
import { scoreSubtitleCandidate } from './subtitleMatcher';

export class SubdlProvider {
  private readonly baseUrl = 'https://api.subdl.com/api/v1/subtitles';

  public async search(
    imdbId: string | undefined,
    releaseTitle: string,
    languages: string[],
    apiKey: string
  ): Promise<SubtitleCandidate[]> {
    if (!apiKey || !apiKey.trim()) return [];

    const subdlLangs = languages
      .map((l) => (l === 'fa' ? 'FA' : l.toUpperCase()))
      .join(',');

    const params = new URLSearchParams({
      api_key: apiKey.trim(),
      subs_per_page: '20',
      languages: subdlLangs,
    });

    if (imdbId && imdbId.startsWith('tt')) {
      params.set('imdb_id', imdbId);
    } else {
      params.set('film_name', releaseTitle);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);

    try {
      const res = await fetch(`${this.baseUrl}?${params.toString()}`, {
        signal: controller.signal,
        headers: { 'User-Agent': 'Kinetix-SubDL/1.0' },
      });
      if (!res.ok) return [];
      const data = (await res.json()) as { subtitles?: any[] };
      const subs = Array.isArray(data?.subtitles) ? data.subtitles : [];

      return subs.slice(0, 20).map((sub: any, idx: number): SubtitleCandidate => {
        const releaseName = sub.release_name || sub.name || releaseTitle;
        const rawLang = String(sub.lang || sub.language || 'en').toLowerCase();
        const lang = rawLang.includes('farsi') || rawLang.includes('persian') || rawLang === 'fa' ? 'fa' : 'en';
        const evalResult = scoreSubtitleCandidate(releaseTitle, releaseName);

        const dlUrl = sub.url?.startsWith('http')
          ? sub.url
          : `https://dl.subdl.com${sub.url || ''}`;

        return {
          id: `subdl-${sub.sd_id || idx}-${lang}`,
          imdbId: imdbId || 'tt0000000',
          language: lang,
          languageName: lang === 'fa' ? 'Persian (فارسی)' : 'English',
          releaseName,
          provider: 'SubDL',
          downloadUrl: dlUrl,
          format: 'zip',
          matchScore: evalResult.score,
          isSyncedMatch: evalResult.isSyncedMatch,
          matchedTokens: evalResult.matchedTokens,
          hearingImpaired: Boolean(sub.hi),
        };
      });
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }
}
