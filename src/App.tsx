import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Home,
  LogIn,
  MessageSquare,
  Plus,
  User,
} from 'lucide-react';
import { AuthModal } from './components/AuthModal';
import { BottomNav } from './components/BottomNav';
import { CommentsContent, CommentsSheet } from './components/CommentsSheet';
import { CreatorAvatar } from './components/CreatorAvatar';
import { CreatorModal } from './components/CreatorModal';
import { DiscoverView } from './components/DiscoverView';
import { InboxView } from './components/InboxView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ProfileView } from './components/ProfileView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ShareSheet } from './components/ShareSheet';
import { SplashScreen } from './components/SplashScreen';
import { TopCategoryTabs } from './components/TopCategoryTabs';
import { UploadView } from './components/UploadView';
import { VideoCard } from './components/VideoCard';
import {
  CURRENT_USER,
  SEED_CREATORS,
  SEED_INBOX,
  SEED_THREADS,
  SEED_VIDEOS,
} from './data/seedVideos';
import { supabase } from './lib/supabase';
import {
  ensureUserProfile,
  fetchRemoteVideos,
  persistComment,
  persistLikeToggle,
} from './services/supabaseService';
import type {
  BottomNavTab,
  CategoryTab,
  Creator,
  DirectThread,
  InboxNotification,
  VideoItem,
} from './types';

