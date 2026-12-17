import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import type {
  BilingualAlias,
  CatalogPack,
  KinetixRepositoryBundle,
  MediaRegion,
  MediaSearchItem,
  ProviderEndpointConfig,
  ProviderEndpointKind,
  RepositoryExportOptions,
  RepositoryImportMode,
  RepositoryImportResult,
  RepositorySummary,
  TrackerEntry,
} from '../../../src/types/ipc';

export function resolveKinetixUserDataDir(): string {
  if (process.platform === 'win32') {
    return path.join(
      process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'),
      'Kinetix'
    );
  }
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', 'Kinetix');
  }
  return path.join(os.homedir(), '.config', 'kinetix');
}

export function createEmptyRepository(): KinetixRepositoryBundle {
  return {
    schema: 'kinetix-repository-v1',
    name: 'My Kinetix Repository',
    description:
      'Import kinetix-default-repo.json or add your own trackers, indexers, and media catalogs.',
    version: '1.0.0',
    updatedAt: new Date().toISOString(),
    trackerSubscriptions: [],
    trackers: [],
    providers: [],
    catalogPacks: [],
    trailerIds: {},
    bilingualAliases: [],
  };
}

function isValidTrackerUrl(line: string): boolean {
  return /^(udp|http|https|ws|wss):\/\/\S+/i.test(line.trim());
}

function extractInfoHash(magnetUri?: string): string | undefined {
  if (!magnetUri) return undefined;
  const m = magnetUri.match(/xt=urn:btih:([a-fA-F0-9]{32,40}|[A-Za-z2-7]{32})/i);
  return m ? m[1].toLowerCase() : undefined;
}

export class RepositoryService {
  private readonly repoPath: string;
  private bundle: KinetixRepositoryBundle;
  private listeners = new Set<() => void>();

  constructor(userDataDir?: string) {
    const dir = userDataDir || resolveKinetixUserDataDir();
    try {
      fs.mkdirSync(dir, { recursive: true });
    } catch {
      // Directory may be created lazily on save() in sandboxed/test environments
    }
    this.repoPath = path.join(dir, 'kinetix-repositories.json');
    this.bundle = createEmptyRepository();
    this.load();
  }

  public getRepoPath(): string {
    return this.repoPath;
  }

