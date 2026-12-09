import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Bookmark,
  Check,
  Download,
  Heart,
  MessageCircle,
  Music2,
  Pause,
  Play,
  Plus,
  Repeat2,
  RotateCcw,
  Share2,
  User as UserIcon,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatCompactCount } from '../data/seedVideos';
import type { Creator, VideoItem } from '../types';
import { CreatorAvatar } from './CreatorAvatar';

interface VideoCardProps {
  video: VideoItem;
  slideIndex?: number;
  isActive: boolean;
  isMuted: boolean;
  isFollowing: boolean;
  onToggleMute: () => void;
  onToggleLike: (videoId: string) => void;
  onEnsureLike: (videoId: string) => void;
  onToggleBookmark: (videoId: string) => void;
  onToggleRepost: (videoId: string) => void;
  onToggleFollow: (creatorId: string) => void;
  onOpenComments: (videoId: string) => void;
  onOpenShare: (video: VideoItem) => void;
  onDownloadVideo?: (video: VideoItem) => void;
  onSelectCreator: (creator: Creator) => void;
  onSelectHashtag: (tag: string) => void;
}

interface HeartBurst {
  id: number;
  x: number;
  y: number;
  rotate: number;
}

interface FloatingHeart {
  id: number;
  dx: number;
  rotate: number;
  delay: number;
  color: string;
}

