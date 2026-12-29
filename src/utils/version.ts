import pkg from '../../package.json';

export const APP_VERSION: string = pkg.version;
export const GITHUB_REPO = 'aeskafi/kinetix';

/**
 * Compares two semver strings (e.g. "1.5.3" vs "1.6.0").
 * Returns > 0 if `a` is newer than `b`, < 0 if older, 0 if equal.
 */
export function compareVersions(a: string, b: string): number {
  const cleanA = a.replace(/^v/i, '').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  const cleanB = b.replace(/^v/i, '').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(cleanA.length, cleanB.length, 3);
  for (let i = 0; i < len; i++) {
    const x = cleanA[i] ?? 0;
    const y = cleanB[i] ?? 0;
    if (x !== y) return x - y;
  }
  return 0;
}
