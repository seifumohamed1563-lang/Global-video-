import { Radio, RefreshCw, Search } from 'lucide-react';
import { CATEGORY_TABS } from '../data/seedVideos';
import type { CategoryTab } from '../types';

interface TopCategoryTabsProps {
  activeCategory: CategoryTab;
  onSelectCategory: (category: CategoryTab) => void;
  onRefreshTrending?: () => void;
  onOpenSearch: () => void;
  onOpenLive?: () => void;
  liveCount?: number;
  variant?: 'overlay' | 'desktop';
}

export function TopCategoryTabs({
  activeCategory,
  onSelectCategory,
  onRefreshTrending,
  onOpenSearch,
  onOpenLive,
  liveCount = 0,
  variant = 'overlay',
}: TopCategoryTabsProps) {
  const isOverlay = variant === 'overlay';

  return (
    <header
      className={
        isOverlay
          ? 'absolute top-0 left-0 right-0 z-30 h-12 px-3 flex items-center justify-between gap-2 bg-gradient-to-b from-black/85 via-black/45 to-transparent'
          : 'h-12 px-4 flex items-center justify-between gap-3 border-b border-white/10 bg-black/90 backdrop-blur-xl shrink-0'
      }
    >
      <span className="text-[13px] font-display font-extrabold tracking-tight text-white whitespace-nowrap shrink-0 pr-2.5 border-r border-white/15 flex items-center gap-1.5">
        <img
          src="/icon.svg"
          alt=""
          aria-hidden="true"
          className="w-4 h-4 rounded-[4px]"
        />
        <span>Global Video</span>
      </span>

      {onOpenLive && (
        <button
          type="button"
          onClick={onOpenLive}
          aria-label="Open Live video streams"
          className="h-7 px-2 rounded-md bg-[#FF0050] hover:bg-[#e60047] text-white text-[11px] font-extrabold tracking-wide flex items-center gap-1 shrink-0 whitespace-nowrap transition-colors shadow-sm"
        >
          <Radio className="w-3 h-3" />
          <span>LIVE</span>
          {liveCount > 0 && (
            <span className="ml-0.5 text-[10px] tabular-nums opacity-95">
              {liveCount}
            </span>
          )}
        </button>
      )}

      <nav
        aria-label="Feed categories"
        className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0 flex-1"
      >
        {CATEGORY_TABS.map((tab) => {
          const isActive = activeCategory === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => {
                if (tab === 'For You' && isActive && onRefreshTrending) {
                  onRefreshTrending();
                } else {
                  onSelectCategory(tab);
                }
              }}
              aria-pressed={isActive}
              className={`relative min-h-[40px] px-2.5 flex items-center justify-center gap-1 text-[13.5px] font-display tracking-tight whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF0050] rounded-md ${
                isActive
                  ? 'text-white font-bold'
                  : 'text-white/60 font-medium hover:text-white/90'
              }`}
            >
              <span>{tab}</span>
              {tab === 'For You' && isActive && onRefreshTrending && (
                <RefreshCw className="w-3 h-3 text-[#00F2EA]" aria-hidden="true" />
              )}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-1 left-2.5 right-2.5 h-[2.5px] rounded-full bg-gradient-to-r from-[#00F2EA] to-[#FF0050]"
                />
              )}
            </button>
          );
        })}
      </nav>

      <button
        type="button"
        onClick={onOpenSearch}
        aria-label="Search videos and creators"
        className="min-h-[44px] min-w-[44px] -mr-1 flex items-center justify-center text-white/85 hover:text-white transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF2E54] rounded-full"
      >
        <Search className="w-5 h-5" />
      </button>
    </header>
  );
}