export function VideoCard({
  video,
  slideIndex,
  isActive,
  isMuted,
  isFollowing,
  onToggleMute,
  onToggleLike,
  onEnsureLike,
  onToggleBookmark,
  onToggleRepost,
  onToggleFollow,
  onOpenComments,
  onOpenShare,
  onDownloadVideo,
  onSelectCreator,
  onSelectHashtag,
}: VideoCardProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastTapRef = useRef<number>(0);

  const [isPaused, setIsPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [muteFeedback, setMuteFeedback] = useState<'muted' | 'unmuted' | null>(null);
  const [heartBursts, setHeartBursts] = useState<HeartBurst[]>([]);
  const [floatingHearts, setFloatingHearts] = useState<FloatingHeart[]>([]);
  const feedbackTimeoutRef = useRef<number | null>(null);

  const spawnFloatingHearts = () => {
    const base = Date.now() + Math.random();
    const particles: FloatingHeart[] = [
      { id: base + 1, dx: -16, rotate: -18, delay: 0, color: '#FF0050' },
      { id: base + 2, dx: 12, rotate: 14, delay: 0.05, color: '#FF2E6E' },
      { id: base + 3, dx: -6, rotate: -8, delay: 0.1, color: '#00F2EA' },
      { id: base + 4, dx: 18, rotate: 22, delay: 0.14, color: '#FF0050' },
    ];
    setFloatingHearts((prev) => [...prev, ...particles]);
    window.setTimeout(() => {
      const ids = new Set(particles.map((p) => p.id));
      setFloatingHearts((prev) => prev.filter((item) => !ids.has(item.id)));
    }, 950);
  };

  const attemptPlay = () => {
    const el = videoRef.current;
    if (!el || !video.videoUrl) return;
    el.muted = isMuted;
    const playPromise = el.play();
    if (playPromise !== undefined) {
      playPromise.catch(() => {
        // Fallback to muted autoplay if browser blocks unmuted autoplay
        el.muted = true;
        el.play().catch(() => {});
      });
    }
  };

  useEffect(() => {
    setVideoError(null);
  }, [video.videoUrl]);

  // Auto-play / pause based on active slide state
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;

    if (isActive) {
      setIsPaused(false);
      attemptPlay();
    } else {
      el.pause();
      el.currentTime = 0;
      setProgress(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isActive, video.videoUrl]);

  // Sync mute state immediately on the active video element
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = isMuted;
  }, [isMuted]);

  const showTransientMuteIndicator = (nextMuted: boolean) => {
    setMuteFeedback(nextMuted ? 'muted' : 'unmuted');
    if (feedbackTimeoutRef.current) {
      window.clearTimeout(feedbackTimeoutRef.current);
    }
    feedbackTimeoutRef.current = window.setTimeout(() => {
      setMuteFeedback(null);
    }, 850);
  };

  useEffect(() => {
    return () => {
      if (feedbackTimeoutRef.current) {
        window.clearTimeout(feedbackTimeoutRef.current);
      }
    };
  }, []);

  const handleVideoSurfaceTap = (e: React.MouseEvent<HTMLDivElement>) => {
    const now = Date.now();
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // Double-tap likes video (and reverts the first tap's mute toggle)
    if (now - lastTapRef.current < 260) {
      lastTapRef.current = 0;
      onToggleMute(); // Restore mute state from first tap
      setMuteFeedback(null);
      onEnsureLike(video.id);
      spawnFloatingHearts();

      const burstId = now;
      const rotate = (Math.random() - 0.5) * 28;
      setHeartBursts((prev) => [...prev, { id: burstId, x, y, rotate }]);
      window.setTimeout(() => {
        setHeartBursts((prev) => prev.filter((b) => b.id !== burstId));
      }, 850);
      return;
    }

    lastTapRef.current = now;
    const nextMuted = !isMuted;
    onToggleMute();
    showTransientMuteIndicator(nextMuted);

    // Ensure playback stays active if paused accidentally
    const el = videoRef.current;
    if (el && el.paused && !isPaused) {
      el.play().catch(() => {});
    }
  };

  const handleTogglePlayPause = (e: React.MouseEvent) => {
    e.stopPropagation();
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => {});
      setIsPaused(false);
    } else {
      el.pause();
      setIsPaused(true);
    }
  };

  const handleTimeUpdate = () => {
    const el = videoRef.current;
    if (!el || !el.duration) return;
    setProgress(el.currentTime / el.duration);
    if (duration !== el.duration) {
      setDuration(el.duration);
    }
  };

  const handleScrub = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const el = videoRef.current;
    if (!el || !el.duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    el.currentTime = ratio * el.duration;
    setProgress(ratio);
  };

  return (
    <article
      data-video-slide-index={slideIndex}
      className="relative w-full h-full snap-start snap-always overflow-hidden bg-black select-none"
      aria-label={`Video by ${video.creator.displayName}`}
    >
      {/* Full-bleed vertical video */}
      <video
        ref={videoRef}
        src={video.videoUrl}
        poster={video.posterUrl}
        loop
        playsInline
        muted={isMuted}
        preload={isActive ? 'auto' : 'metadata'}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onCanPlay={() => {
          setVideoError(null);
          if (isActive && !isPaused && videoRef.current?.paused) {
            attemptPlay();
          }
        }}
        onError={(e) => {
          const mediaErr = e.currentTarget.error;
          const reason =
            mediaErr?.code === 1
              ? 'Video playback aborted.'
              : mediaErr?.code === 2
              ? 'Network error loading video.'
              : mediaErr?.code === 3
              ? 'Video decoding failed.'
              : mediaErr?.code === 4
              ? 'Video format or URL is unreachable.'
              : 'Unable to play this video.';
          setVideoError(reason);
        }}
        className="absolute inset-0 w-full h-full object-cover"
      />

      {videoError && (
        <div
          role="alert"
          className="absolute inset-0 z-30 flex items-center justify-center p-6 bg-black/80 backdrop-blur-sm"
        >
          <div className="max-w-xs w-full rounded-2xl bg-[#12151E] border border-[#FF2E54]/40 p-4 text-center space-y-3 shadow-2xl">
            <AlertTriangle className="w-7 h-7 text-[#FF2E54] mx-auto" />
            <div className="text-sm font-semibold text-white">
              Video Playback Error
            </div>
            <p className="text-xs text-white/75 break-words">{videoError}</p>
            <p className="text-[11px] text-white/45 break-all line-clamp-2">
              {video.videoUrl}
            </p>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setVideoError(null);
                const el = videoRef.current;
                if (el) {
                  el.load();
                  attemptPlay();
                }
              }}
              className="w-full h-10 rounded-xl bg-[#FF2E54] hover:bg-[#e82449] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Retry Playback</span>
            </button>
          </div>
        </div>
      )}

      {/* Top & bottom contrast scrims */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/70 via-black/25 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-72 bg-gradient-to-t from-black/85 via-black/45 to-transparent"
      />

      {/* Interactive video surface: tap to mute/unmute, double-tap to like */}
      <div
        role="button"
        tabIndex={0}
        aria-label={isMuted ? 'Tap to unmute video' : 'Tap to mute video'}
        onClick={handleVideoSurfaceTap}
        onKeyDown={(e) => {
          if (e.key === 'm' || e.key === 'M') {
            e.preventDefault();
            onToggleMute();
            showTransientMuteIndicator(!isMuted);
          } else if (e.key === ' ') {
            e.preventDefault();
            const el = videoRef.current;
            if (!el) return;
            if (el.paused) {
              el.play().catch(() => {});
              setIsPaused(false);
            } else {
              el.pause();
              setIsPaused(true);
            }
          }
        }}
        className="absolute inset-0 z-10 cursor-pointer focus-visible:outline-none"
      />

      {/* Double-tap spring heart burst animations */}
      <AnimatePresence>
        {heartBursts.map((burst) => (
          <motion.div
            key={burst.id}
            aria-hidden="true"
            style={{ left: burst.x, top: burst.y }}
            initial={{
              scale: 0.35,
              opacity: 0,
              rotate: burst.rotate - 12,
              y: 12,
            }}
            animate={{
              scale: [0.35, 1.32, 1.08, 1.38],
              opacity: [0, 1, 1, 0],
              rotate: burst.rotate,
              y: -36,
            }}
            exit={{ opacity: 0, scale: 1.5 }}
            transition={{ duration: 0.78, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2"
          >
            <Heart className="w-24 h-24 text-[#FF0050] fill-[#FF0050] drop-shadow-[0_0_26px_rgba(255,0,80,0.75)]" />
          </motion.div>
        ))}
      </AnimatePresence>

      {/* Transient center mute/unmute feedback */}
      {muteFeedback && (
        <div
          aria-live="polite"
          className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center"
        >
          <div className="px-4 py-3 rounded-2xl bg-black/70 backdrop-blur-md border border-white/15 flex items-center gap-2.5 text-white shadow-xl">
            {muteFeedback === 'muted' ? (
              <>
                <VolumeX className="w-5 h-5 text-white/90" />
                <span className="text-sm font-medium tracking-tight">Muted</span>
              </>
            ) : (
              <>
                <Volume2 className="w-5 h-5 text-[#FF2E54]" />
                <span className="text-sm font-medium tracking-tight">Sound on</span>
              </>
            )}
          </div>
        </div>
      )}

      {/* Subtle corner playback, download & audio status controls */}
      <div className="absolute top-14 right-3 z-20 flex items-center gap-2">
        {onDownloadVideo && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDownloadVideo(video);
            }}
            aria-label="Download video"
            title="Download video"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-black/45 backdrop-blur-md border border-white/10 text-white/90 hover:bg-black/65 hover:text-[#00F2EA] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00F2EA]"
          >
            <Download className="w-4 h-4" />
          </button>
        )}

        <button
          type="button"
          onClick={handleTogglePlayPause}
          aria-label={isPaused ? 'Play video' : 'Pause video'}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-black/45 backdrop-blur-md border border-white/10 text-white/90 hover:bg-black/65 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF2E54]"
        >
          {isPaused ? <Play className="w-4 h-4 fill-white" /> : <Pause className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            const nextMuted = !isMuted;
            onToggleMute();
            showTransientMuteIndicator(nextMuted);
          }}
          aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-black/45 backdrop-blur-md border border-white/10 text-white/90 hover:bg-black/65 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF2E54]"
        >
          {isMuted ? (
            <VolumeX className="w-4 h-4 text-white/85" />
          ) : (
            <Volume2 className="w-4 h-4 text-[#FF2E54]" />
          )}
        </button>
      </div>

      {/* Right-side Action Bar */}
      <aside
        aria-label="Video actions"
        className="absolute right-2.5 bottom-[76px] lg:bottom-8 z-20 flex flex-col items-center gap-3.5"
      >
        {/* Creator Profile + Glowing Follow badge */}
        <div className="relative mb-2 flex flex-col items-center">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectCreator(video.creator);
            }}
            aria-label={`View ${video.creator.displayName} profile`}
            className="min-h-[44px] min-w-[44px] rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00F2EA]"
          >
            <CreatorAvatar
              name={video.creator.displayName}
              handle={video.creator.handle}
              avatarUrl={video.creator.avatarUrl}
              color={video.creator.avatarColor}
              size="lg"
              glow
            />
          </button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.84 }}
            animate={{ scale: isFollowing ? [1, 1.15, 1] : 1 }}
            transition={{ type: 'spring', stiffness: 460, damping: 22 }}
            onClick={(e) => {
              e.stopPropagation();
              onToggleFollow(video.creator.id);
            }}
            aria-label={
              isFollowing
                ? `Unfollow ${video.creator.displayName}`
                : `Follow ${video.creator.displayName}`
            }
            aria-pressed={isFollowing}
            className={`-mt-3 relative z-10 w-6 h-6 rounded-full flex items-center justify-center ring-2 ring-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
              isFollowing
                ? 'bg-[#16181F] text-white border border-white/25 shadow-md'
                : 'bg-gradient-to-tr from-[#FF0050] to-[#FF3B6B] text-white shadow-[0_0_14px_rgba(255,0,80,0.85)]'
            }`}
          >
            {isFollowing ? (
              <Check className="w-3.5 h-3.5 stroke-[2.75]" />
            ) : (
              <Plus className="w-3.5 h-3.5 stroke-[2.75]" />
            )}
          </motion.button>
        </div>

        {/* Like (Heart) with spring bounce + floating hearts */}
        <div className="relative flex flex-col items-center">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-2 inset-x-0 flex items-center justify-center overflow-visible"
          >
            <AnimatePresence>
              {floatingHearts.map((fh) => (
                <motion.div
                  key={fh.id}
                  initial={{ opacity: 0, y: 0, x: 0, scale: 0.4, rotate: 0 }}
                  animate={{
                    opacity: [0, 1, 1, 0],
                    y: -76,
                    x: fh.dx,
                    scale: [0.45, 1.15, 0.8],
                    rotate: fh.rotate,
                  }}
                  exit={{ opacity: 0 }}
                  transition={{
                    duration: 0.85,
                    delay: fh.delay,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="absolute"
                >
                  <Heart
                    className="w-4 h-4 drop-shadow-[0_0_8px_rgba(255,0,80,0.7)]"
                    style={{ color: fh.color, fill: fh.color }}
                  />
                </motion.div>
              ))}
            </AnimatePresence>
          </div>

          <ActionRailButton
            label={formatCompactCount(video.likes)}
            ariaLabel={video.likedByMe ? 'Unlike video' : 'Like video'}
            pressed={video.likedByMe}
            onClick={(e) => {
              e.stopPropagation();
              if (!video.likedByMe) {
                spawnFloatingHearts();
              }
              onToggleLike(video.id);
            }}
          >
            <motion.div
              animate={
                video.likedByMe
                  ? { scale: [1, 1.38, 0.9, 1.06, 1] }
                  : { scale: 1 }
              }
              transition={{ type: 'spring', stiffness: 450, damping: 18 }}
            >
              <Heart
                className={`w-7 h-7 transition-colors duration-150 ${
                  video.likedByMe
                    ? 'text-[#FF0050] fill-[#FF0050] drop-shadow-[0_0_12px_rgba(255,0,80,0.65)]'
                    : 'text-white fill-white/10'
                }`}
              />
            </motion.div>
          </ActionRailButton>
        </div>

        {/* Comment */}
        <ActionRailButton
          label={formatCompactCount(video.commentsCount)}
          ariaLabel={`Open comments (${video.commentsCount})`}
          onClick={(e) => {
            e.stopPropagation();
            onOpenComments(video.id);
          }}
        >
          <MessageCircle className="w-7 h-7 text-white fill-white/10" />
        </ActionRailButton>

        {/* Bookmark */}
        <ActionRailButton
          label={formatCompactCount(video.bookmarks)}
          ariaLabel={video.bookmarkedByMe ? 'Remove bookmark' : 'Bookmark video'}
          pressed={video.bookmarkedByMe}
          onClick={(e) => {
            e.stopPropagation();
            onToggleBookmark(video.id);
          }}
        >
          <Bookmark
            className={`w-7 h-7 transition-transform duration-150 ${
              video.bookmarkedByMe
                ? 'text-[#F5B700] fill-[#F5B700] scale-110'
                : 'text-white fill-white/10'
            }`}
          />
        </ActionRailButton>

        {/* Repost */}
        <ActionRailButton
          label={formatCompactCount(video.reposts)}
          ariaLabel={video.repostedByMe ? 'Undo repost' : 'Repost video'}
          pressed={Boolean(video.repostedByMe)}
          onClick={(e) => {
            e.stopPropagation();
            onToggleRepost(video.id);
          }}
        >
          <motion.div
            animate={
              video.repostedByMe
                ? { rotate: [0, -180, -360], scale: [1, 1.25, 1] }
                : { rotate: 0, scale: 1 }
            }
            transition={{ type: 'spring', stiffness: 360, damping: 20 }}
          >
            <Repeat2
              className={`w-6 h-6 transition-colors duration-150 ${
                video.repostedByMe
                  ? 'text-[#00F2EA] drop-shadow-[0_0_10px_rgba(0,242,234,0.65)]'
                  : 'text-white'
              }`}
            />
          </motion.div>
        </ActionRailButton>

        {/* Share */}
        <ActionRailButton
          label={formatCompactCount(video.shares)}
          ariaLabel="Share video"
          onClick={(e) => {
            e.stopPropagation();
            onOpenShare(video);
          }}
        >
          <Share2 className="w-6 h-6 text-white" />
        </ActionRailButton>

        {/* Spinning sound disc */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            const nextMuted = !isMuted;
            onToggleMute();
            showTransientMuteIndicator(nextMuted);
          }}
          aria-label={isMuted ? 'Sound muted, tap to unmute' : 'Sound playing, tap to mute'}
          className="mt-1 min-h-[44px] min-w-[44px] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF2E54] rounded-full"
        >
          <span
            className={`w-10 h-10 rounded-full bg-gradient-to-tr from-[#181B22] via-[#2B303C] to-[#111318] border-2 border-white/20 flex items-center justify-center shadow-lg ${
              isActive && !isPaused ? 'animate-disc' : 'animate-disc-paused'
            }`}
          >
            <span className="w-4 h-4 rounded-full overflow-hidden flex items-center justify-center bg-[#FF2E54]/80">
              <Music2 className="w-2.5 h-2.5 text-white" />
            </span>
          </span>
        </button>
      </aside>

      {/* Bottom-left metadata & caption overlay */}
      <div className="absolute left-3.5 right-[76px] bottom-[72px] lg:bottom-6 z-20 flex flex-col gap-1.5 pointer-events-auto">
        {/* Creator avatar + username + unboxed metadata */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectCreator(video.creator);
            }}
            className="flex items-center gap-2 text-[15px] font-display font-bold text-white tracking-tight hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF2E54] rounded"
          >
            {video.Profile || video.creator.avatarUrl ? (
              <CreatorAvatar
                name={
                  video.isRemote
                    ? video.username || 'User'
                    : video.username || video.creator.displayName
                }
                handle={video.creator.handle}
                avatarUrl={video.Profile || video.creator.avatarUrl || undefined}
                color={video.creator.avatarColor}
                size="sm"
              />
            ) : (
              <span
                aria-hidden="true"
                className="w-7 h-7 rounded-full bg-white/15 ring-1 ring-white/25 flex items-center justify-center shrink-0 text-white/90"
              >
                <UserIcon className="w-3.5 h-3.5" />
              </span>
            )}
            <span>
              {video.isRemote
                ? video.username || 'User'
                : video.username || video.creator.handle}
            </span>
          </button>
          <span className="text-xs text-white/65 flex items-center gap-1.5">
            <span aria-hidden="true">·</span>
            <span>{video.categories[0]}</span>
            <span aria-hidden="true">·</span>
            <span>{video.postedAt}</span>
          </span>
        </div>

        {/* Caption with hashtags */}
        <div className="text-[13.5px] leading-[1.4] text-white/95">
          <p className={captionExpanded ? '' : 'line-clamp-2'}>
            {video.caption}{' '}
            {video.hashtags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectHashtag(tag);
                }}
                className="font-semibold text-white hover:text-[#FF2E54] transition-colors mr-1.5"
              >
                #{tag}
              </button>
            ))}
          </p>
          {video.caption.length > 85 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setCaptionExpanded((prev) => !prev);
              }}
              className="mt-0.5 text-xs font-medium text-white/70 hover:text-white"
            >
              {captionExpanded ? 'less' : 'more'}
            </button>
          )}
        </div>

        {/* Audio track line */}
        <div className="flex items-center gap-1.5 text-xs text-white/85 min-w-0 pt-0.5">
          <Music2 className="w-3.5 h-3.5 shrink-0 text-white/80" />
          <span className="truncate font-medium">{video.audioTitle}</span>
        </div>
      </div>

      {/* Interactive progress bar */}
      <div
        role="slider"
        aria-label="Video playback progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
        tabIndex={0}
        onClick={handleScrub}
        className="absolute left-0 right-0 bottom-14 lg:bottom-0 z-30 h-3 flex items-end cursor-pointer group"
      >
        <div className="w-full h-[2px] group-hover:h-[4px] transition-all bg-white/20 overflow-hidden">
          <div
            className="h-full bg-[#FF2E54] transition-[width] duration-100"
            style={{ width: `${Math.min(100, progress * 100)}%` }}
          />
        </div>
      </div>
    </article>
  );
}

interface ActionRailButtonProps {
  label: string;
  ariaLabel: string;
  pressed?: boolean;
  onClick: (e: React.MouseEvent) => void;
  children: React.ReactNode;
}

function ActionRailButton({
  label,
  ariaLabel,
  pressed,
  onClick,
  children,
}: ActionRailButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      aria-pressed={pressed}
      className="min-w-[44px] min-h-[44px] flex flex-col items-center justify-center gap-1 active:scale-90 transition-transform duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF2E54] rounded-xl"
    >
      <span className="drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)]">{children}</span>
      <span className="text-[11.5px] font-semibold tabular-nums text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] leading-none">
        {label}
      </span>
    </button>
  );
}
