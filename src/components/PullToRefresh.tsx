import React, { useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';

interface PullToRefreshProps {
  onRefresh: () => Promise<void> | void;
  refreshing?: boolean;
  disabled?: boolean;
  accent?: 'blue' | 'fuchsia';
  className?: string;
  children: React.ReactNode;
}

const THRESHOLD_PX = 64;
const MAX_PULL_PX = 104;

export const PullToRefresh: React.FC<PullToRefreshProps> = ({
  onRefresh,
  refreshing = false,
  disabled = false,
  accent = 'blue',
  className = '',
  children,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const startYRef = useRef<number | null>(null);
  const pullingRef = useRef(false);
  const [pullDistance, setPullDistance] = useState(0);
  const [localRefreshing, setLocalRefreshing] = useState(false);

  const isBusy = refreshing || localRefreshing;
  const readyToRelease = pullDistance >= THRESHOLD_PX;

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (disabled || isBusy) return;
    const el = containerRef.current;
    if (!el || el.scrollTop > 0) return;
    if (e.touches.length !== 1) return;
    startYRef.current = e.touches[0].clientY;
    pullingRef.current = false;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (disabled || isBusy || startYRef.current === null) return;
    const el = containerRef.current;
    if (!el) return;

    const currentY = e.touches[0].clientY;
    const deltaY = currentY - startYRef.current;

    if (deltaY > 6 && el.scrollTop <= 0) {
      pullingRef.current = true;
      const damped = Math.min(MAX_PULL_PX, Math.pow(deltaY, 0.85) * 1.15);
      setPullDistance(damped);
    } else if (deltaY <= 0 && pullingRef.current) {
      setPullDistance(0);
    }
  };

  const finishPull = async () => {
    const shouldRefresh = pullingRef.current && pullDistance >= THRESHOLD_PX && !disabled && !isBusy;
    startYRef.current = null;
    pullingRef.current = false;
    setPullDistance(0);

    if (shouldRefresh) {
      setLocalRefreshing(true);
      try {
        await onRefresh();
      } finally {
        setLocalRefreshing(false);
      }
    }
  };

  const indicatorHeight = isBusy ? 46 : pullDistance;
  const progress = Math.min(1, pullDistance / THRESHOLD_PX);
  const accentText = accent === 'fuchsia' ? 'text-fuchsia-400' : 'text-blue-400';
  const accentBorder =
    accent === 'fuchsia' ? 'border-fuchsia-500/40' : 'border-blue-500/40';

  return (
    <div
      ref={containerRef}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={() => void finishPull()}
      onTouchCancel={() => void finishPull()}
      className={`overscroll-y-contain ${className}`}
    >
      <div
        aria-hidden={indicatorHeight <= 0}
        className="flex items-center justify-center overflow-hidden pointer-events-none transition-all duration-150 ease-out"
        style={{
          height: `${indicatorHeight}px`,
          marginTop: indicatorHeight > 0 ? '-6px' : '0px',
          opacity: isBusy ? 1 : progress,
        }}
      >
        <div
          className={`inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#121826] border ${accentBorder} text-[11px] font-medium text-slate-200 shadow-md`}
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${accentText} ${isBusy ? 'animate-spin' : ''}`}
            style={
              isBusy
                ? undefined
                : { transform: `rotate(${Math.round(progress * 180)}deg)` }
            }
          />
          <span>
            {isBusy
              ? 'Refreshing...'
              : readyToRelease
              ? 'Release to refresh'
              : 'Pull to refresh'}
          </span>
        </div>
      </div>
      {children}
    </div>
  );
};
