import { Play, X } from 'lucide-react';
import { formatCompactCount } from '../data/seedVideos';
import type { Creator, VideoItem } from '../types';
import { CreatorAvatar } from './CreatorAvatar';

interface CreatorModalProps {
  creator: Creator | null;
  videos: VideoItem[];
  isFollowing: boolean;
  onToggleFollow: (creatorId: string) => void;
  onSelectVideo: (videoId: string) => void;
  onClose: () => void;
}

export function CreatorModal({
  creator,
  videos,
  isFollowing,
  onToggleFollow,
  onSelectVideo,
  onClose,
}: CreatorModalProps) {
  if (!creator) return null;

  const creatorVideos = videos.filter((v) => v.creator.id === creator.id);
  const totalLikes = creatorVideos.reduce((sum, v) => sum + v.likes, 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-black/65 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${creator.displayName} profile`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[85dvh] flex flex-col bg-[#111318] border-t lg:border border-white/15 rounded-t-3xl lg:rounded-3xl overflow-hidden text-white shadow-2xl"
      >
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between shrink-0">
          <span className="text-sm font-display font-bold tracking-tight">
            {creator.handle}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close creator profile"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center text-white/65 hover:text-white rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF2E54]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-5">
          <div className="flex flex-col items-center text-center">
            <CreatorAvatar
              name={creator.displayName}
              handle={creator.handle}
              avatarUrl={creator.avatarUrl}
              color={creator.avatarColor}
              size="xl"
              verified={creator.verified}
            />
            <h2 className="mt-3 text-lg font-display font-bold">
              {creator.displayName}
            </h2>
            <p className="mt-1.5 text-sm text-white/70 max-w-sm leading-relaxed">
              {creator.bio}
            </p>

            {/* Unboxed stats */}
            <div className="mt-4 flex items-center gap-6 text-center">
              <div>
                <div className="text-base font-display font-bold tabular-nums">
                  {formatCompactCount(creator.following)}
                </div>
                <div className="text-xs text-white/55">Following</div>
              </div>
              <div className="h-6 w-px bg-white/10" />
              <div>
                <div className="text-base font-display font-bold tabular-nums">
                  {formatCompactCount(
                    creator.followers + (isFollowing ? 1 : 0)
                  )}
                </div>
                <div className="text-xs text-white/55">Followers</div>
              </div>
              <div className="h-6 w-px bg-white/10" />
              <div>
                <div className="text-base font-display font-bold tabular-nums">
                  {formatCompactCount(totalLikes)}
                </div>
                <div className="text-xs text-white/55">Likes</div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onToggleFollow(creator.id)}
              className={`mt-5 h-11 px-8 rounded-xl text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                isFollowing
                  ? 'bg-[#181B22] border border-white/15 text-white hover:bg-[#222630]'
                  : 'bg-[#FF2E54] text-white hover:bg-[#e82449]'
              }`}
            >
              {isFollowing ? 'Following' : 'Follow'}
            </button>
          </div>

          <div className="border-t border-white/10 pt-4">
            <h3 className="text-xs font-semibold text-white/60 mb-3">
              Videos ({creatorVideos.length})
            </h3>
            <div className="grid grid-cols-3 gap-2">
              {creatorVideos.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    onSelectVideo(v.id);
                    onClose();
                  }}
                  className="relative aspect-[9/16] rounded-xl overflow-hidden bg-[#181B22] group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF2E54]"
                >
                  <img
                    src={v.posterUrl}
                    alt={v.caption}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                  />
                  <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/80 to-transparent flex items-center gap-1 text-[11px] font-semibold tabular-nums text-white">
                    <Play className="w-3 h-3 fill-white" />
                    <span>{formatCompactCount(v.likes)}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
