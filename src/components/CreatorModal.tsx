import { useState } from 'react';
import { Check, Link2, MessageSquare, Play, Share2, X } from 'lucide-react';
import { formatCompactCount } from '../data/seedVideos';
import type { Creator, VideoItem } from '../types';
import { CreatorAvatar } from './CreatorAvatar';

interface CreatorModalProps {
  creator: Creator | null;
  videos: VideoItem[];
  isFollowing: boolean;
  onToggleFollow: (creatorId: string) => void;
  onSelectVideo: (videoId: string) => void;
  onMessageCreator?: (creator: Creator) => void;
  onCopyProfileLink?: (creator: Creator, url: string) => void;
  onClose: () => void;
}

export function CreatorModal({
  creator,
  videos,
  isFollowing,
  onToggleFollow,
  onSelectVideo,
  onMessageCreator,
  onCopyProfileLink,
  onClose,
}: CreatorModalProps) {
  const [copiedProfile, setCopiedProfile] = useState(false);

  if (!creator) return null;

  const creatorVideos = videos.filter((v) => v.creator.id === creator.id);
  const totalLikes = creatorVideos.reduce((sum, v) => sum + v.likes, 0);
  const profileUrl = `${window.location.origin}/?profile=${encodeURIComponent(
    creator.handle
  )}`;

  const handleShareProfile = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${creator.displayName} (${creator.handle}) on Global Video`,
          url: profileUrl,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    try {
      await navigator.clipboard.writeText(profileUrl);
    } catch {
      // Ignore clipboard restriction
    }
    setCopiedProfile(true);
    onCopyProfileLink?.(creator, profileUrl);
    window.setTimeout(() => setCopiedProfile(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-black/75 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${creator.displayName} profile`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[85dvh] flex flex-col bg-[#0E1015] border-t lg:border border-white/15 rounded-t-3xl lg:rounded-3xl overflow-hidden text-white shadow-2xl"
      >
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between shrink-0">
          <span className="text-sm font-display font-bold tracking-tight">
            {creator.handle}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleShareProfile}
              aria-label="Share creator profile link"
              className="min-h-[40px] px-2.5 flex items-center gap-1.5 text-xs font-semibold text-white/80 hover:text-white rounded-full hover:bg-white/5"
            >
              {copiedProfile ? (
                <Check className="w-4 h-4 text-[#00F2EA]" />
              ) : (
                <Share2 className="w-4 h-4" />
              )}
              <span>{copiedProfile ? 'Copied' : 'Share'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close creator profile"
              className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center text-white/65 hover:text-white rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF0050]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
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
              glow
            />
            <h2 className="mt-3 text-lg font-display font-bold">
              {creator.displayName}
            </h2>
            {creator.country && (
              <p className="text-xs text-white/50 mt-0.5">{creator.country}</p>
            )}
            {creator.bio && (
              <p className="mt-1.5 text-sm text-white/70 max-w-sm leading-relaxed">
                {creator.bio}
              </p>
            )}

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

            <div className="mt-5 flex items-center gap-2.5 flex-wrap justify-center">
              <button
                type="button"
                onClick={() => onToggleFollow(creator.id)}
                className={`h-11 px-7 rounded-xl text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                  isFollowing
                    ? 'bg-[#181B22] border border-white/15 text-white hover:bg-[#222630]'
                    : 'bg-[#FF0050] text-white hover:bg-[#e60047] shadow-[0_0_16px_rgba(255,0,80,0.4)]'
                }`}
              >
                {isFollowing ? 'Following' : 'Follow'}
              </button>

              {onMessageCreator && (
                <button
                  type="button"
                  onClick={() => {
                    onMessageCreator(creator);
                    onClose();
                  }}
                  className="h-11 px-5 rounded-xl bg-[#181B22] hover:bg-[#222630] border border-white/15 text-white text-sm font-semibold flex items-center gap-2 transition-colors"
                >
                  <MessageSquare className="w-4 h-4 text-[#00F2EA]" />
                  <span>Message</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleShareProfile}
                aria-label="Copy profile deep link"
                className="h-11 w-11 rounded-xl bg-[#181B22] hover:bg-[#222630] border border-white/15 text-white flex items-center justify-center transition-colors"
              >
                {copiedProfile ? (
                  <Check className="w-4 h-4 text-[#00F2EA]" />
                ) : (
                  <Link2 className="w-4 h-4" />
                )}
              </button>
            </div>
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
                  className="relative aspect-[9/16] rounded-xl overflow-hidden bg-[#181B22] group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF0050]"
                >
                  {v.posterUrl ? (
                    <img
                      src={v.posterUrl}
                      alt={v.caption}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                  ) : (
                    <video
                      src={v.videoUrl}
                      muted
                      playsInline
                      preload="metadata"
                      className="w-full h-full object-cover"
                    />
                  )}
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