  public onChanged(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private emitChanged(): void {
    for (const cb of this.listeners) {
      try {
        cb();
      } catch {
        // ignore subscriber errors
      }
    }
  }

  public load(): void {
    try {
      if (fs.existsSync(this.repoPath)) {
        const raw = fs.readFileSync(this.repoPath, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<KinetixRepositoryBundle>;
        this.bundle = {
          ...createEmptyRepository(),
          ...parsed,
          trackerSubscriptions: Array.isArray(parsed.trackerSubscriptions)
            ? parsed.trackerSubscriptions
            : [],
          trackers: Array.isArray(parsed.trackers) ? parsed.trackers : [],
          providers: Array.isArray(parsed.providers) ? parsed.providers : [],
          catalogPacks: Array.isArray(parsed.catalogPacks) ? parsed.catalogPacks : [],
          trailerIds:
            parsed.trailerIds && typeof parsed.trailerIds === 'object'
              ? parsed.trailerIds
              : {},
          bilingualAliases: Array.isArray(parsed.bilingualAliases)
            ? parsed.bilingualAliases
            : [],
        };
      } else {
        this.bundle = createEmptyRepository();
      }
    } catch (err) {
      console.warn('[RepositoryService] Failed to load repository file, using empty state:', err);
      this.bundle = createEmptyRepository();
    }
  }

  public save(): void {
    this.bundle.updatedAt = new Date().toISOString();
    const tmp = `${this.repoPath}.tmp`;
    fs.mkdirSync(path.dirname(this.repoPath), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify(this.bundle, null, 2), {
      encoding: 'utf-8',
      mode: 0o600,
    });
    fs.renameSync(tmp, this.repoPath);
    this.emitChanged();
  }

  public getBundle(): KinetixRepositoryBundle {
    return JSON.parse(JSON.stringify(this.bundle)) as KinetixRepositoryBundle;
  }

  public getSummary(): RepositorySummary {
    const enabledTrackers = this.bundle.trackers.filter((t) => t.enabled).length;
    const enabledProviders = this.bundle.providers.filter((p) => p.enabled).length;
    const enabledCatalogPacks = this.bundle.catalogPacks.filter((p) => p.enabled).length;
    const totalCatalogItems = this.bundle.catalogPacks.reduce(
      (sum, p) => sum + (Array.isArray(p.items) ? p.items.length : 0),
      0
    );
    const isEmpty =
      this.bundle.trackers.length === 0 &&
      this.bundle.providers.length === 0 &&
      totalCatalogItems === 0;

    return {
      totalTrackers: this.bundle.trackers.length,
      enabledTrackers,
      totalProviders: this.bundle.providers.length,
      enabledProviders,
      totalCatalogPacks: this.bundle.catalogPacks.length,
      enabledCatalogPacks,
      totalCatalogItems,
      isEmpty,
      updatedAt: this.bundle.updatedAt,
    };
  }

  // --- Runtime Query Helpers for Search, Subtitles & Aria2 ---

  public getEnabledTrackers(): string[] {
    return this.bundle.trackers.filter((t) => t.enabled).map((t) => t.url);
  }

  public buildMagnet(infoHash: string, releaseTitle: string, maxTrackers = 24): string {
    const cleanHash = infoHash.trim().toLowerCase();
    const dn = encodeURIComponent(releaseTitle);
    const activeTrackers = this.getEnabledTrackers().slice(0, maxTrackers);
    const tr = activeTrackers.map((t) => `&tr=${encodeURIComponent(t)}`).join('');
    return `magnet:?xt=urn:btih:${cleanHash}&dn=${dn}${tr}`;
  }

  public enrichMagnetWithTrackers(magnetUri: string, maxTrackers = 16): string {
    if (!magnetUri || !magnetUri.startsWith('magnet:?')) return magnetUri;
    const activeTrackers = this.getEnabledTrackers().slice(0, maxTrackers);
    if (activeTrackers.length === 0) return magnetUri;
    const missing = activeTrackers.filter(
      (tr) => !magnetUri.includes(encodeURIComponent(tr)) && !magnetUri.includes(tr)
    );
    if (missing.length === 0) return magnetUri;
    return `${magnetUri}${missing.map((t) => `&tr=${encodeURIComponent(t)}`).join('')}`;
  }

  public getProviderUrls(kind: ProviderEndpointKind): string[] {
    return this.bundle.providers
      .filter((p) => p.enabled && p.kind === kind && p.baseUrl.trim())
      .map((p) => p.baseUrl.trim().replace(/\/+$/, ''));
  }

  public getCatalogItems(region?: MediaRegion): MediaSearchItem[] {
    const activeTrackers = this.getEnabledTrackers();
    const packs = this.bundle.catalogPacks.filter((p) => p.enabled);
    const items: MediaSearchItem[] = [];

    for (const pack of packs) {
      for (const item of pack.items || []) {
        const effectiveRegion = item.region || pack.region;
        if (region && effectiveRegion !== region) continue;

        const hydratedReleases = (item.releases || []).map((rel) => {
          const hash = rel.infoHash || extractInfoHash(rel.magnetUri);
          if (hash && activeTrackers.length > 0) {
            return {
              ...rel,
              infoHash: hash,
              magnetUri: this.buildMagnet(hash, rel.title),
            };
          }
          if (rel.magnetUri) {
            return {
              ...rel,
              magnetUri: this.enrichMagnetWithTrackers(rel.magnetUri),
            };
          }
          return { ...rel };
        });

        items.push({
          ...item,
          region: effectiveRegion,
          trailerYoutubeId: item.trailerYoutubeId || this.bundle.trailerIds[item.imdbId],
          releases: hydratedReleases,
        });
      }
    }

    return items;
  }

  public getTrailerId(imdbId: string): string | undefined {
    return this.bundle.trailerIds[imdbId];
  }

  public getBilingualAliases(): BilingualAlias[] {
    return [...this.bundle.bilingualAliases];
  }

  // --- Mutations ---

  public addTracker(url: string, source = 'Custom'): KinetixRepositoryBundle {
    const clean = url.trim();
    if (!isValidTrackerUrl(clean)) {
      throw new Error('Tracker URL must start with udp://, http://, https://, ws://, or wss://');
    }
    const existing = this.bundle.trackers.find(
      (t) => t.url.toLowerCase() === clean.toLowerCase()
    );
    if (existing) {
      existing.enabled = true;
    } else {
      this.bundle.trackers.push({ url: clean, enabled: true, source });
    }
    this.save();
    return this.getBundle();
  }

  public toggleTracker(url: string, enabled: boolean): KinetixRepositoryBundle {
    const found = this.bundle.trackers.find((t) => t.url === url);
    if (found) {
      found.enabled = enabled;
      this.save();
    }
    return this.getBundle();
  }

  public removeTracker(url: string): KinetixRepositoryBundle {
    this.bundle.trackers = this.bundle.trackers.filter((t) => t.url !== url);
    this.save();
    return this.getBundle();
  }

  public upsertProvider(provider: ProviderEndpointConfig): KinetixRepositoryBundle {
    if (!provider.name.trim() || !/^https?:\/\//i.test(provider.baseUrl.trim())) {
      throw new Error('Provider must have a name and a valid http(s):// URL.');
    }
    const clean: ProviderEndpointConfig = {
      ...provider,
      id: provider.id || `prov-${Date.now()}`,
      name: provider.name.trim(),
      baseUrl: provider.baseUrl.trim(),
    };
    const idx = this.bundle.providers.findIndex((p) => p.id === clean.id);
    if (idx >= 0) {
      this.bundle.providers[idx] = clean;
    } else {
      this.bundle.providers.push(clean);
    }
    this.save();
    return this.getBundle();
  }

  public toggleProvider(id: string, enabled: boolean): KinetixRepositoryBundle {
    const found = this.bundle.providers.find((p) => p.id === id);
    if (found) {
      found.enabled = enabled;
      this.save();
    }
    return this.getBundle();
  }

  public removeProvider(id: string): KinetixRepositoryBundle {
    this.bundle.providers = this.bundle.providers.filter((p) => p.id !== id);
    this.save();
    return this.getBundle();
  }

  public toggleCatalogPack(id: string, enabled: boolean): KinetixRepositoryBundle {
    const found = this.bundle.catalogPacks.find((p) => p.id === id);
    if (found) {
      found.enabled = enabled;
      this.save();
    }
    return this.getBundle();
  }

  public removeCatalogPack(id: string): KinetixRepositoryBundle {
    this.bundle.catalogPacks = this.bundle.catalogPacks.filter((p) => p.id !== id);
    this.save();
    return this.getBundle();
  }

  public addCustomCatalogItem(
    packId: string,
    item: MediaSearchItem
  ): KinetixRepositoryBundle {
    let pack = this.bundle.catalogPacks.find((p) => p.id === packId);
    if (!pack) {
      pack = {
        id: packId || 'pack-custom-user',
        name: 'Custom User Repository',
        region: item.region || 'global',
        enabled: true,
        description: 'User-added magnets and direct media links',
        items: [],
      };
      this.bundle.catalogPacks.push(pack);
    }
    const idx = pack.items.findIndex((i) => i.id === item.id);
    if (idx >= 0) {
      pack.items[idx] = item;
    } else {
      pack.items.unshift(item);
    }
    this.save();
    return this.getBundle();
  }

  public clearRepository(): KinetixRepositoryBundle {
    this.bundle = createEmptyRepository();
    this.save();
    return this.getBundle();
  }

  // --- Import / Export & Remote Sync ---

  public importFromBuffer(
    buf: Buffer,
    mode: RepositoryImportMode,
    sourceLabel = 'Imported File'
  ): RepositoryImportResult {
    const isGzip = buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b;
    const rawText = isGzip
      ? zlib.gunzipSync(buf).toString('utf-8')
      : buf.toString('utf-8');
    return this.importFromRawContent(rawText, mode, sourceLabel);
  }

  public importFromRawContent(
    rawContent: string,
    mode: RepositoryImportMode,
    sourceLabel = 'Imported'
  ): RepositoryImportResult {
    const trimmed = rawContent.trim();
    if (!trimmed) {
      throw new Error('Repository input is empty.');
    }

    // 1. Try parsing as Kinetix JSON repository bundle
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      let parsed: any;
      try {
        parsed = JSON.parse(trimmed);
      } catch {
        throw new Error('Invalid JSON syntax in repository file.');
      }

      if (mode === 'replace') {
        this.bundle = createEmptyRepository();
      }

      let addedTrackers = 0;
      let addedProviders = 0;
      let addedCatalogPacks = 0;
      let addedCatalogItems = 0;

      // Support raw array of MediaSearchItems or full KinetixRepositoryBundle
      if (Array.isArray(parsed)) {
        const items = parsed.filter((x) => x && typeof x === 'object' && x.title);
        const pack: CatalogPack = {
          id: `pack-import-${Date.now()}`,
          name: sourceLabel,
          region: 'global',
          enabled: true,
          items,
        };
        this.bundle.catalogPacks.push(pack);
        addedCatalogPacks = 1;
        addedCatalogItems = items.length;
        this.save();
        return {
          addedTrackers,
          addedProviders,
          addedCatalogPacks,
          addedCatalogItems,
          formatDetected: 'kinetix-json',
          summary: this.getSummary(),
        };
      }

      if (parsed.name && mode === 'replace') {
        this.bundle.name = String(parsed.name);
      }
      if (parsed.description && mode === 'replace') {
        this.bundle.description = String(parsed.description);
      }

      // Merge tracker subscriptions
      if (Array.isArray(parsed.trackerSubscriptions)) {
        const seenSub = new Set(this.bundle.trackerSubscriptions.map((s) => s.url));
        for (const sub of parsed.trackerSubscriptions) {
          if (sub?.url && !seenSub.has(sub.url)) {
            this.bundle.trackerSubscriptions.push({
              id: sub.id || `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name: String(sub.name || sub.url),
              url: String(sub.url),
              enabled: sub.enabled !== false,
              lastSyncedAt: sub.lastSyncedAt,
            });
            seenSub.add(sub.url);
          }
        }
      }

      // Merge trackers (supports string[] or TrackerEntry[])
      if (Array.isArray(parsed.trackers)) {
        const seenTr = new Set(this.bundle.trackers.map((t) => t.url.toLowerCase()));
        for (const entry of parsed.trackers) {
          const url = typeof entry === 'string' ? entry.trim() : String(entry?.url || '').trim();
          if (!isValidTrackerUrl(url)) continue;
          if (!seenTr.has(url.toLowerCase())) {
            this.bundle.trackers.push({
              url,
              enabled: typeof entry === 'object' ? entry.enabled !== false : true,
              source: typeof entry === 'object' && entry.source ? String(entry.source) : sourceLabel,
            });
            seenTr.add(url.toLowerCase());
            addedTrackers += 1;
          }
        }
      }

      // Merge providers
      if (Array.isArray(parsed.providers)) {
        const existingByKey = new Map(
          this.bundle.providers.map((p) => [`${p.kind}:${p.baseUrl.toLowerCase()}`, p])
        );
        for (const prov of parsed.providers) {
          if (!prov?.baseUrl || !prov?.kind) continue;
          const key = `${prov.kind}:${String(prov.baseUrl).trim().toLowerCase()}`;
          if (!existingByKey.has(key)) {
            this.bundle.providers.push({
              id: prov.id || `prov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name: String(prov.name || prov.baseUrl),
              kind: prov.kind,
              baseUrl: String(prov.baseUrl).trim(),
              enabled: prov.enabled !== false,
              description: prov.description ? String(prov.description) : undefined,
            });
            existingByKey.set(key, prov);
            addedProviders += 1;
          }
        }
      }

      // Merge catalog packs
      if (Array.isArray(parsed.catalogPacks)) {
        for (const incomingPack of parsed.catalogPacks) {
          if (!incomingPack || !Array.isArray(incomingPack.items)) continue;
          const existingPack = this.bundle.catalogPacks.find(
            (p) => p.id === incomingPack.id || p.name === incomingPack.name
          );
          if (existingPack) {
            const seenItems = new Set(existingPack.items.map((i) => i.imdbId || i.id));
            for (const item of incomingPack.items) {
              const key = item.imdbId || item.id;
              if (!seenItems.has(key)) {
                existingPack.items.push(item);
                seenItems.add(key);
                addedCatalogItems += 1;
              }
            }
          } else {
            this.bundle.catalogPacks.push({
              id: incomingPack.id || `pack-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name: String(incomingPack.name || sourceLabel),
              region: incomingPack.region || 'global',
              enabled: incomingPack.enabled !== false,
              description: incomingPack.description ? String(incomingPack.description) : undefined,
              sourceUrl: incomingPack.sourceUrl,
              items: incomingPack.items,
            });
            addedCatalogPacks += 1;
            addedCatalogItems += incomingPack.items.length;
          }
        }
      }

      // Merge trailer IDs
      if (parsed.trailerIds && typeof parsed.trailerIds === 'object') {
        this.bundle.trailerIds = {
          ...this.bundle.trailerIds,
          ...parsed.trailerIds,
        };
      }

      // Merge bilingual aliases
      if (Array.isArray(parsed.bilingualAliases)) {
        const seenAlias = new Set(
          this.bundle.bilingualAliases.map((a) => a.englishQuery.toLowerCase())
        );
        for (const al of parsed.bilingualAliases) {
          if (al?.englishQuery && Array.isArray(al.keywords)) {
            if (!seenAlias.has(String(al.englishQuery).toLowerCase())) {
              this.bundle.bilingualAliases.push(al);
              seenAlias.add(String(al.englishQuery).toLowerCase());
            }
          }
        }
      }

      this.save();
      return {
        addedTrackers,
        addedProviders,
        addedCatalogPacks,
        addedCatalogItems,
        formatDetected: 'kinetix-json',
        summary: this.getSummary(),
      };
    }

    // 2. Parse plain-text lines (Tracker List .txt OR Magnet/Direct URL List .txt)
    const lines = trimmed
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#') && !l.startsWith('//'));

    const magnetLines = lines.filter((l) => l.startsWith('magnet:?'));
    const trackerLines = lines.filter((l) => isValidTrackerUrl(l));

    if (magnetLines.length > 0) {
      if (mode === 'replace') {
        this.bundle.catalogPacks = [];
      }
      const items: MediaSearchItem[] = magnetLines.map((mag, idx) => {
        const dnMatch = mag.match(/[?&]dn=([^&]+)/i);
        const title = dnMatch
          ? decodeURIComponent(dnMatch[1].replace(/\+/g, ' '))
          : `Imported Magnet #${idx + 1}`;
        const hash = extractInfoHash(mag);
        return {
          id: `mag-import-${Date.now()}-${idx}`,
          imdbId: `magnet-${hash || idx}`,
          title,
          region: 'global',
          language: 'Imported',
          year: new Date().getFullYear(),
          type: 'direct',
          rating: 8.0,
          posterUrl: '',
          synopsis: `Imported magnet link from ${sourceLabel}.`,
          genres: ['Imported Magnet'],
          releases: [
            {
              id: `rel-mag-${Date.now()}-${idx}`,
              title,
              quality: /2160p|4k/i.test(title)
                ? '2160p'
                : /720p/i.test(title)
                ? '720p'
                : '1080p',
              source: 'Magnet',
              releaseGroup: sourceLabel,
              sizeBytes: 0,
              sizeFormatted: 'BitTorrent Metadata',
              seeds: 50,
              peers: 10,
              infoHash: hash,
              magnetUri: mag,
              provider: 'DirectProbe',
              tracker: sourceLabel,
            },
          ],
        };
      });

      this.bundle.catalogPacks.push({
        id: `pack-magnets-${Date.now()}`,
        name: `${sourceLabel} (Magnets)`,
        region: 'global',
        enabled: true,
        items,
      });
      this.save();
      return {
        addedTrackers: 0,
        addedProviders: 0,
        addedCatalogPacks: 1,
        addedCatalogItems: items.length,
        formatDetected: 'magnet-list',
        summary: this.getSummary(),
      };
    }

    if (trackerLines.length > 0) {
      if (mode === 'replace') {
        this.bundle.trackers = [];
      }
      const seen = new Set(this.bundle.trackers.map((t) => t.url.toLowerCase()));
      let addedTrackers = 0;
      for (const tr of trackerLines) {
        if (!seen.has(tr.toLowerCase())) {
          this.bundle.trackers.push({ url: tr, enabled: true, source: sourceLabel });
          seen.add(tr.toLowerCase());
          addedTrackers += 1;
        }
      }
      this.save();
      return {
        addedTrackers,
        addedProviders: 0,
        addedCatalogPacks: 0,
        addedCatalogItems: 0,
        formatDetected: 'tracker-list',
        summary: this.getSummary(),
      };
    }

    throw new Error(
      'Unrecognized repository format. Provide a Kinetix .json/.json.gz bundle, a tracker .txt list, or magnet links.'
    );
  }

  public async importFromUrl(
    url: string,
    mode: RepositoryImportMode
  ): Promise<RepositoryImportResult> {
    const cleanUrl = url.trim();
    if (!/^https?:\/\//i.test(cleanUrl)) {
      throw new Error('Remote repository URL must start with http:// or https://');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch(cleanUrl, {
        signal: controller.signal,
        headers: { 'User-Agent': 'Kinetix-Repository-Sync/1.0' },
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} while fetching repository from ${cleanUrl}`);
      }
      const arrBuf = await res.arrayBuffer();
      const buf = Buffer.from(arrBuf);
      const label = new URL(cleanUrl).pathname.split('/').pop() || cleanUrl;
      return this.importFromBuffer(buf, mode, label);
    } finally {
      clearTimeout(timer);
    }
  }

  public async syncTrackerSubscription(id: string): Promise<RepositoryImportResult> {
    const sub = this.bundle.trackerSubscriptions.find((s) => s.id === id);
    if (!sub) {
      throw new Error('Tracker subscription not found.');
    }
    const result = await this.importFromUrl(sub.url, 'merge');
    sub.lastSyncedAt = new Date().toISOString();
    this.save();
    return result;
  }

  public buildExportPayload(options: RepositoryExportOptions): {
    buffer: Buffer;
    text: string;
    suggestedFilename: string;
  } {
    const includeTrackers = options.includeTrackers !== false;
    const includeProviders = options.includeProviders !== false;
    const includeCatalogs = options.includeCatalogs !== false;

    if (options.format === 'trackers.txt') {
      const text =
        '# Kinetix Exported BitTorrent Trackers\n' +
        this.bundle.trackers
          .filter((t) => t.enabled)
          .map((t) => t.url)
          .join('\n') +
        '\n';
      return {
        buffer: Buffer.from(text, 'utf-8'),
        text,
        suggestedFilename: 'kinetix-trackers.txt',
      };
    }

    const exportObj: KinetixRepositoryBundle = {
      schema: 'kinetix-repository-v1',
      name: this.bundle.name || 'Kinetix Repository Export',
      description: this.bundle.description,
      version: this.bundle.version || '1.0.0',
      author: this.bundle.author,
      homepage: this.bundle.homepage,
      updatedAt: new Date().toISOString(),
      trackerSubscriptions: includeTrackers ? this.bundle.trackerSubscriptions : [],
      trackers: includeTrackers ? this.bundle.trackers : [],
      providers: includeProviders ? this.bundle.providers : [],
      catalogPacks: includeCatalogs ? this.bundle.catalogPacks : [],
      trailerIds: includeCatalogs ? this.bundle.trailerIds : {},
      bilingualAliases: includeCatalogs ? this.bundle.bilingualAliases : [],
    };

    const text = JSON.stringify(exportObj, null, 2) + '\n';
    if (options.format === 'json.gz') {
      return {
        buffer: zlib.gzipSync(Buffer.from(text, 'utf-8')),
        text,
        suggestedFilename: 'kinetix-repository.json.gz',
      };
    }

    return {
      buffer: Buffer.from(text, 'utf-8'),
      text,
      suggestedFilename: 'kinetix-repository.json',
    };
  }
}

export const repositoryService = new RepositoryService();