export default function App() {
  const [videos, setVideos] = useState<VideoItem[]>(SEED_VIDEOS);
  const [authUser, setAuthUser] = useState<SupabaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<Creator | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authReason, setAuthReason] = useState<string | null>(null);

  const [activeNav, setActiveNav] = useState<BottomNavTab>('home');
  const [activeCategory, setActiveCategory] = useState<CategoryTab>('For You');
  const [activeIndex, setActiveIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(true);

  const [followedCreatorIds, setFollowedCreatorIds] = useState<string[]>([
    SEED_CREATORS.music.id,
  ]);
  const [commentsVideoId, setCommentsVideoId] = useState<string | null>(null);
  const [shareVideo, setShareVideo] = useState<VideoItem | null>(null);
  const [inspectedCreator, setInspectedCreator] = useState<Creator | null>(null);
  const [discoverInitialQuery, setDiscoverInitialQuery] = useState('');

  const [notifications, setNotifications] =
    useState<InboxNotification[]>(SEED_INBOX);
  const [threads, setThreads] = useState<DirectThread[]>(SEED_THREADS);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const feedScrollRef = useRef<HTMLDivElement | null>(null);
  const toastTimeoutRef = useRef<number | null>(null);

  const filteredFeedVideos = useMemo(() => {
    if (activeCategory === 'For You') return videos;
    return videos.filter((v) => v.categories.includes(activeCategory));
  }, [videos, activeCategory]);

  const activeVideo =
    filteredFeedVideos[activeIndex] ?? filteredFeedVideos[0] ?? null;

  const unreadInboxCount = useMemo(() => {
    const unreadNotifs = notifications.filter((n) => n.unread).length;
    const unreadMsgs = threads.filter((t) => t.unread).length;
    return unreadNotifs + unreadMsgs;
  }, [notifications, threads]);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimeoutRef.current) {
      window.clearTimeout(toastTimeoutRef.current);
    }
    toastTimeoutRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimeoutRef.current) {
        window.clearTimeout(toastTimeoutRef.current);
      }
    };
  }, []);

  // Load Supabase session + subscribe to auth changes
  useEffect(() => {
    let active = true;

    const syncSession = async (user: SupabaseUser | null) => {
      if (!active) return;
      setAuthUser(user);
      try {
        if (user) {
          const profile = await ensureUserProfile(user);
          if (active) setUserProfile(profile);
        } else {
          setUserProfile(null);
        }

        const { videos: remoteVideos } = await fetchRemoteVideos(user?.id);
        if (!active) return;
        setVideos((prev) => {
          const localSeeded = prev.filter((v) => !v.isRemote);
          return [...remoteVideos, ...localSeeded];
        });
      } catch {
        // Keep seeded feed playable if network is temporarily unavailable
      }
    };

    supabase.auth
      .getSession()
      .then(({ data }) => {
        syncSession(data.session?.user ?? null);
      })
      .catch(() => {
        // Ignore transient network errors on initial session check
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      syncSession(session?.user ?? null);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const openAuthModal = useCallback((reason?: string) => {
    setAuthReason(reason ?? null);
    setAuthModalOpen(true);
  }, []);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    showToast('Logged out');
  };

  // Reset scroll to first video when switching category
  const handleSelectCategory = (category: CategoryTab) => {
    setActiveCategory(category);
    setActiveIndex(0);
    if (feedScrollRef.current) {
      feedScrollRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  // Track active slide via scroll position
  const handleFeedScroll = () => {
    const container = feedScrollRef.current;
    if (!container) return;
    const height = container.clientHeight;
    if (height <= 0) return;
    const nextIndex = Math.round(container.scrollTop / height);
    if (
      nextIndex !== activeIndex &&
      nextIndex >= 0 &&
      nextIndex < filteredFeedVideos.length
    ) {
      setActiveIndex(nextIndex);
    }
  };

  const scrollToIndex = useCallback(
    (index: number) => {
      const container = feedScrollRef.current;
      if (!container) return;
      const clamped = Math.max(
        0,
        Math.min(filteredFeedVideos.length - 1, index)
      );
      setActiveIndex(clamped);
      container.scrollTo({
        top: clamped * container.clientHeight,
        behavior: 'smooth',
      });
    },
    [filteredFeedVideos.length]
  );

  // Keyboard navigation on Home feed
  useEffect(() => {
    if (activeNav !== 'home') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        scrollToIndex(activeIndex + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        scrollToIndex(activeIndex - 1);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeNav, activeIndex, scrollToIndex]);

  const handleToggleLike = async (videoId: string) => {
    const target = videos.find((v) => v.id === videoId);
    if (!target) return;

    if (target.isRemote && !authUser) {
      openAuthModal('Log in or sign up to save likes permanently.');
      return;
    }

    const nextLiked = !target.likedByMe;
    setVideos((prev) =>
      prev.map((v) =>
        v.id === videoId
          ? {
              ...v,
              likedByMe: nextLiked,
              likes: nextLiked ? v.likes + 1 : Math.max(0, v.likes - 1),
            }
          : v
      )
    );

    if (target.isRemote && authUser) {
      const { error } = await persistLikeToggle(videoId, authUser.id, nextLiked);
      if (error) {
        // Revert on failure
        setVideos((prev) =>
          prev.map((v) =>
            v.id === videoId
              ? {
                  ...v,
                  likedByMe: !nextLiked,
                  likes: !nextLiked ? v.likes + 1 : Math.max(0, v.likes - 1),
                }
              : v
          )
        );
        showToast('Could not save like');
      }
    }
  };

  const handleEnsureLike = async (videoId: string) => {
    const target = videos.find((v) => v.id === videoId);
    if (!target || target.likedByMe) return;

    if (target.isRemote && !authUser) {
      openAuthModal('Log in or sign up to save likes permanently.');
      return;
    }

    setVideos((prev) =>
      prev.map((v) =>
        v.id === videoId && !v.likedByMe
          ? {
              ...v,
              likedByMe: true,
              likes: v.likes + 1,
            }
          : v
      )
    );

    if (target.isRemote && authUser) {
      await persistLikeToggle(videoId, authUser.id, true);
    }
  };

  const handleToggleBookmark = (videoId: string) => {
    let savedNow = false;
    setVideos((prev) =>
      prev.map((v) => {
        if (v.id !== videoId) return v;
        savedNow = !v.bookmarkedByMe;
        return {
          ...v,
          bookmarkedByMe: savedNow,
          bookmarks: savedNow ? v.bookmarks + 1 : Math.max(0, v.bookmarks - 1),
        };
      })
    );
    showToast(savedNow ? 'Saved to your bookmarks' : 'Removed from bookmarks');
  };

  const handleToggleFollow = (creatorId: string) => {
    setFollowedCreatorIds((prev) => {
      const exists = prev.includes(creatorId);
      const next = exists
        ? prev.filter((id) => id !== creatorId)
        : [...prev, creatorId];
      showToast(exists ? 'Unfollowed creator' : 'Following creator');
      return next;
    });
  };

  const handleAddComment = async (videoId: string, text: string) => {
    const target = videos.find((v) => v.id === videoId);
    if (!target) return;

    const activeCreator = userProfile ?? CURRENT_USER;

    if (target.isRemote) {
      if (!authUser) {
        openAuthModal('Log in or sign up to post comments.');
        return;
      }
      const { comment, error } = await persistComment(
        videoId,
        authUser.id,
        text,
        activeCreator
      );
      if (error || !comment) {
        showToast(error ?? 'Could not post comment');
        return;
      }
      setVideos((prev) =>
        prev.map((v) =>
          v.id === videoId
            ? {
                ...v,
                commentsCount: v.commentsCount + 1,
                comments: [comment, ...v.comments],
              }
            : v
        )
      );
      return;
    }

    setVideos((prev) =>
      prev.map((v) => {
        if (v.id !== videoId) return v;
        return {
          ...v,
          commentsCount: v.commentsCount + 1,
          comments: [
            {
              id: `cm-${Date.now()}`,
              authorHandle: activeCreator.handle,
              authorName: activeCreator.displayName,
              authorColor: activeCreator.avatarColor,
              text,
              createdAt: 'Just now',
              likes: 0,
              likedByMe: false,
            },
            ...v.comments,
          ],
        };
      })
    );
  };

  const handleToggleCommentLike = (videoId: string, commentId: string) => {
    setVideos((prev) =>
      prev.map((v) => {
        if (v.id !== videoId) return v;
        return {
          ...v,
          comments: v.comments.map((c) => {
            if (c.id !== commentId) return c;
            const nextLiked = !c.likedByMe;
            return {
              ...c,
              likedByMe: nextLiked,
              likes: nextLiked ? c.likes + 1 : Math.max(0, c.likes - 1),
            };
          }),
        };
      })
    );
  };

  const handleShareComplete = (videoId: string, label: string) => {
    setVideos((prev) =>
      prev.map((v) => (v.id === videoId ? { ...v, shares: v.shares + 1 } : v))
    );
    showToast(label);
  };

  const handleJumpToVideo = (videoId: string) => {
    setActiveCategory('For You');
    setActiveNav('home');
    const idx = videos.findIndex((v) => v.id === videoId);
    const targetIdx = idx >= 0 ? idx : 0;
    setActiveIndex(targetIdx);
    window.requestAnimationFrame(() => {
      if (feedScrollRef.current) {
        feedScrollRef.current.scrollTo({
          top: targetIdx * feedScrollRef.current.clientHeight,
          behavior: 'auto',
        });
      }
    });
  };

  const handlePublishVideo = (newVideo: VideoItem) => {
    setVideos((prev) => [newVideo, ...prev]);
    setActiveCategory('For You');
    setActiveNav('home');
    setActiveIndex(0);
    window.requestAnimationFrame(() => {
      if (feedScrollRef.current) {
        feedScrollRef.current.scrollTo({ top: 0, behavior: 'auto' });
      }
    });
    showToast('Video published to For You feed');
  };

  const handleMarkAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
    setThreads((prev) => prev.map((t) => ({ ...t, unread: false })));
    showToast('Inbox marked as read');
  };

  const handleSendMessage = (threadId: string, text: string) => {
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;
    setThreads((prev) =>
      prev.map((t) =>
        t.id === threadId
          ? {
              ...t,
              unread: false,
              lastActive: 'now',
              messages: [
                ...t.messages,
                {
                  id: `msg-${Date.now()}`,
                  sender: 'me',
                  text,
                  time: timeStr,
                },
              ],
            }
          : t
      )
    );
  };

  const commentsSheetVideo =
    videos.find((v) => v.id === commentsVideoId) ?? null;

  return (
    <div className="h-[100dvh] w-full bg-black text-[#F5F7FA] flex overflow-hidden">
      <SplashScreen durationMs={1800} />

      {/* Desktop Left Navigation Rail */}
      <aside
        aria-label="Workspace navigation"
        className="hidden lg:flex w-60 shrink-0 flex-col justify-between border-r border-white/10 bg-[#050608] px-4 py-5"
      >
        <div className="space-y-6">
          <button
            type="button"
            onClick={() => {
              setActiveNav('home');
              handleSelectCategory('For You');
            }}
            className="px-2 flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF0050] rounded-lg"
          >
            <img
              src="/icon.svg"
              alt=""
              aria-hidden="true"
              className="w-8 h-8 rounded-lg shrink-0 shadow-[0_0_16px_rgba(0,242,234,0.2)]"
            />
            <span className="text-lg font-display font-extrabold tracking-tight text-white whitespace-nowrap">
              Global Video
            </span>
          </button>

          <nav className="space-y-1">
            <DesktopNavItem
              icon={<Home className="w-5 h-5" />}
              label="Home"
              active={activeNav === 'home'}
              onClick={() => setActiveNav('home')}
            />
            <DesktopNavItem
              icon={<Compass className="w-5 h-5" />}
              label="Discover"
              active={activeNav === 'discover'}
              onClick={() => setActiveNav('discover')}
            />
            <DesktopNavItem
              icon={<Plus className="w-5 h-5" />}
              label="Upload"
              active={activeNav === 'upload'}
              onClick={() => setActiveNav('upload')}
            />
            <DesktopNavItem
              icon={<MessageSquare className="w-5 h-5" />}
              label="Inbox"
              active={activeNav === 'inbox'}
              badgeCount={unreadInboxCount}
              onClick={() => setActiveNav('inbox')}
            />
            <DesktopNavItem
              icon={<User className="w-5 h-5" />}
              label="Profile"
              active={activeNav === 'profile'}
              onClick={() => setActiveNav('profile')}
            />
          </nav>

          {/* Creators quick list */}
          <div className="pt-4 border-t border-white/10">
            <h2 className="px-2 text-xs font-semibold text-white/45 mb-2.5">
              Creators
            </h2>
            <div className="space-y-1">
              {Object.values(SEED_CREATORS).map((creator) => {
                const following = followedCreatorIds.includes(creator.id);
                return (
                  <button
                    key={creator.id}
                    type="button"
                    onClick={() => setInspectedCreator(creator)}
                    className="w-full px-2 py-2 rounded-xl flex items-center gap-2.5 hover:bg-white/5 transition-colors text-left"
                  >
                    <CreatorAvatar
                      name={creator.displayName}
                      handle={creator.handle}
                      color={creator.avatarColor}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-white/90 truncate">
                        {creator.displayName}
                      </div>
                      <div className="text-[11px] text-white/45 truncate">
                        {following ? 'Following' : creator.handle}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="space-y-2.5">
          <PWAInstallButton className="w-full" />

          {authUser && userProfile ? (
            <button
              type="button"
              onClick={() => setActiveNav('profile')}
              className="w-full px-2 py-2 rounded-xl hover:bg-white/5 flex items-center gap-2.5 transition-colors text-left"
            >
              <CreatorAvatar
                name={userProfile.displayName}
                handle={userProfile.handle}
                avatarUrl={userProfile.avatarUrl}
                color={userProfile.avatarColor}
                size="sm"
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">
                  {userProfile.displayName}
                </div>
                <div className="text-[11px] text-white/50 truncate">
                  {userProfile.handle}
                </div>
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openAuthModal()}
              className="w-full h-11 px-3 rounded-xl bg-[#FF2E54] hover:bg-[#e82449] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <LogIn className="w-4 h-4" />
              <span>Log in / Sign up</span>
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Stage */}
      <main className="flex-1 min-w-0 h-full relative flex flex-col">
        {activeNav === 'home' && (
          <div className="flex-1 h-full flex flex-col lg:flex-row overflow-hidden">
            {/* Center Video Column */}
            <div className="relative flex-1 h-full flex flex-col items-center justify-center bg-black">
              {/* Mobile Top Category Tabs overlay */}
              <div className="lg:hidden w-full">
                <TopCategoryTabs
                  activeCategory={activeCategory}
                  onSelectCategory={handleSelectCategory}
                  onOpenSearch={() => {
                    setDiscoverInitialQuery('');
                    setActiveNav('discover');
                  }}
                  variant="overlay"
                />
              </div>

              {/* Desktop Top Category Tabs above stage */}
              <div className="hidden lg:block w-full">
                <TopCategoryTabs
                  activeCategory={activeCategory}
                  onSelectCategory={handleSelectCategory}
                  onOpenSearch={() => {
                    setDiscoverInitialQuery('');
                    setActiveNav('discover');
                  }}
                  variant="desktop"
                />
              </div>

              {/* Vertical Snap Video Container */}
              <div className="relative flex-1 w-full flex items-center justify-center lg:py-4 overflow-hidden">
                <div
                  ref={feedScrollRef}
                  onScroll={handleFeedScroll}
                  className="w-full h-full lg:h-full lg:max-h-[calc(100dvh-5.5rem)] lg:w-auto lg:aspect-[9/16] lg:rounded-2xl lg:border lg:border-white/10 lg:shadow-2xl overflow-y-scroll snap-y snap-mandatory no-scrollbar bg-black"
                >
                  {filteredFeedVideos.length === 0 ? (
                    <div className="h-full w-full flex flex-col items-center justify-center p-6 text-center space-y-3">
                      <p className="text-sm font-medium text-white/80">
                        No clips in {activeCategory} yet
                      </p>
                      <button
                        type="button"
                        onClick={() => handleSelectCategory('For You')}
                        className="h-10 px-4 rounded-xl bg-[#FF2E54] text-white text-xs font-semibold"
                      >
                        Return to For You
                      </button>
                    </div>
                  ) : (
                    filteredFeedVideos.map((video, idx) => (
                      <VideoCard
                        key={video.id}
                        video={video}
                        isActive={idx === activeIndex && activeNav === 'home'}
                        isMuted={isMuted}
                        isFollowing={followedCreatorIds.includes(
                          video.creator.id
                        )}
                        onToggleMute={() => setIsMuted((prev) => !prev)}
                        onToggleLike={handleToggleLike}
                        onEnsureLike={handleEnsureLike}
                        onToggleBookmark={handleToggleBookmark}
                        onToggleFollow={handleToggleFollow}
                        onOpenComments={(id) => setCommentsVideoId(id)}
                        onOpenShare={(v) => setShareVideo(v)}
                        onSelectCreator={(c) => setInspectedCreator(c)}
                        onSelectHashtag={(tag) => {
                          setDiscoverInitialQuery(tag);
                          setActiveNav('discover');
                        }}
                      />
                    ))
                  )}
                </div>

                {/* Desktop Up / Down feed controls */}
                {filteredFeedVideos.length > 1 && (
                  <div className="hidden lg:flex flex-col gap-2 ml-4">
                    <button
                      type="button"
                      onClick={() => scrollToIndex(activeIndex - 1)}
                      disabled={activeIndex === 0}
                      aria-label="Previous video"
                      className="w-11 h-11 rounded-full bg-[#181B22] border border-white/10 flex items-center justify-center text-white/85 hover:bg-[#222630] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    >
                      <ChevronUp className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollToIndex(activeIndex + 1)}
                      disabled={activeIndex >= filteredFeedVideos.length - 1}
                      aria-label="Next video"
                      className="w-11 h-11 rounded-full bg-[#181B22] border border-white/10 flex items-center justify-center text-white/85 hover:bg-[#222630] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    >
                      <ChevronDown className="w-5 h-5" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Desktop Right Comments Panel */}
            {activeVideo && (
              <aside
                aria-label="Live comments panel"
                className="hidden xl:flex w-[340px] shrink-0 border-l border-white/10 flex-col bg-[#08090D]"
              >
                <CommentsContent
                  video={activeVideo}
                  currentProfile={userProfile}
                  onAddComment={handleAddComment}
                  onToggleCommentLike={handleToggleCommentLike}
                />
              </aside>
            )}
          </div>
        )}

        {activeNav === 'discover' && (
          <DiscoverView
            videos={videos}
            initialQuery={discoverInitialQuery}
            onSelectVideo={handleJumpToVideo}
          />
        )}

        {activeNav === 'upload' && (
          <UploadView
            authUserId={authUser?.id ?? null}
            currentProfile={userProfile}
            onRequireAuth={(reason) => openAuthModal(reason)}
            onPublishVideo={handlePublishVideo}
            onCancel={() => setActiveNav('home')}
          />
        )}

        {activeNav === 'inbox' && (
          <InboxView
            notifications={notifications}
            threads={threads}
            onMarkAllRead={handleMarkAllRead}
            onSelectVideo={handleJumpToVideo}
            onSendMessage={handleSendMessage}
          />
        )}

        {activeNav === 'profile' && (
          <ProfileView
            authUserId={authUser?.id ?? null}
            authEmail={authUser?.email ?? null}
            currentProfile={userProfile}
            videos={videos}
            followedCreatorIds={followedCreatorIds}
            onProfileUpdated={(updated) => {
              setUserProfile(updated);
              setVideos((prev) =>
                prev.map((v) =>
                  v.creator.id === updated.id ? { ...v, creator: updated } : v
                )
              );
              showToast('Profile updated');
            }}
            onRequireAuth={(reason) => openAuthModal(reason)}
            onSignOut={handleSignOut}
            onSelectVideo={handleJumpToVideo}
            onOpenUpload={() => setActiveNav('upload')}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <BottomNav
        activeTab={activeNav}
        onSelectTab={(tab) => {
          if (tab === 'discover') setDiscoverInitialQuery('');
          setActiveNav(tab);
        }}
        unreadInboxCount={unreadInboxCount}
      />

      {/* Mobile & Tablet Comments Bottom Sheet */}
      <div className="xl:hidden">
        <CommentsSheet
          video={commentsSheetVideo}
          currentProfile={userProfile}
          onClose={() => setCommentsVideoId(null)}
          onAddComment={handleAddComment}
          onToggleCommentLike={handleToggleCommentLike}
        />
      </div>

      {/* Share Sheet */}
      <ShareSheet
        video={shareVideo}
        onClose={() => setShareVideo(null)}
        onShareComplete={handleShareComplete}
      />

      {/* Creator Profile Modal */}
      <CreatorModal
        creator={inspectedCreator}
        videos={videos}
        isFollowing={
          inspectedCreator
            ? followedCreatorIds.includes(inspectedCreator.id)
            : false
        }
        onToggleFollow={handleToggleFollow}
        onSelectVideo={handleJumpToVideo}
        onClose={() => setInspectedCreator(null)}
      />

      {/* Auth Modal */}
      <AuthModal
        open={authModalOpen}
        reasonMessage={authReason}
        onClose={() => {
          setAuthModalOpen(false);
          setAuthReason(null);
        }}
        onAuthSuccess={(msg, options) => {
          if (options?.redirectToFeed) {
            setActiveNav('home');
            handleSelectCategory('For You');
          }
          showToast(msg);
        }}
      />

      {/* Offline Status Indicator */}
      <OfflineIndicator />

      {/* Ephemeral Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-16 lg:top-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-[#181B22]/95 backdrop-blur-md border border-white/15 text-xs font-medium text-white shadow-xl pointer-events-none"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}

interface DesktopNavItemProps {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  badgeCount?: number;
  onClick: () => void;
}

function DesktopNavItem({
  icon,
  label,
  active,
  badgeCount,
  onClick,
}: DesktopNavItemProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`w-full h-11 px-3 rounded-xl flex items-center justify-between text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF2E54] ${
        active
          ? 'bg-white/10 text-white font-semibold'
          : 'text-white/65 hover:text-white hover:bg-white/5'
      }`}
    >
      <span className="flex items-center gap-3">
        <span className={active ? 'text-[#FF2E54]' : ''}>{icon}</span>
        <span>{label}</span>
      </span>
      {typeof badgeCount === 'number' && badgeCount > 0 && (
        <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#FF2E54] text-white text-[11px] font-semibold tabular-nums flex items-center justify-center">
          {badgeCount}
        </span>
      )}
    </button>
  );
}
