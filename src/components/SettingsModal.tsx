import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Settings,
  KeyRound,
  Subtitles,
  Cpu,
  Save,
  Sun,
  Moon,
  Monitor,
  ShieldCheck,
  Languages,
  FolderOpen,
} from 'lucide-react';
import type { AppSettings, SecurityStatus, ThemeMode, UiLanguage } from '../types/ipc';
import { SecuritySettingsPanel } from './SecuritySettingsPanel';
import { useI18n } from '../i18n';
import { APP_VERSION } from '../utils/version';

interface SettingsModalProps {
  isOpen: boolean;
  initialTab?: 'general' | 'security';
  settings: AppSettings;
  onClose: () => void;
  onSave: (partial: Partial<AppSettings>) => Promise<void>;
  onSecurityChanged?: (status: SecurityStatus) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  initialTab = 'general',
  settings,
  onClose,
  onSave,
  onSecurityChanged,
}) => {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<'general' | 'security'>(initialTab);
  const [form, setForm] = useState<AppSettings>({ ...settings });
  const [saving, setSaving] = useState(false);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const wasOpenRef = useRef(false);

  // Reset form & tab ONLY when the modal transitions from closed -> open
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setForm({ ...settings });
      setActiveTab(initialTab);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, initialTab, settings]);

  // Separate Escape-key listener so parent re-renders never reset the active tab
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  if (!isOpen) return null;

  const toggleLang = (lang: string) => {
    const exists = form.preferredSubtitleLanguages.includes(lang);
    const updated = exists
      ? form.preferredSubtitleLanguages.filter((l) => l !== lang)
      : [...form.preferredSubtitleLanguages, lang];
    setForm({
      ...form,
      preferredSubtitleLanguages: updated.length > 0 ? updated : ['en'],
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(form);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-0 md:p-4 kinetix-backdrop-enter"
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSave}
        className="w-full max-w-2xl h-full md:h-auto md:max-h-[88vh] bg-[#111621] md:border border-[#222b3d] rounded-none md:rounded-2xl shadow-2xl overflow-hidden flex flex-col kinetix-sheet-enter"
      >
        <div className="px-4 md:px-5 pt-[max(0.85rem,env(safe-area-inset-top))] pb-3.5 border-b border-[#1f293d] flex flex-wrap items-center justify-between gap-2.5 bg-[#0d111a] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 border border-blue-400/25 flex items-center justify-center shadow-md shadow-blue-950/40 shrink-0">
              <Settings className="w-4 h-4 text-white" />
            </div>
            <h2 className="font-display text-sm sm:text-base font-bold text-white truncate">
              {t('settings.title')}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center bg-[#090c12] p-0.5 rounded-xl border border-[#1f293d] text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('general')}
                className={`px-3 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition ${
                  activeTab === 'general'
                    ? 'bg-[#1a2335] text-white border border-[#2a3854] shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                <Cpu className="w-3.5 h-3.5 text-blue-400" />
                <span>{t('settings.tabGeneral')}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('security')}
                className={`px-3 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition ${
                  activeTab === 'security'
                    ? 'bg-[#1a2335] text-white border border-[#2a3854] shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>{t('settings.tabSecurity')}</span>
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Settings"
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-[#1a2234] transition shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto space-y-5 text-xs">
          {activeTab === 'security' ? (
            <SecuritySettingsPanel onSecurityChanged={onSecurityChanged} />
          ) : (
            <>
              {/* 0. Appearance & Interface Language (EN / فارسی / Türkçe) */}
              <div className="p-4 rounded-xl bg-[#0b0e14] border border-[#222b3d] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-indigo-400 font-semibold">
                    <Languages className="w-4 h-4" />
                    {t('settings.languageLabel')}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {(
                      [
                        { id: 'en', label: 'English (LTR)' },
                        { id: 'fa', label: 'فارسی (RTL)' },
                        { id: 'tr', label: 'Türkçe (LTR)' },
                      ] as Array<{ id: UiLanguage; label: string }>
                    ).map((langOpt) => (
                      <button
                        type="button"
                        key={langOpt.id}
                        onClick={() => setForm({ ...form, uiLanguage: langOpt.id })}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                          (form.uiLanguage || 'en') === langOpt.id
                            ? 'bg-blue-600/25 text-blue-300 border-blue-500/50'
                            : 'bg-[#111621] text-slate-400 border-[#222b3d] hover:text-slate-200'
                        }`}
                      >
                        {langOpt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 0b. Appearance & Theme Mode (Dark / Light / System) */}
          <div className="p-4 rounded-xl bg-[#0b0e14] border border-[#222b3d] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-indigo-400 font-semibold">
                <Sun className="w-4 h-4" />
                Appearance & Reading Comfort (Dark / Light Mode)
              </div>
              <span className="text-[11px] font-mono text-slate-400">
                Shortcut: Ctrl+Shift+L
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {(
                [
                  {
                    id: 'dark',
                    label: 'Dark Mode (IDM Pro)',
                    desc: 'Deep slate for low-light focus',
                    icon: <Moon className="w-4 h-4 text-blue-400" />,
                  },
                  {
                    id: 'light',
                    label: 'Light Mode (Daylight)',
                    desc: 'High-contrast ink for easy reading',
                    icon: <Sun className="w-4 h-4 text-amber-400" />,
                  },
                  {
                    id: 'system',
                    label: 'System Auto',
                    desc: 'Follow OS appearance setting',
                    icon: <Monitor className="w-4 h-4 text-emerald-400" />,
                  },
                ] as Array<{
                  id: ThemeMode;
                  label: string;
                  desc: string;
                  icon: React.ReactNode;
                }>
              ).map((opt) => {
                const isSelected = (form.theme || 'dark') === opt.id;
                return (
                  <button
                    type="button"
                    key={opt.id}
                    onClick={() => setForm({ ...form, theme: opt.id })}
                    className={`p-3 rounded-xl border text-left transition flex flex-col gap-1 ${
                      isSelected
                        ? 'bg-blue-600/15 border-blue-500/50 text-white shadow-sm'
                        : 'bg-[#111621] border-[#222b3d] text-slate-300 hover:bg-[#161e2e]'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-semibold">
                      {opt.icon}
                      <span>{opt.label}</span>
                    </div>
                    <span className="text-[10px] text-slate-400">{opt.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 1. Embedded Aria2c Engine Configuration */}
          <div className="p-4 rounded-xl bg-[#0b0e14] border border-[#222b3d] space-y-3">
            <div className="flex items-center gap-2 text-blue-400 font-semibold">
              <Cpu className="w-4 h-4" />
              Embedded Aria2c Sidecar & IDM Acceleration
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1">
                Default Download Directory
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={form.downloadDir}
                  onChange={(e) => setForm({ ...form, downloadDir: e.target.value })}
                  className="flex-1 px-3 py-2 bg-[#111621] border border-[#222b3d] rounded-lg text-slate-100 font-mono text-xs outline-none"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const picked = await window.kinetix.selectFolder(form.downloadDir);
                    if (picked) {
                      setForm({ ...form, downloadDir: picked });
                    }
                  }}
                  className="px-3 py-2 rounded-lg bg-[#161e2e] hover:bg-[#1f293d] text-slate-200 border border-[#25324a] text-xs font-medium inline-flex items-center gap-1.5 shrink-0 transition"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-blue-400" />
                  <span>Browse</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-slate-400 mb-1">
                  Max Connections / Server
                </label>
                <input
                  type="number"
                  min={1}
                  max={16}
                  value={form.maxConnectionsPerServer}
                  onChange={(e) =>
                    setForm({ ...form, maxConnectionsPerServer: Number(e.target.value) || 16 })
                  }
                  className="w-full px-3 py-1.5 bg-[#111621] border border-[#222b3d] rounded-lg text-slate-100 font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">
                  Split Segments (--split)
                </label>
                <input
                  type="number"
                  min={1}
                  max={32}
                  value={form.splitSegments}
                  onChange={(e) =>
                    setForm({ ...form, splitSegments: Number(e.target.value) || 16 })
                  }
                  className="w-full px-3 py-1.5 bg-[#111621] border border-[#222b3d] rounded-lg text-slate-100 font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">
                  Global Speed Cap (KB/s, 0=Unlim)
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.globalSpeedLimitKbps}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      globalSpeedLimitKbps: Number(e.target.value) || 0,
                      speedLimiterEnabled: Number(e.target.value) > 0,
                    })
                  }
                  className="w-full px-3 py-1.5 bg-[#111621] border border-[#222b3d] rounded-lg text-slate-100 font-mono"
                />
              </div>
            </div>
          </div>

          {/* 2. Intelligent Auto-Subtitle Engine */}
          <div className="p-4 rounded-xl bg-[#0b0e14] border border-[#222b3d] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-purple-400 font-semibold">
                <Subtitles className="w-4 h-4" />
                Intelligent Auto-Subtitle Engine (Side-by-Side UTF-8)
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.autoDownloadSubtitles}
                  onChange={(e) =>
                    setForm({ ...form, autoDownloadSubtitles: e.target.checked })
                  }
                  className="rounded border-slate-600 text-purple-600"
                />
                <span className="text-slate-200 font-medium">Auto-Download Subtitles</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-slate-400">Preferred Languages:</span>
              {[
                { code: 'fa', label: 'Persian (فارسی - FA)' },
                { code: 'en', label: 'English (EN)' },
                { code: 'tr', label: 'Turkish (TR)' },
                { code: 'ar', label: 'Arabic (AR)' },
                { code: 'es', label: 'Spanish (ES)' },
                { code: 'fr', label: 'French (FR)' },
                { code: 'de', label: 'German (DE)' },
                { code: 'ja', label: 'Japanese (JA)' },
              ].map((lang) => {
                const active = form.preferredSubtitleLanguages.includes(lang.code);
                return (
                  <button
                    type="button"
                    key={lang.code}
                    onClick={() => toggleLang(lang.code)}
                    className={`px-2.5 py-1 rounded-md font-mono text-xs border transition ${
                      active
                        ? 'bg-purple-600/30 text-purple-200 border-purple-500/50'
                        : 'bg-[#111621] text-slate-400 border-[#222b3d] hover:text-slate-200'
                    }`}
                  >
                    {lang.label}
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-[#1e2636] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.autoStreamSubtitles !== false}
                    onChange={(e) =>
                      setForm({ ...form, autoStreamSubtitles: e.target.checked })
                    }
                    className="rounded border-slate-600 text-purple-600"
                  />
                  <span className="text-slate-200 font-medium">
                    Auto-load subtitles when streaming
                  </span>
                </label>

                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.detectSystemSubtitleLanguage !== false}
                    onChange={(e) =>
                      setForm({ ...form, detectSystemSubtitleLanguage: e.target.checked })
                    }
                    className="rounded border-slate-600 text-purple-600"
                  />
                  <span className="text-slate-300">
                    Include OS language
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-[#161e2e] border border-[#25324a] text-[10px] font-mono text-cyan-300">
                    {typeof navigator !== 'undefined' ? navigator.language : 'en'}
                  </span>
                </label>
              </div>

              <div className="flex items-center bg-[#111621] p-0.5 rounded-lg border border-[#222b3d] text-[11px]">
                <button
                  type="button"
                  onClick={() => setForm({ ...form, streamSubtitleMode: 'multi' })}
                  className={`px-2.5 py-1 rounded-md font-medium transition ${
                    (form.streamSubtitleMode || 'multi') === 'multi'
                      ? 'bg-purple-600/35 text-purple-200'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                  title="Load all matching subtitle languages so you can switch live in mpv/in-app"
                >
                  Multi-Sub
                </button>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, streamSubtitleMode: 'best' })}
                  className={`px-2.5 py-1 rounded-md font-medium transition ${
                    form.streamSubtitleMode === 'best'
                      ? 'bg-purple-600/35 text-purple-200'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                  title="Load only the single highest-priority subtitle track"
                >
                  Best Only
                </button>
              </div>
            </div>

            <div className="pt-2 border-t border-[#1e2636] flex flex-wrap items-center justify-between gap-2">
              <span className="text-slate-300 font-medium">
                Default Streaming Audio (mpv &amp; VLC)
              </span>
              <div className="flex items-center bg-[#111621] p-0.5 rounded-lg border border-[#222b3d] text-[11px]">
                {(
                  [
                    { id: 'original', label: 'Original (SUB / JA)' },
                    { id: 'en', label: 'English (DUB)' },
                    { id: 'system', label: 'OS Language' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setForm({ ...form, preferredAudioLanguage: opt.id })}
                    className={`px-2.5 py-1 rounded-md font-medium transition ${
                      (form.preferredAudioLanguage || 'original') === opt.id
                        ? 'bg-emerald-600/30 text-emerald-200'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 3. Optional Pro Integrations */}
          <div className="p-4 rounded-xl bg-[#0b0e14] border border-[#222b3d] space-y-3">
            <div className="flex items-center gap-2 text-amber-400 font-semibold">
              <KeyRound className="w-4 h-4" />
              Optional Pro Integrations (Zero-Config Providers Work Without Keys)
            </div>

            <div className="grid grid-cols-1 gap-3">
              <div>
                <label className="block text-slate-300 font-medium mb-1">
                  Real-Debrid API Token (Unrestricts Magnets into Direct High-Speed HTTPS)
                </label>
                <input
                  type="password"
                  value={form.realDebridApiKey}
                  onChange={(e) => setForm({ ...form, realDebridApiKey: e.target.value })}
                  placeholder="Optional — Paste Real-Debrid REST API token..."
                  className="w-full px-3 py-1.5 bg-[#111621] border border-[#222b3d] rounded-lg text-slate-100 font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">
                    OpenSubtitles REST API v1 Key
                  </label>
                  <input
                    type="password"
                    value={form.openSubtitlesApiKey}
                    onChange={(e) =>
                      setForm({ ...form, openSubtitlesApiKey: e.target.value })
                    }
                    placeholder="Optional — api.opensubtitles.com key"
                    className="w-full px-3 py-1.5 bg-[#111621] border border-[#222b3d] rounded-lg text-slate-100 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">
                    SubDL API Key (Persian & English Subscene Successor)
                  </label>
                  <input
                    type="password"
                    value={form.subdlApiKey}
                    onChange={(e) => setForm({ ...form, subdlApiKey: e.target.value })}
                    placeholder="Optional — api.subdl.com key"
                    className="w-full px-3 py-1.5 bg-[#111621] border border-[#222b3d] rounded-lg text-slate-100 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">
                    Custom Prowlarr / Torznab Server URL
                  </label>
                  <input
                    type="text"
                    value={form.prowlarrUrl}
                    onChange={(e) => setForm({ ...form, prowlarrUrl: e.target.value })}
                    placeholder="http://localhost:9696"
                    className="w-full px-3 py-1.5 bg-[#111621] border border-[#222b3d] rounded-lg text-slate-100 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">
                    Prowlarr API Key
                  </label>
                  <input
                    type="password"
                    value={form.prowlarrApiKey}
                    onChange={(e) => setForm({ ...form, prowlarrApiKey: e.target.value })}
                    placeholder="Optional Prowlarr X-Api-Key"
                    className="w-full px-3 py-1.5 bg-[#111621] border border-[#222b3d] rounded-lg text-slate-100 font-mono"
                  />
                </div>
              </div>
            </div>
          </div>
            </>
          )}
        </div>

        <div className="px-4 md:px-5 pt-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] bg-[#0d111a] border-t border-[#222b3d] flex items-center justify-between gap-2.5">
          <span className="text-[11px] font-medium text-slate-400 tabular-nums">
            Kinetix v{APP_VERSION}
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-[#161c2a] hover:bg-[#1f293d] text-xs font-medium text-slate-300"
            >
              {activeTab === 'security' ? t('common.close') : t('common.cancel')}
            </button>
            {activeTab === 'general' && (
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white flex items-center gap-1.5 shadow-sm"
              >
                <Save className="w-3.5 h-3.5" />
                Save Configuration
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
};
