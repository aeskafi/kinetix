import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { app } from 'electron';
import type { AppSettings, DownloadTaskItem } from '../../../src/types/ipc';

interface PersistedSchema {
  settings: AppSettings;
  tasks: Record<string, DownloadTaskItem>;
}

export class AppStore {
  private storePath: string;
  private sessionFilePath: string;
  private data: PersistedSchema;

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

    if (!fs.existsSync(userDataDir)) {
      fs.mkdirSync(userDataDir, { recursive: true });
    }

    this.storePath = path.join(userDataDir, 'kinetix-store.json');
    this.sessionFilePath = path.join(userDataDir, 'aria2.session');

    if (!fs.existsSync(this.sessionFilePath)) {
      fs.writeFileSync(this.sessionFilePath, '', 'utf-8');
    }

    const defaultDownloadDir = path.join(os.homedir(), 'Downloads', 'Kinetix');
    if (!fs.existsSync(defaultDownloadDir)) {
      try {
        fs.mkdirSync(defaultDownloadDir, { recursive: true });
      } catch {
        // fallback handled
      }
    }

    const defaultSettings: AppSettings = {
      theme: 'dark',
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

  private load(): void {
    try {
      if (fs.existsSync(this.storePath)) {
        const raw = fs.readFileSync(this.storePath, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<PersistedSchema>;
        if (parsed.settings) {
          this.data.settings = { ...this.data.settings, ...parsed.settings };
        }
        if (parsed.tasks) {
          this.data.tasks = parsed.tasks;
        }
      } else {
        this.save();
      }
    } catch (err) {
      console.warn('[AppStore] Failed to load store, using defaults:', err);
    }
  }

  public save(): void {
    try {
      fs.writeFileSync(this.storePath, JSON.stringify(this.data, null, 2), 'utf-8');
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
    this.data.settings = {
      ...this.data.settings,
      ...partial,
    };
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
