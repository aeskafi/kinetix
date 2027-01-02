import React from 'react';
import {
  X,
  Download,
  Sparkles,
  ExternalLink,
  CheckCircle2,
  ArrowUpRight,
} from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { APP_VERSION, GITHUB_REPO, compareVersions } from '../utils/version';

export interface GitHubReleaseAsset {
  name: string;
  browser_download_url: string;
  size: number;
}

export interface UpdateInfo {
  version: string;
  tagName: string;
  htmlUrl: string;
  body: string;
  publishedAt: string;
  assetUrl: string | null;
  assetName: string | null;
  assetSizeBytes: number;
}

const SKIP_KEY = 'kinetix_skip_update_version';

function pickPlatformAsset(assets: GitHubReleaseAsset[]): GitHubReleaseAsset | null {
  const plat = Capacitor.getPlatform();
  if (plat === 'android') {
    return assets.find((a) => a.name.toLowerCase().endsWith('.apk')) || null;
  }
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent.toLowerCase() : '';
  if (ua.includes('win')) {
    return assets.find((a) => a.name.toLowerCase().endsWith('.exe')) || null;
  }
  if (ua.includes('mac')) {
    return assets.find((a) => a.name.toLowerCase().endsWith('.dmg')) || null;
  }
  return (
    assets.find((a) => a.name.toLowerCase().endsWith('.appimage')) ||
    assets.find((a) => a.name.toLowerCase().endsWith('.deb')) ||
    null
  );
}

export async function checkForLatestUpdate(ignoreSkipped = false): Promise<UpdateInfo | null> {
  try {
    const apiUrl = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
    let data: {
      tag_name?: string;
      html_url?: string;
      body?: string;
      published_at?: string;
      assets?: GitHubReleaseAsset[];
    };

    if (Capacitor.isNativePlatform()) {
      const { CapacitorHttp } = await import('@capacitor/core');
      const res = await CapacitorHttp.get({
        url: apiUrl,
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (res.status >= 400) return null;
      data = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
    } else {
      const res = await fetch(apiUrl, {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (!res.ok) return null;
      data = await res.json();
    }

    const tag = data.tag_name || '';
    const latestVersion = tag.replace(/^v/i, '').trim();
    if (!latestVersion || compareVersions(latestVersion, APP_VERSION) <= 0) {
      return null;
    }

    if (!ignoreSkipped) {
      try {
        if (localStorage.getItem(SKIP_KEY) === latestVersion) return null;
      } catch {
        // ignore storage errors
      }
    }

    const assets = Array.isArray(data.assets) ? data.assets : [];
    const matched = pickPlatformAsset(assets);

    return {
      version: latestVersion,
      tagName: tag || `v${latestVersion}`,
      htmlUrl: data.html_url || `https://github.com/${GITHUB_REPO}/releases/latest`,
      body: (data.body || '').trim(),
      publishedAt: data.published_at || '',
      assetUrl: matched?.browser_download_url || null,
      assetName: matched?.name || null,
      assetSizeBytes: matched?.size || 0,
    };
  } catch {
    return null;
  }
}

interface UpdateModalProps {
  update: UpdateInfo | null;
  onClose: () => void;
}

export const UpdateModal: React.FC<UpdateModalProps> = ({ update, onClose }) => {
  if (!update) return null;

  const sizeMb =
    update.assetSizeBytes > 0
      ? `${(update.assetSizeBytes / (1024 * 1024)).toFixed(1)} MB`
      : null;

  const openUrl = async (url: string) => {
    try {
      if (Capacitor.isNativePlatform()) {
        await Browser.open({ url });
      } else {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
    } catch {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const handleSkip = () => {
    try {
      localStorage.setItem(SKIP_KEY, update.version);
    } catch {
      // ignore
    }
    onClose();
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-4 kinetix-backdrop-enter"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-[#111621] border-t md:border border-[#222b3d] rounded-t-2xl md:rounded-2xl shadow-2xl overflow-hidden kinetix-sheet-enter pb-[env(safe-area-inset-bottom)]"
      >
        {/* Header */}
        <div className="px-5 pt-5 pb-4 border-b border-[#222b3d] flex items-start justify-between gap-3 bg-[#0d111a]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-blue-900/30">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="font-display text-sm font-bold text-white">
                Update Available
              </h2>
              <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                v{APP_VERSION} <span className="mx-1 text-slate-500">→</span>
                <span className="font-semibold text-emerald-400">
                  v{update.version}
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#161c2a] transition"
            aria-label="Close update dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="px-5 py-4 space-y-3">
          {update.assetName && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#090c12] border border-[#222b3d]">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="text-xs font-medium text-slate-200 truncate">
                  {update.assetName}
                </span>
              </div>
              {sizeMb && (
                <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                  {sizeMb}
                </span>
              )}
            </div>
          )}

          <div className="max-h-40 overflow-y-auto rounded-xl bg-[#090c12] border border-[#222b3d] p-3 text-xs text-slate-300 leading-relaxed whitespace-pre-line">
            {update.body
              ? update.body.slice(0, 900)
              : 'Bug fixes, performance improvements, and stability updates.'}
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              onClick={() => void openUrl(update.assetUrl || update.htmlUrl)}
              className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 shadow-lg shadow-blue-900/30 transition"
            >
              <Download className="w-4 h-4" />
              <span>
                {update.assetUrl ? 'Download Update' : 'Open Release Page'}
              </span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <button
                type="button"
                onClick={handleSkip}
                className="px-3 py-1.5 rounded-lg text-[11px] font-medium text-slate-400 hover:text-slate-200 hover:bg-[#161c2a] transition"
              >
                Skip this version
              </button>
              <button
                type="button"
                onClick={() => void openUrl(update.htmlUrl)}
                className="px-3 py-1.5 rounded-lg text-[11px] font-medium text-slate-400 hover:text-blue-400 inline-flex items-center gap-1 transition"
              >
                <span>Release Notes</span>
                <ExternalLink className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-lg text-[11px] font-medium text-slate-300 hover:text-white hover:bg-[#161c2a] transition"
              >
                Later
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
