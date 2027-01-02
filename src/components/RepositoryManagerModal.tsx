import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  X,
  Database,
  Upload,
  Download,
  Globe,
  Radio,
  Server,
  Layers,
  Plus,
  Trash2,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Check,
  Loader2,
  FileJson,
  FileText,
  Package,
} from 'lucide-react';
import { useI18n } from '../i18n';
import type {
  KinetixRepositoryBundle,
  ProviderEndpointKind,
  RepositoryImportMode,
} from '../types/ipc';

export const DEFAULT_GITHUB_REPO_URL =
  'https://raw.githubusercontent.com/aeskafi/kinetix/main/kinetix-default-repo.json';

interface RepositoryManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRepositoryChanged: () => void;
  onNotify?: (title: string, subtitle?: string, type?: 'success' | 'error') => void;
}

type RepoTab = 'io' | 'trackers' | 'providers' | 'catalogs';

export const RepositoryManagerModal: React.FC<RepositoryManagerModalProps> = ({
  isOpen,
  onClose,
  onRepositoryChanged,
  onNotify,
}) => {
  const { t } = useI18n();
  const [tab, setTab] = useState<RepoTab>('io');
  const [bundle, setBundle] = useState<KinetixRepositoryBundle | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ text: string; isError?: boolean } | null>(null);

  // Import/Export state
  const [importMode, setImportMode] = useState<RepositoryImportMode>('merge');
  const [remoteUrl, setRemoteUrl] = useState(DEFAULT_GITHUB_REPO_URL);
  const [pasteInput, setPasteInput] = useState('');
  const [copiedJson, setCopiedJson] = useState(false);

  // Add Tracker state
  const [newTrackerUrl, setNewTrackerUrl] = useState('');

  // Add Provider state
  const [provName, setProvName] = useState('');
  const [provKind, setProvKind] = useState<ProviderEndpointKind>('yts');
  const [provUrl, setProvUrl] = useState('');

  const loadRepo = useCallback(async () => {
    const data = await window.kinetix.getRepository();
    setBundle(data);
  }, []);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (isOpen) {
      setStatusMsg(null);
      void loadRepo();
    }
  }, [isOpen, loadRepo]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  if (!isOpen) return null;

  const afterMutate = (next: KinetixRepositoryBundle, msg?: string) => {
    setBundle(next);
    onRepositoryChanged();
    if (msg) setStatusMsg({ text: msg });
  };

  const handleImportFile = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await window.kinetix.importRepositoryFromFile(importMode);
      if (!res) return;
      await loadRepo();
      onRepositoryChanged();
      const detail = `+${res.addedTrackers} trackers, +${res.addedProviders} providers, +${res.addedCatalogItems} catalog items (${res.formatDetected})`;
      setStatusMsg({ text: `Imported successfully: ${detail}` });
      onNotify?.('Repository Imported', detail, 'success');
    } catch (err: any) {
      setStatusMsg({ text: err?.message || 'Import failed', isError: true });
    } finally {
      setBusy(false);
    }
  };

  const handleImportUrl = async (targetUrl?: string) => {
    const urlToUse = (targetUrl || remoteUrl).trim();
    if (!urlToUse) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await window.kinetix.importRepositoryFromUrl(urlToUse, importMode);
      await loadRepo();
      onRepositoryChanged();
      const detail = `+${res.addedTrackers} trackers, +${res.addedProviders} providers, +${res.addedCatalogItems} catalog items`;
      setStatusMsg({ text: `Synced from URL: ${detail}` });
      onNotify?.('Remote Repository Imported', detail, 'success');
    } catch (err: any) {
      setStatusMsg({ text: err?.message || 'Remote fetch failed', isError: true });
    } finally {
      setBusy(false);
    }
  };

  const handleImportPaste = async () => {
    if (!pasteInput.trim()) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await window.kinetix.importRepositoryText(
        pasteInput,
        importMode,
        'Pasted Input'
      );
      setPasteInput('');
      await loadRepo();
      onRepositoryChanged();
      const detail = `+${res.addedTrackers} trackers, +${res.addedProviders} providers, +${res.addedCatalogItems} catalog items`;
      setStatusMsg({ text: `Imported: ${detail}` });
      onNotify?.('Repository Updated', detail, 'success');
    } catch (err: any) {
      setStatusMsg({ text: err?.message || 'Failed to parse pasted content', isError: true });
    } finally {
      setBusy(false);
    }
  };

  const handleExport = async (format: 'json' | 'json.gz' | 'trackers.txt') => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const savedPath = await window.kinetix.exportRepositoryToFile({ format });
      if (savedPath) {
        setStatusMsg({ text: `Exported repository to ${savedPath}` });
        onNotify?.('Repository Exported', savedPath, 'success');
      }
    } catch (err: any) {
      setStatusMsg({ text: err?.message || 'Export failed', isError: true });
    } finally {
      setBusy(false);
    }
  };

  const handleCopyExportJson = async () => {
    const text = await window.kinetix.exportRepositoryText({ format: 'json' });
    await navigator.clipboard.writeText(text);
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 2000);
  };

  const handleAddTracker = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTrackerUrl.trim()) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const next = await window.kinetix.addTracker(newTrackerUrl, 'Custom');
      setNewTrackerUrl('');
      afterMutate(next, 'Tracker added.');
    } catch (err: any) {
      setStatusMsg({ text: err?.message || 'Invalid tracker URL', isError: true });
    } finally {
      setBusy(false);
    }
  };

  const handleAddProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!provName.trim() || !provUrl.trim()) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const next = await window.kinetix.upsertProvider({
        id: `prov-${Date.now()}`,
        name: provName.trim(),
        kind: provKind,
        baseUrl: provUrl.trim(),
        enabled: true,
      });
      setProvName('');
      setProvUrl('');
      afterMutate(next, 'Provider endpoint saved.');
    } catch (err: any) {
      setStatusMsg({ text: err?.message || 'Invalid provider', isError: true });
    } finally {
      setBusy(false);
    }
  };

  const totalCatalogItems =
    bundle?.catalogPacks.reduce((s, p) => s + (p.items?.length || 0), 0) || 0;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-0 md:p-4 kinetix-backdrop-enter"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl h-full md:h-auto md:max-h-[88vh] bg-[#111621] md:border border-[#222b3d] rounded-none md:rounded-2xl shadow-2xl overflow-hidden flex flex-col kinetix-sheet-enter"
      >
        {/* Header */}
        <div className="px-4 md:px-5 pt-[max(0.85rem,env(safe-area-inset-top))] pb-3.5 border-b border-[#1f293d] bg-[#0d111a] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 border border-cyan-400/25 flex items-center justify-center shadow-md shadow-blue-950/40 shrink-0">
              <Database className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold text-white truncate">{t('repo.title')}</h2>
              <p className="text-[11px] text-slate-400 truncate">{t('repo.subtitle')}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Repository Manager"
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-[#1a2234] transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-3 md:px-5 py-2.5 bg-[#0b0f17] border-b border-[#1f293d] flex items-center justify-between gap-2 text-xs overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1 flex-nowrap shrink-0">
            {(
              [
                { id: 'io', label: t('repo.tabOverview'), icon: <Upload className="w-3.5 h-3.5" /> },
                {
                  id: 'trackers',
                  label: `${t('repo.tabTrackers')} (${bundle?.trackers.length || 0})`,
                  icon: <Radio className="w-3.5 h-3.5" />,
                },
                {
                  id: 'providers',
                  label: `${t('repo.tabProviders')} (${bundle?.providers.length || 0})`,
                  icon: <Server className="w-3.5 h-3.5" />,
                },
                {
                  id: 'catalogs',
                  label: `${t('repo.tabCatalogs')} (${totalCatalogItems})`,
                  icon: <Layers className="w-3.5 h-3.5" />,
                },
              ] as Array<{ id: RepoTab; label: string; icon: React.ReactNode }>
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3 py-1.5 rounded-lg font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition ${
                  tab === item.id
                    ? 'bg-blue-600/25 text-blue-300 border border-blue-500/45'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              const next = await window.kinetix.clearRepository();
              afterMutate(next, 'Repository cleared.');
            }}
            className="px-2.5 py-1 rounded-lg bg-[#161c2a] hover:bg-red-950/60 text-slate-400 hover:text-red-300 border border-[#222d42] text-[11px] inline-flex items-center gap-1 transition"
          >
            <Trash2 className="w-3 h-3" />
            <span>{t('repo.clearAllBtn')}</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {statusMsg && (
            <div
              className={`p-3 rounded-xl border flex items-center gap-2 ${
                statusMsg.isError
                  ? 'bg-red-950/50 border-red-500/40 text-red-200'
                  : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
              }`}
            >
              {statusMsg.isError ? (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              )}
              <span>{statusMsg.text}</span>
            </div>
          )}

          {/* TAB 1: Import & Export */}
          {tab === 'io' && (
            <div className="space-y-4">
              {/* Import Mode Switcher */}
              <div className="p-4 rounded-xl bg-[#0b0e14] border border-[#222b3d] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-white flex items-center gap-1.5">
                    <Upload className="w-4 h-4 text-blue-400" />
                    Import Repositories, Trackers & Catalogs
                  </span>
                  <div className="flex items-center gap-1 bg-[#111621] p-0.5 rounded-lg border border-[#222b3d]">
                    {(['merge', 'replace'] as RepositoryImportMode[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setImportMode(m)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition ${
                          importMode === m
                            ? 'bg-blue-600 text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {m === 'merge' ? t('repo.mergeMode') : t('repo.replaceMode')}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Quick File + Official Default Repo Buttons */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleImportFile()}
                    className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold flex items-center justify-center gap-2 shadow-sm transition"
                  >
                    {busy ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <FileJson className="w-4 h-4" />
                    )}
                    <span>{t('repo.importFileBtn')}</span>
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleImportUrl(DEFAULT_GITHUB_REPO_URL)}
                    className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center justify-center gap-2 shadow-sm transition"
                  >
                    <Globe className="w-4 h-4" />
                    <span>{t('discover.importDefaultOnline')}</span>
                  </button>
                </div>

                {/* Remote URL Input */}
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={remoteUrl}
                    onChange={(e) => setRemoteUrl(e.target.value)}
                    placeholder={t('repo.importUrlPlaceholder')}
                    className="flex-1 px-3 py-2 rounded-lg bg-[#111621] border border-[#222b3d] focus:border-blue-500 text-slate-100 font-mono text-xs outline-none"
                  />
                  <button
                    type="button"
                    disabled={busy || !remoteUrl.trim()}
                    onClick={() => void handleImportUrl()}
                    className="px-3.5 py-2 rounded-lg bg-[#161e2e] hover:bg-[#1f293d] text-blue-300 border border-[#25324a] font-semibold inline-flex items-center gap-1.5 shrink-0 transition"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{t('repo.importUrlBtn')}</span>
                  </button>
                </div>

                {/* Paste Raw JSON / Tracker List / Magnets */}
                <div className="space-y-2">
                  <textarea
                    rows={4}
                    value={pasteInput}
                    onChange={(e) => setPasteInput(e.target.value)}
                    placeholder={t('repo.pastePlaceholder')}
                    className="w-full p-3 rounded-lg bg-[#111621] border border-[#222b3d] focus:border-blue-500 text-slate-100 font-mono text-xs outline-none resize-none"
                  />
                  <button
                    type="button"
                    disabled={busy || !pasteInput.trim()}
                    onClick={() => void handleImportPaste()}
                    className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white font-semibold inline-flex items-center gap-1.5 transition"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{t('repo.importPasteBtn')}</span>
                  </button>
                </div>
              </div>

              {/* Export Section */}
              <div className="p-4 rounded-xl bg-[#0b0e14] border border-[#222b3d] space-y-3">
                <div className="font-semibold text-white flex items-center gap-1.5">
                  <Download className="w-4 h-4 text-emerald-400" />
                  <span>Export & Share Your Repository (API Keys Always Stripped)</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleExport('json')}
                    className="px-3.5 py-2 rounded-xl bg-[#161e2e] hover:bg-[#1f293d] text-slate-100 border border-[#25324a] font-medium inline-flex items-center gap-1.5 transition"
                  >
                    <FileJson className="w-3.5 h-3.5 text-blue-400" />
                    <span>{t('repo.exportJsonBtn')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleExport('json.gz')}
                    className="px-3.5 py-2 rounded-xl bg-[#161e2e] hover:bg-[#1f293d] text-slate-100 border border-[#25324a] font-medium inline-flex items-center gap-1.5 transition"
                  >
                    <Package className="w-3.5 h-3.5 text-purple-400" />
                    <span>{t('repo.exportGzBtn')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleExport('trackers.txt')}
                    className="px-3.5 py-2 rounded-xl bg-[#161e2e] hover:bg-[#1f293d] text-slate-100 border border-[#25324a] font-medium inline-flex items-center gap-1.5 transition"
                  >
                    <FileText className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{t('repo.exportTrackersBtn')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyExportJson()}
                    className="px-3.5 py-2 rounded-xl bg-[#161e2e] hover:bg-[#1f293d] text-slate-200 border border-[#25324a] font-medium inline-flex items-center gap-1.5 transition"
                  >
                    {copiedJson ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-slate-400" />
                    )}
                    <span>{copiedJson ? 'Copied JSON!' : 'Copy JSON'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Trackers */}
          {tab === 'trackers' && bundle && (
            <div className="space-y-3">
              <form onSubmit={handleAddTracker} className="flex gap-2">
                <input
                  type="text"
                  value={newTrackerUrl}
                  onChange={(e) => setNewTrackerUrl(e.target.value)}
                  placeholder={t('repo.addTrackerPlaceholder')}
                  className="flex-1 px-3 py-2 rounded-lg bg-[#0b0e14] border border-[#222b3d] focus:border-blue-500 text-slate-100 font-mono text-xs outline-none"
                />
                <button
                  type="submit"
                  disabled={busy || !newTrackerUrl.trim()}
                  className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t('common.add')}</span>
                </button>
              </form>

              {bundle.trackerSubscriptions.length > 0 && (
                <div className="p-3 rounded-xl bg-[#0b0e14] border border-[#222b3d] space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Remote Tracker Subscriptions
                  </div>
                  {bundle.trackerSubscriptions.map((sub) => (
                    <div
                      key={sub.id}
                      className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#111621] border border-[#1f293d]"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-200 truncate">{sub.name}</div>
                        <div className="text-[11px] font-mono text-slate-500 truncate">
                          {sub.url}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          try {
                            const res = await window.kinetix.syncTrackerSubscription(sub.id);
                            await loadRepo();
                            onRepositoryChanged();
                            setStatusMsg({
                              text: `Synced ${sub.name}: +${res.addedTrackers} new trackers`,
                            });
                          } catch (err: any) {
                            setStatusMsg({ text: err?.message || 'Sync failed', isError: true });
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="px-2.5 py-1 rounded-lg bg-blue-600/20 hover:bg-blue-600/35 text-blue-300 border border-blue-500/40 text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>{t('repo.syncNow')}</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="rounded-xl border border-[#222b3d] bg-[#0b0e14] divide-y divide-[#161f30] max-h-72 overflow-y-auto">
                {bundle.trackers.length === 0 ? (
                  <div className="p-6 text-center text-slate-500">
                    No BitTorrent trackers configured. Import <code>kinetix-default-trackers.txt</code> or add one above.
                  </div>
                ) : (
                  bundle.trackers.map((tr) => (
                    <div
                      key={tr.url}
                      className="px-3.5 py-2 flex items-center justify-between gap-2 hover:bg-[#141a28]"
                    >
                      <label className="flex items-center gap-2.5 min-w-0 cursor-pointer flex-1">
                        <input
                          type="checkbox"
                          checked={tr.enabled}
                          onChange={async (e) => {
                            const next = await window.kinetix.toggleTracker(
                              tr.url,
                              e.target.checked
                            );
                            afterMutate(next);
                          }}
                        />
                        <span className="font-mono text-slate-200 truncate">{tr.url}</span>
                      </label>
                      <button
                        type="button"
                        onClick={async () => {
                          const next = await window.kinetix.removeTracker(tr.url);
                          afterMutate(next);
                        }}
                        className="p-1 rounded text-slate-500 hover:text-red-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 3: Providers */}
          {tab === 'providers' && bundle && (
            <div className="space-y-3">
              <form
                onSubmit={handleAddProvider}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2"
              >
                <input
                  type="text"
                  value={provName}
                  onChange={(e) => setProvName(e.target.value)}
                  placeholder={t('repo.addProviderName')}
                  className="sm:col-span-3 px-3 py-2 rounded-lg bg-[#0b0e14] border border-[#222b3d] text-slate-100 text-xs outline-none"
                />
                <select
                  value={provKind}
                  onChange={(e) => setProvKind(e.target.value as ProviderEndpointKind)}
                  className="sm:col-span-2 px-2.5 py-2 rounded-lg bg-[#0b0e14] border border-[#222b3d] text-slate-100 text-xs font-mono outline-none"
                >
                  <option value="cinemeta">cinemeta</option>
                  <option value="torrentio">torrentio</option>
                  <option value="yts">yts</option>
                  <option value="eztv">eztv</option>
                  <option value="archive">archive</option>
                  <option value="subtitles_v3">subtitles_v3</option>
                  <option value="custom">custom</option>
                </select>
                <input
                  type="text"
                  value={provUrl}
                  onChange={(e) => setProvUrl(e.target.value)}
                  placeholder={t('repo.addProviderUrl')}
                  className="sm:col-span-5 px-3 py-2 rounded-lg bg-[#0b0e14] border border-[#222b3d] text-slate-100 font-mono text-xs outline-none"
                />
                <button
                  type="submit"
                  disabled={busy || !provName.trim() || !provUrl.trim()}
                  className="sm:col-span-2 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold inline-flex items-center justify-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t('common.add')}</span>
                </button>
              </form>

              <div className="rounded-xl border border-[#222b3d] bg-[#0b0e14] divide-y divide-[#161f30]">
                {bundle.providers.length === 0 ? (
                  <div className="p-6 text-center text-slate-500">
                    No search/metadata providers configured yet. Import <code>kinetix-default-repo.json</code> in the Import tab.
                  </div>
                ) : (
                  bundle.providers.map((p) => (
                    <div
                      key={p.id}
                      className="p-3 flex items-center justify-between gap-3 hover:bg-[#141a28]"
                    >
                      <label className="flex items-start gap-2.5 min-w-0 flex-1 cursor-pointer">
                        <input
                          type="checkbox"
                          className="mt-1"
                          checked={p.enabled}
                          onChange={async (e) => {
                            const next = await window.kinetix.toggleProvider(
                              p.id,
                              e.target.checked
                            );
                            afterMutate(next);
                          }}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-slate-100">{p.name}</span>
                            <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 font-mono text-[10px]">
                              {p.kind}
                            </span>
                          </div>
                          <div className="font-mono text-[11px] text-slate-400 truncate mt-0.5">
                            {p.baseUrl}
                          </div>
                        </div>
                      </label>
                      <button
                        type="button"
                        onClick={async () => {
                          const next = await window.kinetix.removeProvider(p.id);
                          afterMutate(next);
                        }}
                        className="p-1.5 rounded text-slate-500 hover:text-red-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 4: Catalog Packs */}
          {tab === 'catalogs' && bundle && (
            <div className="rounded-xl border border-[#222b3d] bg-[#0b0e14] divide-y divide-[#161f30]">
              {bundle.catalogPacks.length === 0 ? (
                <div className="p-6 text-center text-slate-500">
                  No catalog packs imported yet. Import <code>kinetix-default-repo.json</code> or a magnet list to populate Discover.
                </div>
              ) : (
                bundle.catalogPacks.map((pack) => (
                  <div
                    key={pack.id}
                    className="p-3.5 flex items-center justify-between gap-3 hover:bg-[#141a28]"
                  >
                    <label className="flex items-start gap-2.5 min-w-0 flex-1 cursor-pointer">
                      <input
                        type="checkbox"
                        className="mt-1"
                        checked={pack.enabled}
                        onChange={async (e) => {
                          const next = await window.kinetix.toggleCatalogPack(
                            pack.id,
                            e.target.checked
                          );
                          afterMutate(next);
                        }}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-white">{pack.name}</span>
                          <span className="px-2 py-0.5 rounded-md bg-blue-500/15 text-blue-300 border border-blue-500/30 font-mono text-[10px] uppercase">
                            {pack.region}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono text-[10px]">
                            {pack.items.length} items
                          </span>
                        </div>
                        {pack.description && (
                          <p className="text-[11px] text-slate-400 mt-0.5">{pack.description}</p>
                        )}
                      </div>
                    </label>
                    <button
                      type="button"
                      onClick={async () => {
                        const next = await window.kinetix.removeCatalogPack(pack.id);
                        afterMutate(next);
                      }}
                      className="p-1.5 rounded text-slate-500 hover:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-[#0d111a] border-t border-[#222b3d] flex items-center justify-between text-[11px] text-slate-400">
          <span>
            Tip: Keep <code>kinetix-default-repo.json</code> or export your custom repo to sync across devices.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-[#161c2a] hover:bg-[#1f293d] text-xs font-medium text-slate-200"
          >
            {t('common.close')}
          </button>
        </div>
      </div>
    </div>
  );
};
