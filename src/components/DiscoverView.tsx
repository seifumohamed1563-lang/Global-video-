import { useMemo, useState } from 'react';
import { Heart, Play, Search, X } from 'lucide-react';
import { CATEGORY_TABS, formatCompactCount } from '../data/seedVideos';
import type { CategoryTab, VideoItem } from '../types';
import { CreatorAvatar } from './CreatorAvatar';

interface DiscoverViewProps {
  videos: VideoItem[];
  initialQuery?: string;
  onSelectVideo: (videoId: string) => void;
}

export function DiscoverView({
  videos,
  initialQuery = '',
  onSelectVideo,
}: DiscoverViewProps) {
  const [query, setQuery] = useState(initialQuery);
  const [selectedCategory, setSelectedCategory] = useState<CategoryTab>('For You');

  const trendingTags = useMemo(() => {
    const counts = new Map<string, number>();
    videos.forEach((v) => {
      v.hashtags.forEach((tag) => {
        counts.set(tag, (counts.get(tag) ?? 0) + v.likes);
      });
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([tag]) => tag);
  }, [videos]);

  const filteredVideos = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^#/, '');
    return videos.filter((v) => {
      const matchesCategory =
        selectedCategory === 'For You' || v.categories.includes(selectedCategory);
      if (!matchesCategory) return false;
      if (!q) return true;
      return (
        v.caption.toLowerCase().includes(q) ||
        v.creator.handle.toLowerCase().includes(q) ||
        v.creator.displayName.toLowerCase().includes(q) ||
        v.hashtags.some((t) => t.toLowerCase().includes(q)) ||
        v.categories.some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [videos, query, selectedCategory]);

  return (
    <section
      aria-label="Discover videos"
      className="h-full w-full overflow-y-auto bg-black text-white pb-20 lg:pb-8"
    >
      <div className="max-w-5xl mx-auto px-4 pt-4 space-y-5">
        {/* Search bar */}
        <div className="flex items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-white/45 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search creators, topics, or #hashtags"
              aria-label="Search videos and creators"
              className="w-full h-11 pl-10 pr-10 rounded-xl bg-[#111318] border border-white/10 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-[#FF2E54]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="min-h-[40px] min-w-[40px] absolute right-0.5 top-1/2 -translate-y-1/2 flex items-center justify-center text-white/55 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Interactive category filter bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {CATEGORY_TABS.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`min-h-[40px] px-3.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF2E54] ${
                  active
                    ? 'bg-white text-black font-semibold'
                    : 'bg-[#111318] text-white/70 hover:text-white border border-white/10'
                }`}
              >
                {cat === 'For You' ? 'All Channels' : cat}
              </button>
            );
          })}
        </div>

        {/* Trending hashtags row */}
        <div className="flex items-center gap-3 overflow-x-auto no-scrollbar py-1 border-b border-white/8">
          <span className="text-xs font-semibold text-white/45 shrink-0">
            Trending
          </span>
          {trendingTags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setQuery(tag)}
              className="min-h-[36px] text-xs font-medium text-white/80 hover:text-[#FF2E54] whitespace-nowrap shrink-0 transition-colors"
            >
              #{tag}
            </button>
          ))}
        </div>

        {/* Grid */}
        {filteredVideos.length === 0 ? (
          <div className="py-16 text-center space-y-2">
            <p className="text-sm font-medium text-white/80">
              No matching clips found
            </p>
            <p className="text-xs text-white/50">
              Try clearing your search or switching channels.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSelectedCategory('For You');
              }}
              className="mt-3 h-10 px-4 rounded-xl bg-[#181B22] border border-white/10 text-xs font-medium text-white hover:bg-[#222630]"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {filteredVideos.map((video) => (
              <button
                key={video.id}
                type="button"
                onClick={() => onSelectVideo(video.id)}
                className="group text-left rounded-2xl overflow-hidden bg-[#111318] border border-white/8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF2E54]"
              >
                <div className="relative aspect-[9/16] overflow-hidden bg-[#181B22]">
                  {video.posterUrl ? (
                    <img
                      src={video.posterUrl}
                      alt={video.caption}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                  ) : (
                    <video
                      src={video.videoUrl}
                      muted
                      playsInline
                      preload="metadata"
                      className="w-full h-full object-cover"
                    />
                  )}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/20"
                  />
                  <div className="absolute top-2.5 left-2.5 text-[11px] font-medium text-white/85 flex items-center gap-1">
                    <Play className="w-3 h-3 fill-white" />
                    <span>{video.categories[0]}</span>
                  </div>
                  <div className="absolute bottom-2.5 inset-x-2.5 flex items-center justify-between gap-2 text-xs text-white">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <CreatorAvatar
                        name={video.creator.displayName}
                        handle={video.creator.handle}
                        avatarUrl={video.creator.avatarUrl}
                        color={video.creator.avatarColor}
                        size="sm"
                      />
                      <span className="truncate text-[11.5px] font-medium text-white/95">
                        {video.creator.handle}
                      </span>
                    </div>
                    <span className="flex items-center gap-1 text-[11px] tabular-nums text-white/85 shrink-0">
                      <Heart className="w-3 h-3" />
                      {formatCompactCount(video.likes)}
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
