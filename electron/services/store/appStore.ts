import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { app } from 'electron';
import type { AppSettings, DownloadTaskItem } from '../../../src/types/ipc';

interface PersistedSchema {
  settings: AppSettings;
  tasks: Record<string, DownloadTaskItem>;
}

export interface SecretCodec {
  encrypt: (plain: string) => string;
  decrypt: (stored: string) => string;
}

const SECRET_FIELDS: Array<keyof AppSettings> = [
  'realDebridApiKey',
  'openSubtitlesApiKey',
  'subdlApiKey',
  'prowlarrApiKey',
];

function expandHomeDir(rawPath: string): string {
  const trimmed = (rawPath || '').trim();
  if (!trimmed) return '';
  if (trimmed === '~') return os.homedir();
  if (trimmed.startsWith('~/') || trimmed.startsWith('~\\')) {
    return path.join(os.homedir(), trimmed.slice(2));
  }
  return trimmed;
}

function tryEnsureWritableDir(dirPath: string): boolean {
  if (!dirPath) return false;
  try {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
    fs.accessSync(dirPath, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

export class AppStore {
  private userDataDir: string;
  private storePath: string;
  private sessionFilePath: string;
  private data: PersistedSchema;
  private secretCodec: SecretCodec | null = null;

  constructor() {
    let userDataDir = path.join(os.homedir(), '.config', 'kinetix');
    if (process.platform === 'win32') {
      userDataDir = path.join(
        process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'),
        'Kinetix'
      );
    } else if (process.platform === 'darwin') {
      userDataDir = path.join(
        os.homedir(),
        'Library',
        'Application Support',
        'Kinetix'
      );
    } else {
      try {
        if (app?.isReady()) {
          userDataDir = app.getPath('userData');
        }
      } catch {
        // use ~/.config/kinetix
      }
    }

    this.userDataDir = userDataDir;

    if (!fs.existsSync(userDataDir)) {
      fs.mkdirSync(userDataDir, { recursive: true });
    }

    this.storePath = path.join(userDataDir, 'kinetix-store.json');
    this.sessionFilePath = path.join(userDataDir, 'aria2.session');

    if (!fs.existsSync(this.sessionFilePath)) {
      fs.writeFileSync(this.sessionFilePath, '', 'utf-8');
    }

    const defaultDownloadDir = this.resolveWritableDownloadDir(
      path.join(os.homedir(), 'Downloads', 'Kinetix')
    );

    const defaultSettings: AppSettings = {
      theme: 'dark',
      uiLanguage: 'en',
      downloadDir: defaultDownloadDir,
      maxConnectionsPerServer: 16,
      splitSegments: 16,
      globalSpeedLimitKbps: 0,
      speedLimiterEnabled: false,
      autoDownloadSubtitles: true,
      preferredSubtitleLanguages: ['fa', 'en'],
      shutdownOnComplete: false,
      realDebridApiKey: '',
      openSubtitlesApiKey: '',
      subdlApiKey: '',
      prowlarrUrl: '',
      prowlarrApiKey: '',
    };

    this.data = {
      settings: defaultSettings,
      tasks: {},
    };

    this.load();
  }

  public setSecretCodec(codec: SecretCodec): void {
    this.secretCodec = codec;
    // Re-load and decrypt any enc:v1:* API keys stored on disk
    this.load();
  }

  public getUserDataDir(): string {
    return this.userDataDir;
  }

  public getStorePath(): string {
    return this.storePath;
  }

  public resolveWritableDownloadDir(preferredDir?: string): string {
    const candidates = [
      expandHomeDir(preferredDir || ''),
      path.join(os.homedir(), 'Downloads', 'Kinetix'),
      path.join(os.homedir(), 'Downloads'),
      os.homedir(),
      path.join(os.tmpdir(), 'Kinetix'),
    ].filter(Boolean);

    for (const candidate of candidates) {
      if (tryEnsureWritableDir(candidate)) {
        return candidate;
      }
    }
    return path.join(os.tmpdir(), 'Kinetix');
  }

  public ensureWritableDownloadDir(preferredDir?: string): string {
    const target = preferredDir || this.data.settings.downloadDir;
    const resolved = this.resolveWritableDownloadDir(target);
    if (
      resolved !== this.data.settings.downloadDir &&
      (!preferredDir || preferredDir === this.data.settings.downloadDir)
    ) {
      this.data.settings.downloadDir = resolved;
      this.save();
    }
    return resolved;
  }

  public load(): void {
    try {
      if (fs.existsSync(this.storePath)) {
        const raw = fs.readFileSync(this.storePath, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<PersistedSchema>;
        if (parsed.settings) {
          const merged = { ...this.data.settings, ...parsed.settings };
          if (this.secretCodec) {
            for (const key of SECRET_FIELDS) {
              const val = merged[key];
              if (typeof val === 'string' && val) {
                (merged as any)[key] = this.secretCodec.decrypt(val);
              }
            }
          }
          // Automatically repair unwritable/stale paths (e.g. copied from another user/OS like /home/deck/...)
          merged.downloadDir = this.resolveWritableDownloadDir(merged.downloadDir);
          this.data.settings = merged;
        }
        if (parsed.tasks) {
          this.data.tasks = parsed.tasks;
        }
      }
    } catch (err) {
      console.warn('[AppStore] Failed to load store, using defaults:', err);
    }
  }

  public save(): void {
    try {
      const settingsToPersist: AppSettings = { ...this.data.settings };
      if (this.secretCodec) {
        for (const key of SECRET_FIELDS) {
          const val = settingsToPersist[key];
          if (typeof val === 'string' && val) {
            (settingsToPersist as any)[key] = this.secretCodec.encrypt(val);
          }
        }
      }
      const payload: PersistedSchema = {
        settings: settingsToPersist,
        tasks: this.data.tasks,
      };
      const tmp = `${this.storePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), {
        encoding: 'utf-8',
        mode: 0o600,
      });
      fs.renameSync(tmp, this.storePath);
    } catch (err) {
      console.error('[AppStore] Failed to persist store:', err);
    }
  }

  public getSessionFilePath(): string {
    return this.sessionFilePath;
  }

  public getSettings(): AppSettings {
    return { ...this.data.settings };
  }

  public updateSettings(partial: Partial<AppSettings>): AppSettings {
    const next: AppSettings = {
      ...this.data.settings,
      ...partial,
    };
    if (partial.downloadDir !== undefined) {
      next.downloadDir = this.resolveWritableDownloadDir(partial.downloadDir);
    }
    this.data.settings = next;
    this.save();
    return this.getSettings();
  }

  public getTasks(): Record<string, DownloadTaskItem> {
    return this.data.tasks;
  }

  public getTask(gid: string): DownloadTaskItem | undefined {
    return this.data.tasks[gid];
  }

  public upsertTask(task: DownloadTaskItem): void {
    this.data.tasks[task.gid] = task;
    this.save();
  }

  public removeTask(gid: string): void {
    delete this.data.tasks[gid];
    this.save();
  }
}

export const appStore = new AppStore();
