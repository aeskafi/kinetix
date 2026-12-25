import fs from 'node:fs';
import type { SubtitleCandidate } from '../../../src/types/ipc';
import { scoreSubtitleCandidate } from './subtitleMatcher';

export class OpenSubtitlesOfficialProvider {
  private readonly baseUrl = 'https://api.opensubtitles.com/api/v1';

  /**
   * Computes OpenSubtitles 64-bit file hash (size + first 64KB + last 64KB)
   */
  public computeMovieHash(filePath: string): string | null {
    try {
      if (!fs.existsSync(filePath)) return null;
      const stat = fs.statSync(filePath);
      const fileSize = stat.size;
      if (fileSize < 131072) return null; // must be >= 128KB

      const chunkSize = 65536;
      const fd = fs.openSync(filePath, 'r');
      const headBuf = Buffer.alloc(chunkSize);
      const tailBuf = Buffer.alloc(chunkSize);

      fs.readSync(fd, headBuf, 0, chunkSize, 0);
      fs.readSync(fd, tailBuf, 0, chunkSize, fileSize - chunkSize);
      fs.closeSync(fd);

      let hash = BigInt(fileSize);
      const uint64Max = BigInt('0xffffffffffffffff');

      for (let i = 0; i < chunkSize; i += 8) {
        hash = (hash + headBuf.readBigUInt64LE(i)) & uint64Max;
        hash = (hash + tailBuf.readBigUInt64LE(i)) & uint64Max;
      }

      return hash.toString(16).padStart(16, '0');
    } catch {
      return null;
    }
  }

  public async search(
    imdbId: string | undefined,
    releaseTitle: string,
    languages: string[],
    apiKey: string,
    videoFilePath?: string
  ): Promise<SubtitleCandidate[]> {
    if (!apiKey || !apiKey.trim()) return [];

    const params = new URLSearchParams();
    if (imdbId && imdbId.startsWith('tt')) {
      params.set('imdb_id', imdbId.replace(/^tt/, ''));
    }
    params.set('query', releaseTitle);
    params.set('languages', languages.join(','));

    if (videoFilePath) {
      const moviehash = this.computeMovieHash(videoFilePath);
      if (moviehash) {
        params.set('moviehash', moviehash);
      }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);

    try {
      const res = await fetch(`${this.baseUrl}/subtitles?${params.toString()}`, {
        signal: controller.signal,
        headers: {
          'Api-Key': apiKey.trim(),
          'User-Agent': 'Kinetix v1.0.2',
          Accept: 'application/json',
        },
      });
      if (!res.ok) return [];
      const json = (await res.json()) as { data?: any[] };
      const items = Array.isArray(json?.data) ? json.data : [];

      return items.slice(0, 20).map((item: any, idx: number): SubtitleCandidate => {
        const attr = item.attributes || {};
        const releaseName = attr.release || attr.files?.[0]?.file_name || releaseTitle;
        const lang = (attr.language || 'en').toLowerCase();
        const fileId = attr.files?.[0]?.file_id;
        const evalResult = scoreSubtitleCandidate(releaseTitle, releaseName);
        const hashMatched = Boolean(attr.moviehash_match);

        return {
          id: `os-official-${item.id || idx}`,
          imdbId: imdbId || 'tt0000000',
          language: lang === 'fa' || lang === 'per' ? 'fa' : lang,
          languageName: lang === 'fa' || lang === 'per' ? 'Persian (فارسی)' : 'English',
          releaseName,
          provider: 'OpenSubtitlesOfficial',
          downloadUrl: fileId
            ? `os-official-file://${fileId}`
            : attr.url || '',
          format: 'srt',
          matchScore: hashMatched ? 100 : evalResult.score,
          isSyncedMatch: hashMatched || evalResult.isSyncedMatch,
          matchedTokens: hashMatched
            ? ['OS-Hash-Verified', ...evalResult.matchedTokens]
            : evalResult.matchedTokens,
          hearingImpaired: Boolean(attr.hearing_impaired),
        };
      });
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }
}
