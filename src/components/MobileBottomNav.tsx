import React from 'react';
import { Search, Sparkles, Download, Database, Settings } from 'lucide-react';
import { useI18n } from '../i18n';

interface MobileBottomNavProps {
  activeView: 'downloads' | 'search' | 'anime';
  queueCount: number;
  activeCount: number;
  onViewChange: (view: 'downloads' | 'search' | 'anime') => void;
  onOpenRepos: () => void;
  onOpenSettings: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeView,
  queueCount,
  activeCount,
  onViewChange,
  onOpenRepos,
  onOpenSettings,
}) => {
  const { t } = useI18n();

  return (
    <nav
      aria-label="Mobile Navigation"
      className="md:hidden shrink-0 bg-[#101520]/95 backdrop-blur-md border-t border-[#1f293d] px-1.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] flex items-center justify-around gap-0.5 z-30 shadow-[0_-4px_16px_rgba(0,0,0,0.12)]"
    >
      <button
        type="button"
        onClick={() => onViewChange('search')}
        className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1 rounded-xl text-[10px] font-semibold active:scale-95 transition-all duration-150 ${
          activeView === 'search' ? 'text-blue-400 bg-blue-500/15 scale-[1.03]' : 'text-slate-400'
        }`}
      >
        <Search className="w-5 h-5" />
        <span>{t('toolbar.discover')}</span>
      </button>

      <button
        type="button"
        onClick={() => onViewChange('anime')}
        className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1 rounded-xl text-[10px] font-semibold active:scale-95 transition-all duration-150 ${
          activeView === 'anime' ? 'text-fuchsia-400 bg-fuchsia-500/15 scale-[1.03]' : 'text-slate-400'
        }`}
      >
        <Sparkles className="w-5 h-5" />
        <span>{t('toolbar.anime')}</span>
      </button>

      <button
        type="button"
        onClick={() => onViewChange('downloads')}
        className={`relative flex flex-col items-center justify-center gap-0.5 px-3 py-1 rounded-xl text-[10px] font-semibold active:scale-95 transition-all duration-150 ${
          activeView === 'downloads' ? 'text-emerald-400 bg-emerald-500/15 scale-[1.03]' : 'text-slate-400'
        }`}
      >
        <Download className="w-5 h-5" />
        <span>{t('toolbar.queue')}</span>
        {(activeCount > 0 || queueCount > 0) && (
          <span
            className={`absolute top-0.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-mono font-bold flex items-center justify-center ${
              activeCount > 0 ? 'bg-emerald-500 text-black' : 'bg-slate-700 text-slate-200'
            }`}
          >
            {activeCount > 0 ? activeCount : queueCount}
          </span>
        )}
      </button>

      <button
        type="button"
        onClick={onOpenRepos}
        className="flex flex-col items-center justify-center gap-0.5 px-3 py-1 rounded-xl text-[10px] font-semibold text-slate-400 active:scale-95 transition-all duration-150"
      >
        <Database className="w-5 h-5" />
        <span>{t('toolbar.repositories')}</span>
      </button>

      <button
        type="button"
        onClick={onOpenSettings}
        className="flex flex-col items-center justify-center gap-0.5 px-3 py-1 rounded-xl text-[10px] font-semibold text-slate-400 active:scale-95 transition-all duration-150"
      >
        <Settings className="w-5 h-5" />
        <span>Settings</span>
      </button>
    </nav>
  );
};
